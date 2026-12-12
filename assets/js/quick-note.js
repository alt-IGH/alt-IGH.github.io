import {adminRequest} from './admin-session.mjs';
import {editorLineBreaks} from './editor-line-breaks.js';
import {imageData, wordCount} from './writing-tools.mjs';

let editorAssets;
function loadEditor() {
  if (!editorAssets) {
    for (const path of ['../vendor/toastui-editor.min.css','../css/quick-note.css?v=journal']) {
      const style = document.createElement('link');
      style.rel = 'stylesheet';
      style.href = new URL(path,import.meta.url);
      const sharedStyles = document.querySelector('link[href*="/article-content.css"]');
      if (sharedStyles && path.includes('/vendor/')) sharedStyles.before(style);
      else document.head.append(style);
    }
    const script = path=>new Promise((resolve,reject)=>{
      const element = document.createElement('script');
      element.src = new URL(path,import.meta.url);
      element.onload = resolve;
      element.onerror = ()=>reject(new Error('随手记编辑器加载失败，请刷新重试'));
      document.head.append(element);
    });
    editorAssets = Promise.all([
      script('../vendor/toastui-editor-all.min.js').then(()=>script('../vendor/toastui-editor-zh-cn.min.js')),
      script('../vendor/purify.min.js')
    ]);
  }
  return editorAssets;
}

function openCache() {
  return new Promise((resolve,reject)=>{
    const request = indexedDB.open('blog-quick-notes',1);
    request.onupgradeneeded = ()=>request.result.createObjectStore('notes',{keyPath:'key'});
    request.onsuccess = ()=>resolve(request.result);
    request.onerror = ()=>reject(request.error);
  });
}

function cacheOperation(db, mode, action) {
  if (!db) return Promise.reject(new Error('浏览器存储不可用'));
  return new Promise((resolve,reject)=>{
    const transaction = db.transaction('notes',mode);
    const request = action(transaction.objectStore('notes'));
    transaction.oncomplete = ()=>resolve(request.result);
    transaction.onabort = ()=>reject(transaction.error);
  });
}

const noteURL = id=>'/note?id='+encodeURIComponent(id);
const write = (path, data)=>adminRequest(path,{method:'POST',body:JSON.stringify(data)});
const label = note=>note.title.trim() || '无标题';

export function openQuickNote(host, login, attachEditLinks) {
  const owner = login.toLowerCase();
  const activeKey = 'blog-quick-active:'+owner;
  const pendingKey = 'blog-quick-published:'+owner;
  const notes = new Map(), local = new Map();
  let current, editor, db, disposed = false, busy = false, suppress = false, saving, saveTimer, deploymentTimer, images = 0, localError = false;
  host.innerHTML = `
    <section class="quick-note-panel" aria-labelledby="quick-note-heading">
      <header class="quick-note-heading">
        <h2 id="quick-note-heading">随手记</h2>
        <button type="button" data-new>新建随手记</button>
      </header>
      <div>
        <label for="quick-note-title" class="sr-only">标题（选填）</label>
        <input id="quick-note-title" type="text" placeholder="标题（选填）" maxlength="200">
        <div data-editor></div>
        <div class="quick-note-meta"><span data-words>0 字 / 词</span><span data-status role="status">正在加载…</span></div>
        <div class="quick-note-controls">
          <details><summary>草稿与私密文章 <span data-count></span></summary><ul data-library></ul></details>
          <div class="quick-note-actions">
            <button type="button" data-save>保存草稿</button>
            <button type="button" data-private>私密保存</button>
            <button type="button" data-publish>公开发布</button>
          </div>
        </div>
        <p data-notice role="status"></p>
      </div>
    </section>
    <dialog data-confirm aria-labelledby="quick-delete-title" aria-describedby="quick-delete-message">
      <form method="dialog">
        <h2 id="quick-delete-title">删除随手记？</h2>
        <p id="quick-delete-message"></p>
        <div class="dialog-actions">
          <button value="cancel" autofocus>取消</button>
          <button value="confirm" class="danger">确认删除</button>
        </div>
      </form>
    </dialog>`;
  host.hidden = false;
  const get = name=>host.querySelector('[data-'+name+']');
  const title = host.querySelector('input');
  const status = get('status'), notice = get('notice'), summary = host.querySelector('details');
  const newNote = ()=>({id:crypto.randomUUID(),title:'',body:'',kind:'draft',revision:null});
  const cacheKey = id=>owner+':'+id;
  const saveLocal = note=>cacheOperation(db,'readwrite',store=>store.put({...note,key:cacheKey(note.id),owner}));
  const removeLocal = id=>cacheOperation(db,'readwrite',store=>store.delete(cacheKey(id))).catch(()=>{});

  function renderLibrary() {
    const merged = new Map(notes);
    for (const note of local.values()) if (note.dirty) merged.set(note.id,note);
    const items = [...merged.values()].sort((a,b)=>b.updated-a.updated);
    get('count').textContent = '('+items.length+')';
    const rows = items.map(note=>{
      const row = document.createElement('li');
      const open = document.createElement('button');
      open.type = 'button';
      open.textContent = label(note);
      open.onclick = ()=>run(async()=>{
        const cached = local.get(note.id);
        const stored = cached?.dirty ? cached : await adminRequest(noteURL(note.id));
        notes.set(note.id,{...note,revision:stored.revision});
        activate(stored);
      });
      const kind = document.createElement('span');
      kind.textContent = note.kind === 'private' ? '私密' : '草稿';
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = '删除';
      remove.setAttribute('aria-label','删除 '+label(note));
      remove.onclick = ()=>{
        const dialog = get('confirm');
        dialog.querySelector('p').textContent = '将删除「'+label(note)+'」。';
        dialog.returnValue = 'cancel';
        dialog.onclose = ()=>{
          if (dialog.returnValue === 'confirm') run(()=>deleteNote(note));
        };
        dialog.showModal();
      };
      row.append(open,kind,remove);
      return row;
    });
    get('library').replaceChildren(...rows);
    if (!rows.length) get('library').textContent = '暂无草稿或私密文章';
  }

  function activate(note) {
    if (disposed) return;
    current = note;
    title.value = note.title;
    suppress = true;
    editor.setMarkdown(note.body,false);
    suppress = false;
    get('words').textContent = wordCount(note.body)+' 字 / 词';
    status.textContent = note.dirty ? '等待同步' : note.kind==='private' ? '已私密保存' : note.revision ? '已同步草稿' : '尚未编辑';
    if (note.revision || note.dirty) localStorage.setItem(activeKey,note.id);
    else localStorage.removeItem(activeKey);
  }

  function changed() {
    if (suppress || disposed || !current) return;
    const body = editor.getMarkdown();
    if (current.body === body && current.title === title.value) return;
    if (!current.revision && !current.dirty && !title.value.trim() && !body.trim()) return;
    current.title = title.value;
    current.body = body;
    current.dirty = true;
    current.updated = Date.now();
    current.change = crypto.randomUUID();
    localStorage.setItem(activeKey,current.id);
    local.set(current.id,current);
    get('words').textContent = wordCount(body)+' 字 / 词';
    status.textContent = '正在自动保存…';
    saveLocal(current).catch(()=>{
      localError = true;
      if (!disposed && current.dirty) status.textContent = '本机保存失败，等待云端同步';
    });
    renderLibrary();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush,950);
  }

  async function sync(note) {
    if (!note.dirty || disposed) return;
    const snapshot = {...note};
    let result;
    try {
      const {title,body,kind,revision} = snapshot;
      result = await write(noteURL(note.id),{title,body,kind,revision});
    } catch (error) {
      if (error.status !== 409 || disposed) throw error;
      const copy = {...note,id:crypto.randomUUID(),revision:null};
      local.set(copy.id,copy);
      await saveLocal(copy).catch(()=>{localError=true;});
      local.delete(note.id);
      await removeLocal(note.id);
      if (current === note) {
        current = copy;
        localStorage.setItem(activeKey,copy.id);
      }
      notice.textContent = '另一台设备修改了原随手记，本机内容已另存一条。';
      await sync(copy);
      await refreshLibrary();
      return;
    }
    note.revision = result.revision;
    if (note.change === snapshot.change) {
      note.dirty = false;
      note.updated = result.updated;
      note.kind = result.kind;
    }
    notes.set(note.id,result);
    await saveLocal(note).catch(()=>{localError=true;});
    if (!disposed && current === note && !note.dirty) status.textContent = note.kind==='private' ? '已私密保存' : '草稿已同步';
  }

  function flush() {
    if (disposed || busy) return;
    if (saving) {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(flush,950);
      return;
    }
    saving = (async()=>{
      for (const note of [...local.values()]) {
        if (disposed || !note.dirty) continue;
        try {await sync(note);}
        catch (error) {
          if (!disposed && note === current) status.textContent = (localError ? '同步失败 · ' : '已保存到本机，等待同步 · ')+error.message;
        }
      }
    })().finally(()=>{
      saving = null;
      if (!disposed) renderLibrary();
    });
  }

  async function refreshLibrary() {
    const result = await adminRequest('/notes');
    if (disposed) return;
    notes.clear();
    for (const note of result.notes) notes.set(note.id,note);
    renderLibrary();
  }

  async function deleteNote(note) {
    if (note.revision) {
      await adminRequest(noteURL(note.id)+'&revision='+encodeURIComponent(note.revision),{method:'DELETE'});
    }
    notes.delete(note.id);
    local.delete(note.id);
    await removeLocal(note.id);
    if (current?.id===note.id) activate(newNote());
    renderLibrary();
  }

  async function saveAs(kind) {
    if (kind==='private' && !current.body.trim()) throw new Error('请填写正文');
    if (!current.title.trim() && !current.body.trim()) throw new Error('请输入内容');
    current.kind = kind;
    current.dirty = true;
    current.updated = Date.now();
    localStorage.setItem(activeKey,current.id);
    local.set(current.id,current);
    const cached = await saveLocal(current).then(()=>true,()=>false);
    status.textContent = '正在保存…';
    try {await sync(current);}
    catch (error) {
      status.textContent = cached ? '已保存到本机，等待同步' : '保存失败';
      throw error;
    }
    renderLibrary();
  }

  function updateList(published) {
    const list = document.getElementById('home-posts');
    if ([...list.children].some(row=>row.dataset.postPath===published.path)) return true;
    const row = document.createElement('li');
    row.className = 'post-row';
    row.dataset.postPath = published.path;
    row.innerHTML = '<div class="post-row-content"><h3></h3><div class="post-row-date"><time></time></div><div class="post-actions"></div></div>';
    row.querySelector('h3').textContent = published.title || '无标题';
    const time = row.querySelector('time');
    time.dateTime = published.publishedAt.replace(' ','T')+':00+08:00';
    time.textContent = published.publishedAt;
    const next = [...list.children].find(item=> Date.parse(item.querySelector('time')?.dateTime) <= Date.parse(time.dateTime));
    list.insertBefore(row,next || null);
    document.getElementById('home-post-count').textContent = '共 '+list.children.length+' 篇文章';
    attachEditLinks(list);
    return false;
  }

  function pendingPosts() {
    try {return JSON.parse(sessionStorage.getItem(pendingKey)) || [];}
    catch {return [];}
  }

  async function refreshPublic(attempt=0) {
    clearTimeout(deploymentTimer);
    if (disposed || !pendingPosts().length) return;
    try {
      const url = new URL(location.href);
      url.searchParams.set('_posts',Date.now());
      const response = await fetch(url,{cache:'no-store'});
      if (!response.ok) throw new Error();
      const fresh = new DOMParser().parseFromString(await response.text(),'text/html');
      if (disposed) return;
      const list = fresh.getElementById('home-posts');
      const count = fresh.getElementById('home-post-count');
      if (!list || !count) throw new Error();
      const pending = pendingPosts().filter(post=>![...list.children].some(row=>row.dataset.postPath===post.path));
      document.getElementById('home-posts').replaceChildren(...list.children);
      document.getElementById('home-post-count').textContent = count.textContent;
      attachEditLinks(document.getElementById('home-posts'));
      for (const post of pending) updateList(post);
      sessionStorage.setItem(pendingKey,JSON.stringify(pending));
      if (!pending.length) {
        if (notice.textContent.startsWith('已发布')) notice.textContent = '已发布，文章列表已更新。';
        return;
      }
    } catch {}
    if (!disposed && attempt<40) deploymentTimer = setTimeout(()=>refreshPublic(attempt+1),7000);
  }

  async function publish() {
    if (!current.body.trim()) throw new Error('请填写正文');
    const note = current;
    status.textContent = '正在发布…';
    let published;
    try {published = await write('/post',{noteId:note.id,title:note.title,body:note.body});}
    catch (error) {
      status.textContent = '发布未确认，正文仍保留';
      throw error;
    }
    if (disposed) return;
    activate(newNote());
    notice.textContent = '已发布，正在等待公开页面更新。';
    sessionStorage.setItem(pendingKey,JSON.stringify([...pendingPosts(),published]));
    updateList(published);
    refreshPublic();
    const remote = notes.get(note.id);
    try {await deleteNote({...note,revision:note.revision ?? remote?.revision});}
    catch {notice.textContent += ' 原草稿仍保留，请在列表中检查。';}
    await refreshLibrary().catch(()=>{});
  }

  async function run(action) {
    if (busy || !current || disposed) return;
    if (images) {notice.textContent='图片正在读取，请稍候。';return;}
    busy = true;
    clearTimeout(saveTimer);
    host.firstElementChild.inert = true;
    notice.textContent = '';
    try {
      await saving;
      if (!disposed) await action();
    } catch (error) {
      if (!disposed) notice.textContent = error.message;
    } finally {
      busy = false;
      if (!disposed) {
        host.firstElementChild.inert = false;
        if ([...local.values()].some(note=>note.dirty && note!==current)) {
          clearTimeout(saveTimer);
          saveTimer = setTimeout(flush,0);
        }
      }
    }
  }

  const resume = ()=>{flush();refreshLibrary().catch(()=>{});};
  const visibility = ()=>{if (document.hidden) flush(); else resume();};
  async function initialize() {
    try {
      await loadEditor();
      if (disposed) return;
      db = await openCache().catch(()=>null);
      if (disposed) {db?.close();return;}
      const cached = await cacheOperation(db,'readonly',store=>store.getAll()).catch(()=>[]);
      if (disposed) return;
      for (const note of cached) if (note.owner===owner) local.set(note.id,note);
      editor = new toastui.Editor({
        el:get('editor'),height:'auto',minHeight:'110px',initialEditType:'wysiwyg',
        previewStyle:'tab',plugins:[editorLineBreaks],language:'zh-CN',usageStatistics:false,
        autofocus:false,placeholder:'写下此刻的想法…',
        customHTMLSanitizer:html=>DOMPurify.sanitize(html,{USE_PROFILES:{html:true}}),
        toolbarItems:[['heading','bold','italic'],['ul','ol','quote'],['image','link','code','codeblock']],
        hooks:{addImageBlobHook:async(blob,callback)=>{
          const id = current?.id;
          images++;
          try {
            const data = await imageData(blob);
            if (!disposed && current?.id===id) callback(data,blob.name || '图片');
          } catch (error) {if (!disposed) notice.textContent = error.message;}
          finally {images--;}
        }},
        events:{change:changed}
      });
      for (const surface of get('editor').querySelectorAll('[contenteditable="true"]')) {
        surface.setAttribute('role','textbox');
        surface.setAttribute('aria-label','随手记正文');
        surface.setAttribute('aria-multiline','true');
      }
      const active = localStorage.getItem(activeKey);
      let restored = local.get(active);
      if (active && !restored?.dirty) {
        try {restored = await adminRequest(noteURL(active));}
        catch (error) {if (error.status===404 || error.status===400) restored=null;}
      }
      if (disposed) return;
      activate(restored || newNote());
      title.oninput = changed;
      get('new').onclick = ()=>run(()=>{activate(newNote());requestAnimationFrame(()=>{if (!disposed) editor.focus();});});
      get('save').onclick = ()=>run(()=>saveAs('draft'));
      get('private').onclick = ()=>run(()=>saveAs('private'));
      get('publish').onclick = ()=>run(publish);
      summary.addEventListener('toggle',()=>{
        if (summary.open) refreshLibrary().catch(error=>{notice.textContent=error.message;});
      });
      window.addEventListener('online',resume);
      document.addEventListener('visibilitychange',visibility);
      for (const post of pendingPosts()) updateList(post);
      refreshPublic();
      renderLibrary();
      resume();
    } catch (error) {if (!disposed) status.textContent = error.message;}
  }

  host.firstElementChild.inert = true;
  initialize().finally(()=>{
    if (disposed) return;
    host.firstElementChild.inert=false;
    if (!host.hidden && document.activeElement.matches('.note-toggle')) editor?.focus();
  });
  return {
    focus() { editor?.focus(); },
    dispose() {
      disposed = true;
      clearTimeout(saveTimer);
      clearTimeout(deploymentTimer);
      window.removeEventListener('online',resume);
      document.removeEventListener('visibilitychange',visibility);
      editor?.destroy();
      db?.close();
      host.hidden = true;
      host.replaceChildren();
    }
  };
}
