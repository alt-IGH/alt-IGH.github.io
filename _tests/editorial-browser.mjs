import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve, extname} from 'node:path';
import {createRequire} from 'node:module';
import {fixture, bindNotes} from './admin-fixture.mjs';

// Run against a complete local Jekyll build. The browser's writes use the isolated Worker fixture.
const build = process.argv[2];
assert.ok(build, 'Pass the Jekyll build directory');
const {chromium} = createRequire(import.meta.url)('playwright');
const fake = fixture();
await bindNotes(fake.env);
const origin = fake.env.SITE_ORIGIN;
const token = await fake.session();
const browser = await chromium.launch({headless: true, executablePath: process.env.EDGE_PATH});
const context = await browser.newContext({viewport: {width: 1440, height: 1000}});
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.json': 'application/json'
};
let failSearch = false;

await context.route('**/*', async route => {
  const request = route.request();
  const url = new URL(request.url());
  if (url.origin !== origin) return route.abort();
  if (url.pathname.startsWith('/api/')) {
    const response = await fake.handler(new Request(origin + url.pathname.slice(4) + url.search, {
      method: request.method(),
      headers: request.headers(),
      body: request.postData() || undefined
    }), fake.env);
    return route.fulfill({status: response.status, headers: Object.fromEntries(response.headers), body: await response.text()});
  }
  if (url.pathname === '/assets/js/admin-config.js') {
    return route.fulfill({contentType: types['.js'], body: 'window.BLOG_ADMIN = {api: location.origin + "/api"}'});
  }
  if (failSearch && url.pathname === '/search-index.json') return route.fulfill({status: 503});
  const relative = decodeURIComponent(url.pathname).slice(1) + (url.pathname.endsWith('/') ? 'index.html' : '');
  const body = await readFile(resolve(build, relative)).catch(() => null);
  return body ? route.fulfill({contentType: types[extname(relative)], body}) : route.fulfill({status: 404});
});

const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const visible = (selector) => page.locator(selector).waitFor({state: 'visible'});
const overflow = () => page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
const capture = async name => {
  if (process.env.EDITORIAL_SCREENSHOTS) {
    await page.screenshot({path: resolve(process.env.EDITORIAL_SCREENSHOTS, name + '.png')});
  }
};

try {
  await page.goto(origin);
  const rows = page.locator('.post-row');
  const total = await rows.count();
  assert.ok(total > 1);
  assert.equal(await page.locator('#quick-note').isVisible(), false);
  assert.equal(await page.locator('.post-actions a').count(), 0);
  const dates = await rows.locator('time').evaluateAll(elements => elements.map(time => Date.parse(time.dateTime)));
  assert.deepEqual(dates, [...dates].sort((a, b) => b - a));
  await capture('editorial-home-desktop');
  assert.equal(await page.locator('img').evaluateAll(images => images.every(img => img.naturalWidth > 0)), true);
  const paths = () => rows.evaluateAll(items => items.map(row => row.dataset.postPath));
  const original = await paths();
  await page.locator('[data-sort]').click();
  const ordered = original.map((path,i) => ({path,date:dates[i]})).sort((a,b) => a.date - b.date);
  assert.deepEqual(await paths(), ordered.map(p => p.path));
  await page.locator('[data-sort]').click();
  assert.deepEqual(await paths(), original);
  await page.locator('[data-random]').click();
  await visible('[data-article-content]');
  await page.goBack();
  await page.keyboard.press('/');
  await page.locator('[data-post-search]:focus').waitFor();

  const bodies = JSON.parse(await readFile(resolve(build, 'search-index.json'), 'utf8'));
  const summaries = (await rows.locator('h3, .post-excerpt').allTextContents()).join(' ');
  const phrase = Object.values(bodies).flatMap(body => body.match(/\p{Script=Han}{4,12}/gu) || [])
    .find(phrase => !summaries.includes(phrase));
  assert.ok(phrase, 'Use a phrase that appears only in full text');
  const search = page.getByRole('searchbox');
  await search.fill(phrase);
  await page.waitForFunction(total => {
    const visible = document.querySelectorAll('.post-row:not([hidden])').length;
    return visible > 0 && visible < total;
  }, total);
  await visible('.post-row:not([hidden]) .search-match mark');
  assert.equal(await page.locator('.post-row:not([hidden]) .search-match mark').first().textContent(), phrase);
  await capture('editorial-search');
  await search.fill('no-results-zh-677514');
  await visible('[data-index-empty]');
  await search.clear();
  await page.waitForFunction(total => document.querySelectorAll('.post-row:not([hidden])').length === total, total);

  const article = await rows.first().locator('.post-title').getAttribute('href');
  await rows.first().locator('.post-title').click();
  await visible('[data-article-content]');
  assert.ok((await page.locator('.reading').boundingBox()).width <= 750);
  await capture('editorial-article-desktop');
  await page.getByRole('button', {name:'增大字号'}).click();
  await page.reload();
  assert.equal(await page.locator('.type-controls span').textContent(), '18');
  await page.getByRole('button', {name:'恢复默认字号'}).click();
  assert.equal(await page.locator('.type-controls span').textContent(), '17');
  await page.getByRole('link', {name: /上一篇|下一篇/}).first().click();
  assert.notEqual(new URL(page.url()).pathname, article);
  await page.getByRole('link', {name: /返回首页/}).click();
  await page.getByRole('link', {name: '归档', exact: true}).click();
  const year = page.getByRole('combobox', {name: '年份'});
  const month = page.getByRole('combobox', {name: '月份'});
  await year.selectOption({index: 1});
  await month.selectOption({index: 1});
  const selected = (await year.inputValue()) + '-' + (await month.inputValue());
  const filteredDates = await page.locator('.post-row:not([hidden]) time').evaluateAll(elements => elements.map(time => time.dateTime));
  assert.ok(filteredDates.length && filteredDates.every(date => date.startsWith(selected)));
  await capture('editorial-archive-desktop');
  await page.reload();
  assert.equal((await year.inputValue()) + '-' + (await month.inputValue()), selected);
  failSearch = true;
  await page.getByRole('searchbox').fill('篝火');
  await visible('[data-index-status]');
  await page.getByText('正文索引暂时无法读取，已按标题和摘要搜索。').waitFor();
  failSearch = false;

  for (const width of [320, 390, 768]) {
    await page.setViewportSize({width, height: 844});
    for (const path of ['/', '/archive/', '/about/', article, '/admin/']) {
      await page.goto(origin + path);
      assert.equal(await overflow(), false, width + 'px ' + path);
      if (width === 390 && path === '/') await capture('editorial-home-mobile');
      if (width === 390 && path === article) await capture('editorial-article-mobile');
    }
  }

  await visible('#login');
  await page.evaluate(value => localStorage.setItem('blog-admin-session', value), token);
  await page.setViewportSize({width: 1440, height: 1000});
  await page.goto(origin);
  await visible('#quick-note section:not([inert])');
  await capture('editorial-quick-note');
  await page.setViewportSize({width: 390, height: 844});
  assert.equal(await page.locator('#quick-note').isVisible(), false);
  assert.equal(await rows.first().getByRole('link', {name: /^删除 /}).isVisible(), true);
  await page.getByRole('button', {name:'随手记',exact:true}).click();
  await visible('#quick-note section:not([inert])');
  await capture('editorial-quick-mobile');
  assert.equal(await overflow(), false);
  await page.reload();
  await page.getByRole('button', {name:'随手记',exact:true}).click();
  await visible('#quick-note section:not([inert])');
  await capture('editorial-quick-fresh');
  assert.equal(await overflow(), false);
  const noteBody = page.getByRole('textbox', {name:'随手记正文'});
  await noteBody.fill('小屏随手记');
  await page.getByText('草稿已同步').waitFor();
  await page.getByRole('button', {name:'收起随手记'}).click();
  await page.getByRole('button', {name:'随手记',exact:true}).click();
  assert.match(await noteBody.innerText(), /小屏随手记/);
  await page.setViewportSize({width:320, height:700});
  assert.equal(await overflow(), false);
  await page.setViewportSize({width: 1440, height: 1000});
  await page.goto(origin + '/admin/?new=1');
  const editor = page.locator('.toastui-editor-ww-container [contenteditable=true]').first();
  await editor.waitFor();
  await page.getByRole('textbox', {name: '文章标题'}).fill('编辑验收');
  await editor.fill('测试正文');
  await page.getByText(/已保存到此浏览器 ·/).waitFor();
  await page.goto(origin + '/admin/');
  assert.equal(await page.getByRole('textbox', {name: '文章标题'}).inputValue(), '编辑验收');
  await capture('editorial-editor-desktop');
  await page.setViewportSize({width: 390, height: 844});
  await page.reload();
  await editor.waitFor();
  await capture('editorial-editor-mobile');
  const more = page.locator('#editor .toastui-editor-toolbar-icons.more');
  await more.click();
  await capture('editorial-more');
  assert.equal(await overflow(), false);
  await more.click();
  await page.locator('.toastui-editor-mode-switch').getByText('Markdown', {exact: true}).click();
  await page.locator('.toastui-editor-md-container [contenteditable=true]').first().waitFor();
  assert.equal(await overflow(), false);
  await page.getByRole('button', {name: /所有文章/}).click();
  await visible('#library');
  await capture('editorial-library-mobile');
  await page.getByRole('button', {name: /本地草稿/}).click();
  await page.getByRole('button', {name: '编辑验收'}).waitFor();
  await page.getByRole('button', {name: '移除草稿'}).click();
  await page.getByRole('dialog').getByRole('button', {name: '确认删除'}).click();
  await page.getByRole('button', {name: '编辑验收'}).waitFor({state: 'detached'});

  await page.getByRole('button', {name: '新建文章'}).click();
  await page.getByRole('textbox', {name: '文章标题'}).fill('新文章验收');
  await page.getByRole('textbox', {name: '文章正文'}).fill('验收发布正文');
  await page.getByRole('button', {name: '发布文章'}).click();
  await page.getByText(/部署成功/).waitFor();
  const published = [...fake.files].find(([, body]) => body.includes('验收发布正文'));
  assert.ok(published);
  await page.goto(origin + '/admin/?edit=' + encodeURIComponent(published[0]));
  await editor.fill('验收更新正文');
  await page.getByRole('button', {name: '提交更新'}).click();
  await page.getByText(/部署成功/).waitFor();
  assert.match(fake.files.get(published[0]), /验收更新正文/);

  const target = [...fake.files.keys()].find(path => path.startsWith('_posts/'));
  await page.goto(origin + '/admin/?delete=' + encodeURIComponent(target));
  await page.getByRole('dialog').getByRole('button', {name: '取消'}).click();
  assert.equal(fake.files.has(target), true);
  await page.goto(origin + '/admin/?delete=' + encodeURIComponent(target));
  await page.getByRole('dialog').getByRole('button', {name: '确认删除'}).click();
  await page.getByText(/部署成功/).waitFor();
  assert.equal(fake.files.has(target), false);
  await page.getByRole('button', {name: '退出登录'}).click();
  await visible('#login');
  assert.deepEqual(errors, []);

  console.log('PASS built pages, desktop and narrow layouts, search and fallback, archive, pagination, admin actions, autosave, restore, publish, edit, delete confirmation and logout');
} finally {
  await browser.close();
}
