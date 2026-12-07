import assert from 'node:assert/strict';
import {fixture,digest} from './admin-fixture.mjs';
import {parsePost,serializePost} from '../_admin-service/content.mjs';
export async function run(){
  let passed=0;
  async function test(name,fn){await fn();passed++;console.log('PASS '+name);}
  const f=fixture(),token=await f.session();
  const call=async(path,method='GET',body,auth=token,origin=f.env.SITE_ORIGIN)=>{const r=await f.handler(new Request(f.env.SITE_ORIGIN+path,{method,headers:{Origin:origin,...(auth?{Authorization:'Bearer '+auth}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined}),f.env);return {status:r.status,data:await r.json()};};
  await test('anonymous cannot read, publish or delete',async()=>{for(const [method,body]of [['GET',null],['POST',{}],['DELETE',{}]])assert.equal((await call('/post',method,body,null)).status,401);});
  await test('cross origin denied',async()=>assert.equal((await call('/posts','GET',null,token,'https://evil.test')).status,403));
  await test('OAuth state and verifier required',async()=>{assert.equal((await call('/auth/exchange','POST',{code:'fake',verifier:'bad'},null)).status,401);const state='test-state';await f.env.AUTH.put('oauth:'+state,JSON.stringify({challenge:digest('valid-verifier')}));const r=await f.handler(new Request(f.env.SITE_ORIGIN+'/auth/callback?state='+state+'&code=test'),f.env);assert.equal(r.status,302);const code=new URL(r.headers.get('Location')).hash.slice(6);assert.equal((await call('/auth/exchange','POST',{code,verifier:'bad'},null)).status,401);assert.equal((await call('/auth/exchange','POST',{code,verifier:'valid-verifier'},null)).status,200);assert.equal((await call('/auth/exchange','POST',{code,verifier:'valid-verifier'},null)).status,401);});
  const post={title:'测试文章',date:'2026-12-03',body:'这是正文。\n\n**加粗**',attrs:{layout:'post',tags:['测试'],custom:{nested:true}}};let result;
  await test('create article and commit',async()=>{result=await call('/post','POST',post);assert.equal(result.status,200);assert.equal(f.files.size,2);assert.match(f.files.get(result.data.path),/测试文章/);});
  await test('load title date body and arbitrary Front Matter',async()=>{const p=await call('/post?path='+encodeURIComponent(result.data.path));assert.equal(p.data.title,post.title);assert.equal(p.data.attrs.custom.nested,true);assert.match(p.data.body,/加粗/);});
  const path=result.data.path;let loaded=(await call('/post?path='+encodeURIComponent(path))).data;
  await test('edit preserves file path and server publication time despite client changes',async()=>{const edited=await call('/post','POST',{...loaded,title:'新标题',date:'2026-12-02',attrs:{...loaded.attrs,date:'2000-01-01'}});assert.equal(edited.status,200);assert.equal(edited.data.path,path);assert.match(f.files.get(path),/新标题/);assert.equal((await call('/post?path='+encodeURIComponent(path))).data.attrs.date,loaded.attrs.date);});
  await test('stale SHA rejected without overwriting',async()=>{assert.equal((await call('/post','POST',{...loaded,body:'stale'})).status,409);assert.doesNotMatch(f.files.get(path),/stale/);});
  loaded=(await call('/post?path='+encodeURIComponent(path))).data;
  await test('atomic article and image publication',async()=>{const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j5b0AAAAASUVORK5CYII=';const r=await call('/post','POST',{...loaded,body:'![图]('+image+')'});assert.equal(r.status,200);assert.match(f.files.get(path),/\/assets\/uploads\//);assert.doesNotMatch(f.files.get(path),/data:image/);assert.equal([...f.files.keys()].filter(p=>p.startsWith('assets/uploads/')).length,1);});
  await test('drafts and invalid paths rejected',async()=>{for(const value of [{...post,attrs:{published:false}},{...post,path:'../README.md',sha:'abc'}])assert.equal((await call('/post','POST',value)).status,400);});
  loaded=(await call('/post?path='+encodeURIComponent(path))).data;
  await test('failed GitHub request retains committed content',async()=>{const before=f.files.get(path);f.failNext();assert.equal((await call('/post','POST',{...loaded,body:'failed'})).status,502);assert.equal(f.files.get(path),before);});
  await test('branch race does not force push',async()=>{const before=f.head;f.raceNext();assert.equal((await call('/post','POST',{...loaded,body:'race'})).status,409);assert.equal(f.head,before);});
  await test('delete requires confirmation',async()=>assert.equal((await call('/post','DELETE',{path,sha:loaded.sha})).status,400));
  await test('confirmed delete commits repository removal',async()=>{const r=await call('/post','DELETE',{path,sha:loaded.sha,confirm:path});assert.equal(r.status,200);assert.equal(f.files.has(path),false);});
  await test('deployment status tied to commit',async()=>assert.equal((await call('/deployment?sha='+f.head)).data.conclusion,'success'));
  await test('legacy date and HTML body remain editable',async()=>{const p=parsePost('---\ntitle: 旧文\ndate: 2026-12-1\n---\n\n{::nomarkdown}\n<p>原文</p>\n{:/nomarkdown}\n','_posts/2026-12-1-old.md','x');assert.equal(p.date,'2026-12-01');assert.equal(p.publishedAt,'2026-12-01 00:00');assert.match(serializePost(p,p),/\{::nomarkdown\}/);});
  await test('logout invalidates session',async()=>{assert.equal((await call('/session','DELETE')).status,200);assert.equal((await call('/session')).status,401);});
  return {passed};
}

