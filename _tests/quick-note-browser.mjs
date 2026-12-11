import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {fixture,bindNotes} from './admin-fixture.mjs';
import {parsePost} from '../_admin-service/content.mjs';

const {chromium} = createRequire(import.meta.url)('playwright');
const fake = fixture();
await bindNotes(fake.env);
const origin = fake.env.SITE_ORIGIN, token = await fake.session();
const profile = await mkdtemp(join(tmpdir(),'blog-quick-note-'));
const options = {executablePath:process.env.EDGE_PATH,headless:true,viewport:{width:1100,height:800}};
async function wire(context) {
  await context.route(origin+'/**',async route=>{
    const request = route.request(), url=new URL(request.url());
    if (url.pathname.startsWith('/api/')) {
      const response = await fake.handler(new Request(origin+url.pathname.slice(4)+url.search,{
        method:request.method(),headers:request.headers(),body:request.postData() || undefined
      }),fake.env);
      await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
    } else if (url.pathname === '/') {
      const rows = [...fake.files].filter(([path])=>path.startsWith('_posts/')).map(([path,raw])=>parsePost(raw,path,''))
        .sort((a,b)=>b.publishedTimestamp-a.publishedTimestamp).map(post=>`<li data-post-path="${post.path}"><h3><a href="/article">${post.title || '无标题'}</a></h3><time datetime="${new Date(post.publishedTimestamp).toISOString()}">${post.publishedAt}</time><div class="post-actions"></div></li>`);
      await route.fulfill({contentType:'text/html; charset=utf-8',body:`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
        <script>window.BLOG_ADMIN={api:location.origin+'/api'}</script><script id="blog-admin-entry" type="module" src="/assets/js/admin-entry.js" data-admin-url="/admin/"></script>
        </head><body><nav class="blog-admin-entry"><a href="/admin/">管理</a></nav><main><div id="quick-note" hidden></div><ul id="home-posts">${rows.join('')}</ul><p id="home-post-count">共 ${rows.length} 篇文章</p></main></body></html>`});
    } else if (url.pathname.startsWith('/assets/')) {
      const body = await readFile(new URL('..'+url.pathname,import.meta.url));
      await route.fulfill({contentType:url.pathname.endsWith('.css')?'text/css':'text/javascript',body});
    } else await route.fulfill({status:404});
  });
}

const panel = page=>page.locator('#quick-note');
const field = page=>page.locator('.toastui-editor-ww-container [contenteditable=true]').first();
const status = page=>panel(page).locator('[data-status]');
const waitText = (locator,text)=>locator.filter({hasText:text}).waitFor();
const waitReady = page=>panel(page).locator('section:not([inert])').waitFor();
const saveStatus = page=>waitText(status(page),'草稿已同步');
const launch = async()=>{
  const context=await chromium.launchPersistentContext(profile,options);
  await wire(context);
  return context;
};
let context, browser;
try {
  context = await launch();
  let page = context.pages()[0];
  await page.goto(origin);
  await page.getByRole('link',{name:'管理',exact:true}).waitFor();
  assert.equal(await panel(page).isVisible(),false);
  await page.evaluate(value=>localStorage.setItem('blog-admin-session',value),token);
  await page.reload();
  await waitReady(page);
  const box = await field(page).boundingBox();
  await field(page).fill(Array.from({length:20},(_,index)=>'正文第 '+index+' 行').join('\n'));
  await saveStatus(page);
  assert.ok((await field(page).boundingBox()).height>box.height);
  assert.ok((await panel(page).locator('[data-words]').textContent()).includes('100'));
  await page.reload();
  await waitReady(page);
  assert.match(await field(page).innerText(),/正文第 19 行/);
  await context.close();
  context = await launch();
  page = context.pages()[0];
  await page.goto(origin);
  await waitReady(page);
  assert.match(await field(page).innerText(),/正文第 19 行/);
  await page.getByRole('button',{name:'新建随手记'}).click();
  await field(page).fill('私密正文');
  await page.getByRole('button',{name:'私密保存'}).click();
  await waitText(status(page),'已私密保存');
  assert.equal(fake.files.size,1);

  browser = await chromium.launch(options);
  const other = await browser.newContext({viewport:{width:1100,height:800},storageState:{
    cookies:[],origins:[{origin,localStorage:[{name:'blog-admin-session',value:token}]}]
  }});
  await wire(other);
  const otherPage = await other.newPage();
  await otherPage.goto(origin);
  await waitReady(otherPage);
  await otherPage.getByText('草稿与私密文章').click();
  await waitText(panel(otherPage).locator('[data-library]'),'私密');
  const privateRow = panel(otherPage).locator('[data-library] li').filter({hasText:'私密'});
  await privateRow.getByRole('button',{name:'无标题',exact:true}).click();
  await waitText(status(otherPage),'已私密保存');
  assert.match(await field(otherPage).innerText(),/私密正文/);
  await privateRow.getByRole('button',{name:'删除 无标题'}).click();
  await otherPage.getByRole('dialog').getByRole('button',{name:'确认删除'}).click();
  await privateRow.waitFor({state:'detached'});
  await otherPage.getByRole('button',{name:'新建随手记'}).click();
  await field(otherPage).fill('公开正文');
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j5b0AAAAASUVORK5CYII=';
  await field(otherPage).evaluate((element,png)=>{
    const bytes=Uint8Array.from(atob(png),character=>character.charCodeAt(0));
    const data = new DataTransfer();
    data.items.add(new File([bytes],'note.png',{type:'image/png'}));
    element.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data}));
  },png);
  await field(otherPage).getByRole('img',{name:'note.png'}).waitFor();
  await field(otherPage).evaluate((element,png)=>{
    const bytes=Uint8Array.from(atob(png),character=>character.charCodeAt(0));
    const data = new DataTransfer();
    data.items.add(new File([bytes],'drag.png',{type:'image/png'}));
    element.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:data}));
  },png);
  await field(otherPage).locator('img[src^="data:"]').nth(1).waitFor();
  await panel(otherPage).locator('.toastui-editor-mode-switch').getByText('Markdown',{exact:true}).click();
  const markdown = panel(otherPage).locator('.toastui-editor-md-container [contenteditable=true]').first();
  await markdown.press('End');
  await otherPage.keyboard.insertText(' **加粗**');
  await otherPage.getByRole('button',{name:'公开发布'}).click();
  await otherPage.locator('#home-posts li').first().getByRole('link',{name:'无标题',exact:true}).waitFor();
  assert.match(await otherPage.locator('#home-posts li').first().getByRole('link',{name:'编辑 无标题'}).getAttribute('href'),/^\/admin\/\?edit=/);
  assert.equal(await otherPage.locator('#quick-note-title').inputValue(),'');
  assert.doesNotMatch(await markdown.innerText(),/公开正文|加粗/);
  const publicPost = [...fake.files].find(([path])=>path.includes('-note-'));
  assert.match(publicPost[1],/\*\*加粗\*\*/);
  assert.equal([...publicPost[1].matchAll(/\/assets\/uploads\//g)].length,2);
  const mobile = await other.newPage({viewport:{width:390,height:844}});
  await mobile.setViewportSize({width:390,height:844});
  await mobile.goto(origin);
  await mobile.getByRole('link',{name:'新建文章'}).waitFor();
  assert.equal(await panel(mobile).isVisible(),false);
  await otherPage.evaluate(()=>localStorage.removeItem('blog-admin-session'));
  await otherPage.reload();
  await otherPage.getByRole('link',{name:'管理',exact:true}).waitFor();
  assert.equal(await panel(otherPage).isVisible(),false);
  console.log('PASS guest and mobile, browser restart, autosave and resize, cross-device notes, deletion, paste/drop, Markdown, publish and edit link');
} finally {
  await browser?.close();
  await context?.close();
  await rm(profile,{recursive:true,force:true});
}
