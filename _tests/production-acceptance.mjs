// Explicit live acceptance runner. Uses the already authenticated Cloudflare CLI
// to provision a short-lived server session; no GitHub or OAuth secrets are read.
// The normal GitHub OAuth login is independently verified by the site owner.
import {execFileSync} from 'node:child_process';
import {randomBytes,createHash} from 'node:crypto';
import {deflateSync} from 'node:zlib';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
if(!process.argv.includes('--live'))throw new Error('This writes a disposable production article. Pass --live explicitly.');
const root=fileURLToPath(new URL('../',import.meta.url));
const wrangler=path.join(root,'_admin-service/node_modules/wrangler/bin/wrangler.js');
const config=path.join(root,'_admin-service/wrangler.toml');
const api='https://blog-admin-api.weiyi0755.workers.dev',site='https://alt-igh.github.io';
const token=randomBytes(48).toString('base64url');
const sessionKey='session:'+createHash('sha256').update(token).digest('base64url');
const id=new Date().toISOString().replace(/\D/g,'').slice(0,14)+'-'+randomBytes(3).toString('hex');
const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const title='Acceptance test '+id,postPath=`_posts/${date}-Acceptance-test-${id}.md`;
const permalink='/acceptance-test-'+id+'/';
const report={id,started:new Date().toISOString(),testPath:postPath,checks:[],commits:[],images:[],originals:[],complete:false};
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const log=message=>{console.log(message);};
function cli(args){return execFileSync(process.execPath,[wrangler,...args,'--config',config],{cwd:root,encoding:'utf8',env:{...process.env,WRANGLER_SEND_METRICS:'false'},stdio:['ignore','pipe','pipe']});}
async function call(route,method='GET',body){
  const response=await fetch(api+route,{method,headers:{Authorization:'Bearer '+token,Origin:site,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(60000)});
  const data=await response.json();if(!response.ok)throw Object.assign(new Error(`HTTP ${response.status}: ${data.message}`),{status:response.status});return data;
}
function check(name){report.checks.push(name);log('PASS '+name);}
async function deployment(sha,label){
  let previous='';
  for(let attempt=0;attempt<72;attempt++){
    const result=await call('/deployment?sha='+sha);
    const state=result.status+'/'+(result.conclusion||'');if(state!==previous){log(label+' deployment: '+state);previous=state;}
    if(result.status==='completed'){assert.equal(result.conclusion,'success',label+' deployment failed');report.commits.push({sha,url:result.url,label,status:'success'});return;}
    await sleep(5000);
  }
  throw new Error(label+' Pages deployment timed out');
}
async function publicPage(marker,expectedStatus=200){
  for(let i=0;i<20;i++){
    const r=await fetch(site+permalink+'?verify='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(30000)});
    const html=await r.text();if(r.status===expectedStatus&&(expectedStatus===404||html.includes(marker)))return html;
    await sleep(5000);
  }
  throw new Error('Published page content/status not yet verified');
}
function crc32(buffer){let crc=0xffffffff;for(const byte of buffer){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return(crc^0xffffffff)>>>0;}
function png(){
  const width=320,height=120,scanlines=Buffer.alloc(height*(1+width*3));
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){const off=y*(1+width*3)+1+x*3;scanlines[off]=(x+Number.parseInt(id.slice(-2),16))%256;scanlines[off+1]=40+y;scanlines[off+2]=180;}
  const chunk=(type,data)=>{const b=Buffer.alloc(data.length+12);b.writeUInt32BE(data.length);b.write(type,4);data.copy(b,8);b.writeUInt32BE(crc32(b.subarray(4,-4)),b.length-4);return b;};
  const header=Buffer.alloc(13);header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=8;header[9]=2;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(scanlines)),chunk('IEND',Buffer.alloc(0))]);
}
let baseline,sessionCreated=false,error;
try{
  cli(['kv','key','put',sessionKey,JSON.stringify({login:'alt-IGH',id:294467295,expires:Date.now()+20*60000,purpose:'one-off-production-acceptance'}),'--binding','AUTH','--remote','--ttl','1200']);sessionCreated=true;log('Temporary acceptance session provisioned (20 minute maximum).');
  for(let i=0;i<20;i++){try{assert.equal((await call('/session')).login,'alt-IGH');break;}catch(e){if(i===19)throw e;log('Waiting for KV session propagation…');await sleep(5000);}}
  check('production authenticated session');
  baseline=(await call('/posts')).posts;report.originals=baseline;check('captured '+baseline.length+' original article SHA values');
  assert(!baseline.some(p=>p.path===postPath));
  // Draft privacy is enforced at the real API boundary as well as local storage.
  await assert.rejects(call('/post','POST',{title,date,body:'private draft',attrs:{published:false}}),e=>e.status===400);
  assert.equal((await call('/posts')).posts.length,baseline.length);check('unpublished draft rejected without repository changes');
  const image=png();const marker='Live acceptance '+id;
  const post={title,date,attrs:{layout:'post',tags:['acceptance-test'],permalink,custom:{purpose:'disposable-test'}},body:`${marker}\n\n**Rich text** and [link](https://example.com).\n\n![验收图片](data:image/png;base64,${image.toString('base64')})`};
  const created=await call('/post','POST',post);assert.equal(created.path,postPath);log('Created test article: '+created.path);
  const loaded=await call('/post?path='+encodeURIComponent(postPath));assert.equal(loaded.title,title);assert.equal(loaded.attrs.custom.purpose,'disposable-test');assert(!loaded.body.includes('data:image'));
  const imagePath=loaded.body.match(/\/(assets\/uploads\/[\w-]+\.png)/)?.[1];assert(imagePath);report.images.push(imagePath);check('article and local image committed together');
  await deployment(created.commit,'create');
  const html=await publicPage(marker);assert(html.includes(imagePath));assert.equal((html.match(/https:\/\/cloud.umami.is\/script.js/g)||[]).length,1);assert(html.includes('/assets/js/article-analytics.js'));check('public article content and existing statistics scripts');
  const imageResponse=await fetch(site+'/'+imagePath);assert.equal(imageResponse.status,200);assert.equal(imageResponse.headers.get('content-type').split(';')[0],'image/png');assert(Buffer.from(await imageResponse.arrayBuffer()).equals(image));check('published image returns original PNG bytes');
  const editedMarker='Edited acceptance '+id;
  const updated=await call('/post','POST',{...loaded,title:title+' edited',body:loaded.body+'\n\n'+editedMarker});assert.equal(updated.path,postPath);check('existing article updated with stable filename and properties');
  await deployment(updated.commit,'edit');await publicPage(editedMarker);check('edited content deployed to public page');
  await assert.rejects(call('/post','POST',{...loaded,body:'stale version'}),e=>e.status===409);check('stale article SHA cannot overwrite changes');
  const latest=await call('/post?path='+encodeURIComponent(postPath));
  await assert.rejects(call('/post','DELETE',{path:postPath,sha:latest.sha}),e=>e.status===400);check('real delete API requires second confirmation');
}catch(e){error=e;report.error=e.message;log('FAILED '+e.message);}
finally{
  if(sessionCreated){
    try{
      let live;try{live=await call('/post?path='+encodeURIComponent(postPath));}catch(e){if(e.status!==404)throw e;}
      if(live){assert.equal(live.path,postPath);const removed=await call('/post','DELETE',{path:postPath,sha:live.sha,confirm:postPath});await deployment(removed.commit,'delete');await publicPage('',404);check('test article deleted from repository and public website');}
      if(baseline){const after=(await call('/posts')).posts;for(const original of baseline)assert.equal(after.find(p=>p.path===original.path)?.sha,original.sha,'Original article changed: '+original.path);assert(!after.some(p=>p.path===postPath));check('all original articles retain identical Git blob SHA values');}
    }catch(cleanupError){report.cleanupError=cleanupError.message;error ||= cleanupError;log('Cleanup verification failed: '+cleanupError.message);}
    try{await call('/session','DELETE');}catch{}
    cli(['kv','key','delete',sessionKey,'--binding','AUTH','--remote']);check('temporary acceptance session revoked');
  }
  report.complete=!error;report.finished=new Date().toISOString();await mkdir(path.join(root,'_test-results'),{recursive:true});await writeFile(path.join(root,'_test-results/live-acceptance.json'),JSON.stringify(report,null,2));
  log('Report: _test-results/live-acceptance.json');
}
if(error)process.exitCode=1;
