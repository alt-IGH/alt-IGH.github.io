import assert from 'node:assert/strict';
import {test} from 'node:test';
import {publicationTime, publicationTimestamp, comparePublication} from '../assets/js/publication-time.mjs';
import {parsePost,serializePost} from '../_admin-service/content.mjs';
import {fixture} from './admin-fixture.mjs';

test('Beijing dates, midnight, offsets and minutes are independent of host timezone',()=>{
  assert.equal(publicationTime(new Date('2026-12-06T16:03:59Z')),'2026-12-07 00:03');
  assert.equal(publicationTime('2026-12-07'),'2026-12-07 00:00');
  assert.equal(publicationTime('2026-1-2'),'2026-01-02 00:00');
  assert.equal(publicationTime('2026-12-06T18:32:15Z'),'2026-12-07 02:32');
  assert.equal(publicationTime('2026-12-07 10:32:00 +0800'),'2026-12-07 10:32');
  for(const invalid of ['2026-02-30','2026-12-07 24:00','2026-12-07 12:60'])assert.throws(()=>publicationTime(invalid));
});

test('new publication uses server time, ignores stale draft dates and needs no date field',()=>{
  const now=new Date('2026-12-06T16:03:59Z');
  for(const extra of [{},{date:'2000-01-01',attrs:{date:'2099-01-01'}}]){
    const raw=serializePost({title:'new',body:'正文',...extra},null,now);
    const p=parsePost(raw,'_posts/2026-12-07-new.md','x');
    assert.equal(p.attrs.date,'2026-12-07 00:03 +0800');
    assert.equal(p.publishedTimestamp,Date.parse('2026-12-06T16:03:00Z'));
  }
});

test('edits preserve original date metadata including legacy and filename-only dates',()=>{
  for(const date of ['2026-12-1','2026-12-01 13:30:23 +0800','2026-12-01T02:30:00Z',null]){
    const original=parsePost(`---\ntitle: old\n${date?'date: '+date+'\n':''}tags: [保留]\n---\n\n原正文\n`,'_posts/2026-12-01-old.md','old-sha');
    const edited=parsePost(serializePost({...original,title:'edit',date:'2099-01-01',attrs:{...original.attrs,date:'2000-01-01'}},original),'_posts/2026-12-01-old.md','new-sha');
    assert.equal(edited.attrs.date,original.attrs.date);
    assert.equal(edited.publishedTimestamp,original.publishedTimestamp);
    assert.equal(edited.body.trim(),original.body.trim());
    assert.deepEqual(edited.attrs.tags,['保留']);
  }
});

test('same-day minute sorting is stable for equal timestamps',()=>{
  const posts=[['legacy-z','2026-12-07'],['legacy-a','2026-12-7'],['early','2026-12-07 09:05'],['later','2026-12-07 09:06'],['same-minute','2026-12-07 09:05']].map(([title,date])=>({title,publishedTimestamp:publicationTimestamp(date)}));
  assert.deepEqual(posts.sort(comparePublication).map(p=>p.title),['later','early','same-minute','legacy-z','legacy-a']);
});

test('real Worker route stamps create, protects legacy edits, and preserves sorting after edits',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-07T02:15:59Z')});
  const f=fixture(),token=await f.session();
  const call=async(route,body)=>{
    const r=await f.handler(new Request(f.env.SITE_ORIGIN+route,{method:body?'POST':'GET',headers:{Origin:f.env.SITE_ORIGIN,Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined}),f.env);
    assert.equal(r.status,200,await r.clone().text());return r.json();
  };
  const a=await call('/post',{title:'z',body:'正文',date:'2000-01-01',attrs:{date:'2099-01-01'}});
  assert.equal(a.path,'_posts/2026-12-07-z.md');
  const pa=await call('/post?path='+encodeURIComponent(a.path));
  assert.equal(pa.publishedAt,'2026-12-07 10:15');
  const b=await call('/post',{title:'a',body:'正文'});
  t.mock.timers.tick(60000);
  const c=await call('/post',{title:'c',body:'正文'});
  const ordered=async()=>{
    const {posts}=await call('/posts');
    return (await Promise.all(posts.map(p=>call('/post?path='+encodeURIComponent(p.path))))).sort(comparePublication).map(p=>p.path);
  };
  const before=await ordered();
  assert.deepEqual(before.slice(0,3),[c.path,a.path,b.path]);
  await call('/post',{...pa,title:'edited',date:'2099-01-01',attrs:{date:'2099-01-01'},body:'修改'});
  assert.equal((await call('/post?path='+encodeURIComponent(a.path))).attrs.date,pa.attrs.date);
  const oldPath='_posts/2026-08-18-first-post.md',old=await call('/post?path='+oldPath);
  await call('/post',{...old,attrs:{...old.attrs,date:'2099-01-01'},body:'修改旧文'});
  const oldEdited=await call('/post?path='+oldPath);
  assert.equal(oldEdited.attrs.date,'2026-08-18');
  assert.equal(oldEdited.publishedAt,'2026-08-18 00:00');
  assert.deepEqual(await ordered(),before);
});
