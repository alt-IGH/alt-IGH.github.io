import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {parsePost,serializePost} from '../_admin-service/content.mjs';
import {fixture} from './admin-fixture.mjs';
const require=createRequire(import.meta.url);
const {chromium}=require('playwright');
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH,headless:true});
try {
  const page=await browser.newPage();
  await page.route('https://editor.test/',route=>route.fulfill({body:'<html><div id="editor"></div><div id="preview" class="toastui-editor-md-preview"></div><div id="published" class="markdown-body"></div></html>',contentType:'text/html'}));
  await page.goto('https://editor.test/');
  for(const path of ['assets/vendor/toastui-editor.min.css','assets/css/blog-writing.css','assets/css/article-content.css','assets/css/admin.css'])await page.addStyleTag({path});
  await page.addScriptTag({path:'assets/vendor/toastui-editor-all.min.js'});
  await page.addScriptTag({content:(await readFile('assets/js/editor-line-breaks.js','utf8')).replace('export function','function')});
  await page.evaluate(()=>{
    window.e=new toastui.Editor({el:document.querySelector('#editor'),initialEditType:'wysiwyg',usageStatistics:false,plugins:[editorLineBreaks]});
    window.v=toastui.Editor.factory({el:document.querySelector('#preview'),viewer:true,usageStatistics:false});
  });
  const f=fixture(),token=await f.session();
  for(const width of [1100,390]){
    await page.setViewportSize({width,height:900});
    for(const count of [1,2,3,4,5]){
      await page.evaluate(()=>e.setMarkdown(''));
      const surface=page.locator('#editor .toastui-editor-ww-container [contenteditable=true]');
      await surface.click();await page.keyboard.type('A');
      for(let i=0;i<count;i++)await page.keyboard.press('Enter');
      await page.keyboard.type('B');
      const md=await page.evaluate(()=>e.getMarkdown());
      const raw=serializePost({title:'换行测试',date:'2026-12-03',body:md});
      assert.equal(parsePost(raw,'_posts/2026-12-03-test.md','x').body,md+'\n');
      const response=await f.handler(new Request(f.env.SITE_ORIGIN+'/post',{method:'POST',headers:{Origin:f.env.SITE_ORIGIN,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({title:`lines-${width}-${count}`,date:'2026-12-03',body:md})}),f.env);
      assert.equal(response.status,200);const {path}=await response.json();
      assert.equal(parsePost(f.files.get(path),path,'x').body,md+'\n');
      const ruby=spawnSync(process.env.RUBY || 'ruby',['_tests/render-markdown.rb'],{input:md,encoding:'utf8'});
      assert.equal(ruby.status,0,ruby.stderr);
      const metrics=await page.evaluate(({md,html})=>{
        e.setMarkdown(md);v.setMarkdown(md);document.querySelector('#published').innerHTML=html;
        function delta(root){const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);const y={};let node;while(node=walker.nextNode())for(const letter of ['A','B']){const i=node.textContent.indexOf(letter);if(i>=0){const range=document.createRange();range.setStart(node,i);range.setEnd(node,i+1);y[letter]=range.getBoundingClientRect().top;}}return y.B-y.A;}
        return {saved:e.getMarkdown(),wysiwyg:delta(document.querySelector('#editor .toastui-editor-ww-container .ProseMirror')),preview:delta(document.querySelector('#preview')),published:delta(document.querySelector('#published')),line:parseFloat(getComputedStyle(document.querySelector('#published')).lineHeight)};
      },{md,html:ruby.stdout});
      assert.equal(metrics.saved,md,'reload must not grow blank lines');
      for(const mode of ['wysiwyg','preview','published'])assert.ok(Math.abs(metrics[mode]-count*metrics.line)<1,JSON.stringify({width,count,mode,metrics,md,html:ruby.stdout}));
      console.log(`PASS ${width}px / ${count} Enter: extraction, save, reload, preview, Kramdown`);
    }
  }
  const syntax='# 标题\n\n**粗体** *斜体* ~~删除~~ [链接](https://example.com)\n\n- 项目\n- [x] 完成\n\n> 引用\n\n| A | B |\n| --- | --- |\n| C | D |\n\n```js\nconst example = "<br>";\n\nconsole.log(example);\n```';
  const result=await page.evaluate(syntax=>{e.setMarkdown(syntax);const first=e.getMarkdown();e.setMarkdown(first);return {first,second:e.getMarkdown()};},syntax);
  assert.equal(result.first,result.second);
  for(const fragment of ['# 标题','**粗体**','~~删除~~','[链接](https://example.com)','[x] 完成','> 引用','| A | B |','const example = "<br>";\n\nconsole.log(example);'])assert.ok(result.first.includes(fragment),fragment);
  for(const [block,tag] of [['# heading','h1'],['- list','ul'],['> quote','blockquote'],['```js\ncode\n```','pre']]){
    const md=await page.evaluate(block=>{e.setMarkdown('A\n\n<br>\n\n'+block);return e.getMarkdown();},block);
    const rendered=spawnSync(process.env.RUBY || 'ruby',['_tests/render-markdown.rb'],{input:md,encoding:'utf8'});
    assert.equal(rendered.status,0,rendered.stderr);
    assert.match(rendered.stdout,new RegExp('<'+tag+'[ >]'),md);
  }
  console.log('PASS Markdown syntax and code blocks roundtrip');
  await page.evaluate(syntax=>{e.changeMode('markdown');e.setMarkdown(syntax);},syntax);
  assert.equal(await page.evaluate(()=>e.getMarkdown()),syntax,'Markdown mode must preserve source verbatim');
  await page.evaluate(()=>e.changeMode('wysiwyg'));
  await page.evaluate(()=>{e.setMarkdown('word');e.setSelection(1,5);e.exec('bold');});
  assert.match(await page.evaluate(()=>e.getMarkdown()),/\*\*word\*\*/);
  console.log('PASS toolbar bold command');
} finally {await browser.close();}
