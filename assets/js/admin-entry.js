import {adminRequest, api, sessionKey, sessionToken} from './admin-session.mjs';

const script = document.getElementById('blog-admin-entry');
const nav = document.createElement('nav');
nav.className = 'blog-admin-entry';
nav.setAttribute('aria-label','文章管理');
const link = document.createElement('a');
link.href = script.dataset.adminUrl;
link.textContent = '管理';
nav.append(link);
document.body.append(nav);

const host = document.getElementById('quick-note');
const desktop = matchMedia('(min-width: 800px) and (pointer: fine)');
let liveToken, version = 0, composer;

function clearAdmin() {
  document.querySelectorAll('.blog-admin-action').forEach(action=>action.remove());
  composer?.dispose();
  composer = null;
}

export function attachEditLinks(root, adminUrl) {
  for (const row of root.querySelectorAll('li[data-post-path]')) {
    if (row.querySelector('.blog-admin-action')) continue;
    const edit = document.createElement('a');
    edit.className = 'blog-admin-action blog-edit-post';
    edit.textContent = '编辑';
    edit.setAttribute('aria-label','编辑 '+row.firstElementChild.textContent);
    edit.href = adminUrl+'?edit='+encodeURIComponent(row.dataset.postPath);
    row.append(edit);
  }
}

async function detectAdmin() {
  const turn = ++version;
  const token = sessionToken();
  if (token !== liveToken) {
    clearAdmin();
    liveToken = token;
  }
  if (!token || !api) return;
  try {
    const user = await adminRequest('/session');
    if (turn !== version || token !== sessionToken()) return;
    if (!nav.querySelector('.blog-admin-action')) {
      const action = document.createElement('a');
      const path = script.dataset.postPath;
      const editing = path?.startsWith('_posts/');
      action.className = 'blog-admin-action';
      action.href = script.dataset.adminUrl+(editing ? '?edit='+encodeURIComponent(path) : '?new=1');
      action.textContent = editing ? '编辑本文' : '新建文章';
      nav.prepend(action);
    }
    if (host && desktop.matches && !composer) {
      const {openQuickNote} = await import('./quick-note.js');
      if (turn !== version || token !== sessionToken()) return;
      attachEditLinks(document.getElementById('home-posts'),script.dataset.adminUrl);
      composer = openQuickNote(host,user.login,script.dataset.adminUrl,attachEditLinks);
    }
  } catch (error) {
    if (error.status === 401 && turn === version) clearAdmin();
  }
}

desktop.addEventListener('change',()=>{
  if (!desktop.matches) clearAdmin();
  detectAdmin();
});
window.addEventListener('storage',event=>{if (event.key === sessionKey || event.key === null) detectAdmin();});
window.addEventListener('blog-admin-session-change',detectAdmin);
window.addEventListener('online',detectAdmin);
window.addEventListener('pageshow',detectAdmin);
document.addEventListener('visibilitychange',()=>{if (!document.hidden) detectAdmin();});
detectAdmin();
