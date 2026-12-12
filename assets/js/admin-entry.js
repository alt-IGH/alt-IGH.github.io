import {adminRequest, api, sessionKey, sessionToken} from './admin-session.mjs';

const script = document.getElementById('blog-admin-entry');
const adminUrl = script.dataset.adminUrl;
const nav = document.querySelector('.blog-admin-entry');
const host = document.getElementById('quick-note');
const list = document.getElementById('home-posts');
const noteToggle = document.querySelector('.note-toggle');
let liveToken, version = 0, composer;

function setNoteOpen(open) {
  noteToggle.setAttribute('aria-expanded', String(open));
  noteToggle.querySelector('span').textContent = open ? '收起' : '随手记';
  host.hidden = !open;
}

noteToggle?.addEventListener('click', async () => {
  const open = host.hidden;
  setNoteOpen(open);
  if (!open) return;
  if (composer) {
    window.dispatchEvent(new Event('resize'));
    composer.focus();
    return;
  }
  host.textContent = '正在打开随手记…';
  const token = liveToken;
  try {
    const {openQuickNote} = await import('./quick-note.js?v=space');
    if (host.hidden || composer || token !== sessionToken()) return;
    composer = openQuickNote(host, nav.querySelector('.admin-identity').textContent, attachEditLinks);
  } catch {
    host.textContent = '随手记暂时无法加载，请刷新后重试。';
  }
});

function clearAdmin() {
  document.querySelectorAll('.blog-admin-action').forEach(action => action.remove());
  if (noteToggle) {
    noteToggle.hidden = true;
    setNoteOpen(false);
    composer?.dispose();
    composer = null;
  }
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
    const actions = row.querySelector('.post-actions');
    if (!host) {
      actions.append(edit, remove);
      continue;
    }
    const menu = document.createElement('details');
    menu.className = 'blog-admin-action';
    menu.name = 'article-actions';
    const trigger = document.createElement('summary');
    trigger.setAttribute('aria-label', '管理 ' + title);
    trigger.textContent = '···';
    const links = document.createElement('div');
    links.append(edit, remove);
    menu.append(trigger, links);
    actions.append(menu);
  }
}

if (host) {
  document.addEventListener('click', event => {
    if (!event.target.closest('.post-actions')) list.querySelector('details[open]')?.removeAttribute('open');
  });
  list.addEventListener('keydown', event => {
    const menu = event.target.closest('details[open]');
    if (menu && event.key === 'Escape') {
      menu.open = false;
      menu.querySelector('summary').focus();
    }
  });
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
    if (noteToggle) noteToggle.hidden = false;
  } catch (error) {
    if (turn !== version) return;
    if (error.status === 401) clearAdmin();
  }
}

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
