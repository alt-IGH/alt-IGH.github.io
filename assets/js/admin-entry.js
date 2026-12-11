import {adminRequest, api, sessionKey, sessionToken} from './admin-session.mjs';

const script = document.getElementById('blog-admin-entry');
const adminUrl = script.dataset.adminUrl;
const nav = document.querySelector('.blog-admin-entry');
const host = document.getElementById('quick-note');
const list = document.getElementById('home-posts');
const desktop = matchMedia('(min-width: 800px) and (pointer: fine)');
let liveToken, version = 0, composer;

function closeComposer() {
  composer?.dispose();
  composer = null;
  if (host) host.hidden = true;
}

function clearAdmin() {
  document.querySelectorAll('.blog-admin-action').forEach(action => action.remove());
  closeComposer();
}

function actionLink(label, href) {
  const link = document.createElement('a');
  link.className = 'blog-admin-action';
  link.href = href;
  link.textContent = label;
  return link;
}

function attachEditLinks(root) {
  for (const row of root.querySelectorAll('li[data-post-path]')) {
    if (row.querySelector('.blog-admin-action') || !row.querySelector('.post-actions')) continue;
    const title = row.querySelector('h3').textContent;
    const path = encodeURIComponent(row.dataset.postPath);
    const edit = actionLink('编辑', adminUrl + '?edit=' + path);
    const remove = actionLink('删除', adminUrl + '?delete=' + path);
    edit.setAttribute('aria-label', '编辑 ' + title);
    remove.setAttribute('aria-label', '删除 ' + title);
    row.querySelector('.post-actions').append(edit, remove);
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
      const identity = document.createElement('span');
      identity.className = 'blog-admin-action admin-identity';
      identity.textContent = user.login;
      identity.setAttribute('aria-label', '管理员 ' + user.login);
      const path = script.dataset.postPath;
      const editing = path?.startsWith('_posts/');
      const action = editing
        ? actionLink('编辑本文', adminUrl + '?edit=' + encodeURIComponent(path))
        : actionLink('新建文章', adminUrl + '?new=1');
      nav.prepend(identity, action);
    }
    if (list) attachEditLinks(list);
    if (host && desktop.matches && !composer) {
      const {openQuickNote} = await import('./quick-note.js');
      if (turn !== version || token !== sessionToken() || !desktop.matches) return;
      composer = openQuickNote(host, user.login, attachEditLinks);
    }
  } catch (error) {
    if (turn !== version) return;
    if (error.status === 401) clearAdmin();
    else if (host && desktop.matches && nav.querySelector('.admin-identity') && !composer) {
      host.textContent = '随手记暂时无法加载，请刷新后重试。';
      host.hidden = false;
    }
  }
}

desktop.addEventListener('change', () => {
  if (!desktop.matches) closeComposer();
  detectAdmin();
});
window.addEventListener('storage', event => {
  if (event.key === sessionKey || event.key === null) detectAdmin();
});
window.addEventListener('blog-admin-session-change', detectAdmin);
window.addEventListener('online', detectAdmin);
window.addEventListener('pageshow', detectAdmin);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) detectAdmin();
});
detectAdmin();
