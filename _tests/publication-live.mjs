// Explicit production acceptance. Creates two disposable posts, then removes them.
import {execFileSync} from 'node:child_process';
import {randomBytes,createHash} from 'node:crypto';
import {writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
import {publicationTime,comparePublication} from '../assets/js/publication-time.mjs';
if(!process.argv.includes('--live'))throw new Error('Production writes require --live');
const root=fileURLToPath(new URL('../',import.meta.url));
const cliPath=process.env.WRANGLER_BIN||path.join(root,'_admin-service/node_modules/wrangler/bin/wrangler.js');
const config=path.join(root,'_admin-service/wrangler.toml');
const api='https://blog-admin-api.weiyi0755.workers.dev',site='https://alt-igh.github.io';
const token=randomBytes(48).toString('base64url'),key='session:'+createHash('sha256').update(token).digest('base64url');
const id=Date.now()+'-'+randomBytes(3).toString('hex');
const report={id,checks:[],commits:[],created:[],complete:false};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const pass=label=>{console.log('PASS '+label);report.checks.push(label);};
function cli(args){
  try{return execFileSync(process.execPath,[cliPath,...args,'--config',config],{cwd:root,encoding:'utf8',env:{...process.env,WRANGLER_SEND_METRICS:'false'},stdio:['ignore','pipe','pipe']});}
  catch {throw new Error('Cloudflare acceptance-session command failed');}
}
async function call(route,method='GET',body){
  const r=await fetch(api+route,{method,headers:{Origin:site,Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(30000)});
  const data=await r.json();if(!r.ok)throw Object.assign(new Error('HTTP '+r.status+': '+data.message),{status:r.status});return data;
}
async function deployment(sha,label){
  for(let i=0;i<90;i++){
    const d=await call('/deployment?sha='+sha);
    if(i%6===0)console.log(label+': '+d.status);
    if(d.status==='completed'){assert.equal(d.conclusion,'success');report.commits.push({sha,label,url:d.url});return;}
    await sleep(5000);
  }
  throw new Error(label+' deployment timeout');
}
async function html(url){const r=await fetch(site+url+'?publication-qa='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(30000)});assert.equal(r.status,200);return r.text();}
async function loaded(p){return call('/post?path='+encodeURIComponent(p));}
async function assertPublicOrder(){
  const posts=(await call('/posts')).posts;
  const parsed=await Promise.all(posts.map(p=>loaded(p.path)));
  parsed.sort(comparePublication);
  const home=await html('/');
  const list=home.slice(home.indexOf('<ul>'),home.indexOf('</ul>'));
  const times=[...list.matchAll(/<time[^>]*>([^<]+)<\/time>/g)].map(m=>m[1]);
  assert.deepEqual(times,parsed.map(p=>p.publishedAt));
  const urls=[...list.matchAll(/<a href="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(urls.length,parsed.length);
  for(const p of report.created){
    const at=parsed.findIndex(x=>x.path===p.path);
    assert.equal(decodeURI(urls[at]),p.permalink);
    assert((await html(p.permalink)).includes('>'+parsed[at].publishedAt+'</time>'));
  }
  return parsed.map(p=>p.path);
}
let baseline,sessionCreated=false,error;
try{
  cli(['kv','key','put',key,JSON.stringify({login:'alt-IGH',id:294467295,expires:Date.now()+20*60000,purpose:'publication-acceptance'}),'--binding','AUTH','--remote','--ttl','1200']);sessionCreated=true;
  for(let i=0;i<20;i++){try{await call('/session');break;}catch(e){if(i===19)throw e;await sleep(3000);}}
  baseline=(await call('/posts')).posts;
  for(const suffix of ['first','second']){
    if(report.created.length){
      while(publicationTime()===report.created[0].publishedAt)await sleep(1000);
    }
    const title='Publication QA '+id+' '+suffix,permalink='/publication-qa-'+id+'-'+suffix+'/';
    const before=publicationTime();
    const r=await call('/post','POST',{title,body:'Disposable publication-time acceptance test.',attrs:{layout:'post',permalink,date:'2000-01-01'},date:'2000-01-01'});
    // Track the deterministic title path before any subsequent read can fail.
    const p={path:r.path,permalink};report.created.push(p);
    const stored=await loaded(r.path);p.publishedAt=stored.publishedAt;
    assert(stored.publishedAt>=before&&stored.publishedAt<=publicationTime());
    assert.match(stored.attrs.date,/^\d{4}-\d{2}-\d{2} \d{2}:\d{2} \+0800$/);
    pass(suffix+' article uses actual Beijing publication minute');
    await deployment(r.commit,'create '+suffix);
  }
  const before=await assertPublicOrder();
  assert(before.indexOf(report.created[1].path)<before.indexOf(report.created[0].path));
  pass('same-day articles sorted by actual publication time; home and detail minute display');
  const original=await loaded(report.created[0].path);
  const edited=await call('/post','POST',{...original,title:original.title+' edited',body:original.body+'\n\nEdited.',date:'2099-01-01',attrs:{...original.attrs,date:'2099-01-01'}});
  assert.equal((await loaded(original.path)).attrs.date,original.attrs.date);
  await deployment(edited.commit,'edit');
  assert.deepEqual(await assertPublicOrder(),before);
  pass('editing retains original timestamp and public ordering');
}catch(e){error=e;report.error=e.message;console.log('FAIL '+e.message);}
finally{
  if(sessionCreated){
    try{
      let last;
      for(const p of report.created){
        let current;try{current=await loaded(p.path);}catch(e){if(e.status===404)continue;throw e;}
        last=await call('/post','DELETE',{path:p.path,sha:current.sha,confirm:p.path});
      }
      if(last)await deployment(last.commit,'cleanup');
      const after=(await call('/posts')).posts;
      if(baseline)for(const p of baseline)assert.equal(after.find(x=>x.path===p.path)?.sha,p.sha,'Original changed: '+p.path);
      for(const p of report.created)assert(!after.some(x=>x.path===p.path));
      pass('test posts removed; all original article blob SHAs unchanged');
    }catch(e){error ||= e;report.cleanupError=e.message;console.log('CLEANUP FAIL '+e.message);}
    try{await call('/session','DELETE');cli(['kv','key','delete',key,'--binding','AUTH','--remote']);pass('temporary acceptance session revoked');}catch(e){error ||= e;}
  }
  report.complete=!error;await mkdir(path.join(root,'_test-results'),{recursive:true});await writeFile(path.join(root,'_test-results/publication-live.json'),JSON.stringify(report,null,2));
}
if(error)process.exitCode=1;
