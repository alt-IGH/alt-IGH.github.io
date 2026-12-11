import assert from 'node:assert/strict';
import {test} from 'node:test';
import {fixture,digest,bindNotes} from './admin-fixture.mjs';

test('admin-only notes persist independently, and stale writes or deletes cannot overwrite',async()=>{
  const f = fixture();
  await bindNotes(f.env);
  const token = await f.session();
  const call = async(path,method='GET',data,auth=token)=>{
    const response = await f.handler(new Request(f.env.SITE_ORIGIN+path,{
      method,headers:{...(auth?{Authorization:'Bearer '+auth}:{}),'Content-Type':'application/json'},
      body:data===undefined ? undefined : JSON.stringify(data)
    }),f.env);
    return {status:response.status,data:await response.json()};
  };
  const first = '/note?id='+crypto.randomUUID(), second = '/note?id='+crypto.randomUUID();
  const body = 'a'.repeat(256*1024-1)+'🙂'+'abc'.repeat(700000);
  const draft = {title:'',body,kind:'draft',revision:null};
  assert.equal((await call('/notes','GET',undefined,null)).status,401);
  assert.equal((await call(first,'POST',draft,null)).status,401);
  assert.equal((await call(first,'DELETE',undefined,null)).status,401);
  const firstSave = await call(first,'POST',draft);
  assert.equal(firstSave.status,200);
  assert.equal((await call(second,'POST',{...draft,kind:'private',body:'私密正文'})).status,200);
  const listing = (await call('/notes')).data.notes;
  assert.equal(listing.length,2);
  assert.ok(listing.every(note=>!Object.hasOwn(note,'body')));
  const reopened = (await call(first)).data;
  assert.equal(reopened.body,body);
  const update = await call(first,'POST',{...draft,body:'设备二',revision:reopened.revision});
  assert.equal(update.status,200);
  assert.equal((await call(first,'POST',{...draft,revision:reopened.revision})).status,409);
  assert.equal((await call(first+'&revision='+reopened.revision,'DELETE')).status,409);
  assert.equal((await call(first+'&revision='+update.data.revision,'DELETE')).status,200);
  assert.equal((await call(first)).status,404);
  assert.equal(f.logs.length,0);
});

test('titleless quick publishing reuses GitHub image commits and deduplicates retry',async()=>{
  const f = fixture(), token = await f.session();
  const body = '![图](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j5b0AAAAASUVORK5CYII=)';
  const data = {title:'',body,noteId:crypto.randomUUID()};
  const call = async()=>f.handler(new Request(f.env.SITE_ORIGIN+'/post',{
    method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(data)
  }),f.env);
  const response = await call();
  assert.equal(response.status,200);
  const first = await response.json();
  assert.equal(first.title,'');
  assert.match(first.publishedAt,/^\d{4}-\d\d-\d\d \d\d:\d\d$/);
  assert.match(f.files.get(first.path),/title: ""/);
  assert.match(f.files.get(first.path),/\/assets\/uploads\//);
  assert.equal((await (await call()).json()).path,first.path);
  assert.equal(f.head,first.commit);
});

test('new authenticated sessions last 90 days and logout revokes them',async()=>{
  const f = fixture();
  await f.env.AUTH.put('exchange:test',JSON.stringify({id:f.env.ADMIN_ID,login:f.env.ADMIN_LOGIN,challenge:digest('verifier')}));
  const request=(path,options)=>f.handler(new Request(f.env.SITE_ORIGIN+path,options),f.env);
  const result=await request('/auth/exchange',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:'test',verifier:'verifier'})});
  const {token,expires}=await result.json();
  assert.ok(Math.abs(expires-Date.now()-90*86400000)<1000);
  const headers={Authorization:'Bearer '+token};
  assert.equal((await request('/session',{headers})).status,200);
  assert.equal((await request('/session',{method:'DELETE',headers})).status,200);
  assert.equal((await request('/session',{headers})).status,401);
});
