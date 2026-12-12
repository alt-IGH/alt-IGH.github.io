import * as jsyaml from '../vendor/yaml.mjs';
import {editorLineBreaks} from './editor-line-breaks.js';
import {publicationTime, comparePublication} from './publication-time.mjs';
import {api, adminRequest, sessionKey, sessionToken, setSession} from './admin-session.mjs';
import {imageData, wordCount} from './writing-tools.mjs';
import {openLinkManager} from './link-manager.js';
const $ = id => document.getElementById(id);
let user, editor, current, list=[], drafts=[], tab='published', suppress=false, bodyChanged=false, hasEdits=false, pendingSave=Promise.resolve(), busy=false, generation=0, pollTimer;
const notice=(message)=>{$('notice').textContent=message;};
$('manage-links').onclick = () => openLinkManager({onSave:()=>notice('首页链接已保存。')});
window.addEventListener('blog-admin-session-change',()=>{if(user && !sessionToken()) hideAdmin();});
const show=id=>{
  $('admin-loading').hidden=true;
  const messages = $('messages');
  if (id === 'writing') document.querySelector('.writing-actions').append(messages);
  else $('admin-loading').after(messages);
  for(const name of ['login','library','writing']) $(name).hidden=name!==id;
};
async function request(path, options={}) {
  try {return await adminRequest(path,options);}
  catch(error) {if(error.status===401 && !sessionToken()) hideAdmin(); throw error;}
}
function hideAdmin(){
  user=null;current=null;editor?.setMarkdown('');$('identity').textContent='';$('logout').hidden=true;
  generation++;clearTimeout(pollTimer);setFocusMode(false);$('deployment').textContent='';show('login');
}
window.addEventListener('storage',event=>{if(event.key===sessionKey && !sessionToken())hideAdmin();});
function dbOpen(){return new Promise((resolve,reject)=>{const r=indexedDB.open('blog-private-writing',1);r.onupgradeneeded=()=>r.result.createObjectStore('drafts',{keyPath:'id'});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
const dbPromise=dbOpen();
async function store(mode, action){const db=await dbPromise;return new Promise((resolve,reject)=>{const tx=db.transaction('drafts',mode), r=action(tx.objectStore('drafts'));let result;r.onsuccess=()=>{result=r.result;};tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});}
function values(){return {...current,title:$('title').value,body:bodyChanged?editor.getMarkdown():current.body,attrsText:$('attrs').value,updated:Date.now(),owner:user.login.toLowerCase()};}
function words(){const md=bodyChanged?editor.getMarkdown():current?.body||'';$('word-count').textContent=`${wordCount(md)} 字 / 词`;}
function saveDraft(manual=false){
  if(!current || !user) return Promise.resolve();
  if(!hasEdits && !manual) return Promise.resolve();
  const draft=values(); current=draft; $('saved').textContent='正在保存到此浏览器…';
  pendingSave=pendingSave.catch(()=>{}).then(()=>store('readwrite',s=>s.put(draft))).then(()=>{$('saved').textContent='已保存到此浏览器 · '+new Date(draft.updated).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'}); if(manual)notice('草稿已保存在此浏览器，未上传 GitHub。建议定期导出备份。');}).catch(e=>{$('saved').textContent='本地保存失败，请立即导出备份';notice('浏览器存储不可用或空间不足：'+e.message);throw e;});
  return pendingSave;
}
function changed(body=false){if(suppress || !current) return;hasEdits=true;if(body)bodyChanged=true;words();saveDraft().catch(()=>{});}
function makeEditor(){
  if(editor)return;
  editor=new toastui.Editor({el:$('editor'),height:'auto',minHeight:'420px',initialEditType:'wysiwyg',plugins:[editorLineBreaks],language:'zh-CN',previewStyle:innerWidth>700?'vertical':'tab',usageStatistics:false,autofocus:false,placeholder:'开始写作…',customHTMLSanitizer:html=>DOMPurify.sanitize(html,{USE_PROFILES:{html:true}}),toolbarItems:[['heading','bold','italic','strike'],['hr','quote'],['ul','ol','task'],['table','image','link'],['code','codeblock']],hooks:{addImageBlobHook:async(blob,callback)=>{try{callback(await imageData(blob),blob.name||'图片');}catch(e){notice(e.message);}return false;}},events:{change:()=>changed(true)}});
  const tools=document.createElement('div');tools.className='editor-extra';
  for(const [label,command]of [['撤销','undo'],['重做','redo']]){const b=document.createElement('button');b.textContent=label;b.onclick=()=>editor.exec(command);tools.append(b);}
  $('editor').append(tools);
  for(const surface of $('editor').querySelectorAll('[contenteditable="true"]')){surface.setAttribute('role','textbox');surface.setAttribute('aria-label','文章正文');surface.setAttribute('aria-multiline','true');}
}
function parseAttrs(){const attrs=jsyaml.load($('attrs').value,{schema:jsyaml.JSON_SCHEMA})||{};if(typeof attrs!=='object'||Array.isArray(attrs))throw new Error('文章属性必须是 YAML 对象');return attrs;}
async function openPost(post){
  generation++; clearTimeout(pollTimer); notice('');
  makeEditor(); current={...post,id:post.id||crypto.randomUUID(),body:post.body||'',attrs:post.attrs||{},owner:user.login.toLowerCase()};
  sessionStorage.setItem('blog-active-draft',current.id);
  suppress=true; bodyChanged=false;hasEdits=!!post.updated;
  $('title').value=current.title||''; $('date').value=current.path?(current.publishedAt||publicationTime(current.attrs.date||current.date)):'发布时自动生成';
  const attrs={...current.attrs};delete attrs.title;delete attrs.date;
  $('attrs').value=current.attrsText ?? jsyaml.dump(attrs,{schema:jsyaml.JSON_SCHEMA,lineWidth:-1});
  editor.setMarkdown(current.body,false); suppress=false;
  $('document-label').textContent=current.path?'编辑已发布文章':'本地草稿';
  $('publish').textContent=current.path?'提交更新':'发布文章'; $('saved').textContent=post.updated?'已恢复本地草稿':'尚未修改'; $('deployment').textContent=''; show('writing');words();resizeTitle();window.scrollTo(0,0);
}
async function refresh(){
  drafts=(await store('readonly',s=>s.getAll())).filter(d=>d.owner===user.login.toLowerCase());
  $('draft-count').textContent=drafts.length;
  const result=await request('/posts');
  list=result.posts.map(p=>({...p,title:p.path.replace(/^_posts\/\d{4}-\d{1,2}-\d{1,2}-/,'').replace(/\.md$/,''),publishedTimestamp:0,loading:true}));render();
  let next=0;
  await Promise.all(Array.from({length:Math.min(3,list.length)},async()=>{while(next<list.length){const p=list[next++];try{Object.assign(p,await request('/post?path='+encodeURIComponent(p.path)),{loading:false});}catch(e){p.error=e.message;}render();}}));
}
function render(){
  $('post-count').textContent=list.length;
  $('published').setAttribute('aria-pressed',String(tab==='published'));$('drafts').setAttribute('aria-pressed',String(tab==='drafts'));
  const q=$('search').value.toLocaleLowerCase();const items=(tab==='drafts'?drafts:list).filter(p=>(p.title+'\n'+p.body+'\n'+(p.path||'')).toLocaleLowerCase().includes(q)).sort(tab==='drafts'?(a,b)=>b.updated-a.updated:comparePublication);
  $('list').replaceChildren();$('library-note').textContent=tab==='drafts'?'草稿和图片仅在此浏览器保存。清除网站数据会移除它们，请定期导出。':'发布后，GitHub Pages 需要一点时间更新网站。';
  if(!items.length){const p=document.createElement('p');p.className='muted';p.textContent=q?'没有找到匹配的文章。':'还没有文章，开始写第一篇吧。';$('list').append(p);}
  for(const p of items){const row=document.createElement('article');row.className='article-row';const info=document.createElement('div');const button=document.createElement('button');button.className='open';button.textContent=p.title||'无标题';button.onclick=()=>guard(async()=>{
    if(tab==='drafts')return openPost(p);
    const saved=drafts.find(d=>d.path===p.path);if(saved){await openPost(saved);notice('已恢复此文章的本地编辑草稿。发布时会检查远端原文是否变化。');}else await openPost(await request('/post?path='+encodeURIComponent(p.path)));
  });const meta=document.createElement('p');meta.textContent=(tab==='drafts'?new Date(p.updated).toLocaleString('zh-CN'):(p.publishedAt||'正在读取发布时间…'))+(p.error?' · 加载失败，可点击重试':'');info.append(button,meta);const actions=document.createElement('div');actions.className='row-actions';const del=document.createElement('button');del.className='delete';del.textContent=tab==='drafts'?'移除草稿':'删除文章';del.onclick=()=>guard(()=>remove(p,tab));actions.append(del);row.append(info,actions);$('list').append(row);}
}
function confirmDelete(title,message){$('confirm-title').textContent=title;$('confirm-message').textContent=message;return new Promise(resolve=>{const d=$('confirm');d.returnValue='cancel';d.onclose=()=>resolve(d.returnValue==='confirm');d.showModal();});}
async function remove(post,kind){
  if(!await confirmDelete(kind==='drafts'?'移除本地草稿？':'删除已发布文章？',`「${post.title||'无标题'}」${kind==='drafts'?'将从此浏览器移除。':'将从 GitHub 仓库删除并触发网站部署。Git 历史中仍保留旧版本。'}`))return;
  if(kind==='drafts')await store('readwrite',s=>s.delete(post.id));
  else{const result=await request('/post',{method:'DELETE',body:JSON.stringify({path:post.path,sha:post.sha,confirm:post.path})});notice('删除已提交，正在检查 GitHub Pages 部署。');generation++;pollDeployment(result.commit,generation);}
  await refresh();render();
}
async function guard(action){if(busy)return;busy=true;for(const id of ['publish','save','back','new','logout'])$(id).disabled=true;$('write-fields').inert=true;try{await action();}catch(e){notice(e.message);}finally{busy=false;for(const id of ['publish','save','back','new','logout'])$(id).disabled=false;$('write-fields').inert=false;}}
async function publish(){
  await saveDraft();const draft=values(),attrs=parseAttrs();
  if(current.attrs.date)attrs.date=current.attrs.date;
  $('saved').textContent='正在提交 GitHub…';notice('');
  try{
    const result=await request('/post',{method:'POST',body:JSON.stringify({...draft,attrs})});
    current.path=result.path; $('deployment').textContent='提交成功 · '+result.commit.slice(0,7)+'，等待 GitHub Pages 部署…';
    const published=await request('/post?path='+encodeURIComponent(result.path));
    await store('readwrite',s=>s.delete(draft.id));
    // Reload the canonical image URLs and Front Matter returned by GitHub.
    await openPost({...published,id:draft.id});$('saved').textContent='已提交到 GitHub';
    pollDeployment(result.commit,generation);
  }catch(e){$('saved').textContent='发布未确认 · 本地草稿已保留';throw e;}
}
async function pollDeployment(sha,version,attempt=0){
  if(version!==generation)return;
  const element=$('deployment');
  try{const data=await request('/deployment?sha='+sha);if(version!==generation)return;const link=document.createElement('a');link.href=data.url;link.target='_blank';link.rel='noopener';link.textContent='查看 GitHub 部署';element.replaceChildren(document.createTextNode(data.status==='completed'?(data.conclusion==='success'?'部署成功，公开网站已更新。 ':'部署未成功（'+data.conclusion+'），文章已提交，请检查构建日志。 '):'文章已提交，GitHub Pages 正在部署… '),link);if(data.status==='completed')return;}catch(e){element.textContent='文章已提交，暂时无法读取部署状态：'+e.message;}
  if(attempt<60)pollTimer=setTimeout(()=>pollDeployment(sha,version,attempt+1),5000);else element.append(' 部署时间较长，请到 GitHub Actions 查看。');
}
function resizeTitle(){$('title').style.height='auto';$('title').style.height=$('title').scrollHeight+'px';}
window.addEventListener('resize',()=>{if(current)resizeTitle();});
$('title').oninput=()=>{resizeTitle();changed();};$('attrs').oninput=()=>changed();
$('new').onclick=()=>guard(()=>openPost({body:'',attrs:{layout:'post'}}));
$('save').onclick=()=>guard(()=>saveDraft(true));$('publish').onclick=()=>guard(publish);
$('back').onclick=()=>guard(async()=>{await saveDraft();current=null;sessionStorage.removeItem('blog-active-draft');generation++;clearTimeout(pollTimer);setFocusMode(false);show('library');await refresh();});
$('published').onclick=()=>{tab='published';render();};$('drafts').onclick=()=>{tab='drafts';render();};$('search').oninput=render;
function setFocusMode(enabled){
  document.body.classList.toggle('focus',enabled);
  $('fullscreen').setAttribute('aria-pressed',String(enabled));
  $('fullscreen').textContent=enabled?'退出全屏':'全屏写作';
}
$('fullscreen').onclick=()=>setFocusMode(!document.body.classList.contains('focus'));
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'&&current){e.preventDefault();saveDraft(true).catch(()=>{});}if(e.key==='Escape')setFocusMode(false);});
$('export').onclick=()=>{try{const p=values(),attrs={...parseAttrs(),title:p.title};delete attrs.date;if(p.path&&Object.hasOwn(current.attrs,'date'))attrs.date=current.attrs.date;const raw='---\n'+jsyaml.dump(attrs,{schema:jsyaml.JSON_SCHEMA,lineWidth:-1})+'---\n\n'+p.body;const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([raw],{type:'text/markdown;charset=utf-8'}));link.download=(p.title||'草稿').replace(/[\\/:*?"<>|]/g,'-')+'.md';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);}catch(e){notice('属性无法解析，请修正后导出：'+e.message);}};
$('logout').onclick=()=>guard(async()=>{if(current)await saveDraft();await request('/session',{method:'DELETE'});setSession(null);hideAdmin();notice('已退出。草稿仍保存在此浏览器，管理员再次登录后可恢复。');});
$('signin').onclick=async()=>{try{const verifier=crypto.randomUUID()+crypto.randomUUID();sessionStorage.setItem('blog-login-verifier',verifier);const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));const challenge=btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');location.assign(api+'/auth/start?challenge='+challenge);}catch(e){notice(e.message);}};
window.addEventListener('beforeunload',e=>{if(current&&$('saved').textContent.includes('正在保存')){e.preventDefault();e.returnValue='';}});
async function boot(){
  if(!api){show('login');$('signin').disabled=true;$('configuration').textContent='认证服务尚未配置。请按 _docs/ADMIN-SETUP.md 完成 Worker 和 GitHub 授权配置。';return;}
  try{
    const params=new URLSearchParams(location.hash.slice(1));history.replaceState(null,'',location.pathname+location.search);
    if(params.has('error'))notice('GitHub 授权已取消，可以重新登录。');
    if(params.has('code')){const result=await request('/auth/exchange',{method:'POST',body:JSON.stringify({code:params.get('code'),verifier:sessionStorage.getItem('blog-login-verifier')})});setSession(result.token);sessionStorage.removeItem('blog-login-verifier');}
    if(!sessionToken()){show('login');return;}
    user=await request('/session');$('identity').textContent=user.login;$('logout').hidden=false;
    await dbPromise;
    drafts=(await store('readonly',s=>s.getAll())).filter(d=>d.owner===user.login.toLowerCase());
    const query=new URLSearchParams(location.search);const path=query.get('edit');
    const deletion=query.get('delete');
    const active=drafts.find(d=>d.id===sessionStorage.getItem('blog-active-draft'));
    if(deletion){
      query.delete('delete');
      const remaining=query.toString();
      history.replaceState(null,'',location.pathname+(remaining?'?'+remaining:''));
      show('library');
      await refresh();
      await guard(async()=>{
        const post=list.find(item=>item.path===deletion && !item.loading);
        if(!post)throw new Error('无法读取待删除的文章，请刷新管理页后重试。');
        await remove(post,'published');
      });
    }
    else if(path){const saved=drafts.find(d=>d.path===path);await openPost(saved||await request('/post?path='+encodeURIComponent(path)));}
    else if(query.has('new'))await openPost({body:'',attrs:{layout:'post'}});
    else if(active)await openPost(active);
    else {show('library');await refresh();}
  }catch(e){notice(e.message);show(user?'library':'login');}
}
boot();
