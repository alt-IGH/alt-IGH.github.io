(() => {
  const script = document.currentScript;
  const nav = document.createElement('nav');
  nav.className = 'blog-admin-entry';
  nav.setAttribute('aria-label', '文章管理');
  const link = document.createElement('a');
  link.href = script.dataset.adminUrl;
  link.textContent = '管理'; nav.append(link);
  document.body.append(nav);
  const token = sessionStorage.getItem('blog-admin-session');
  const api = window.BLOG_ADMIN?.api;
  if (!token || !api) return;
  fetch(api + '/session', {headers: {Authorization: 'Bearer ' + token}})
    .then(r => { if (!r.ok) return; const action = document.createElement('a');
      const path = script.dataset.postPath;
      action.href = script.dataset.adminUrl + (path?.startsWith('_posts/') ? '?edit=' + encodeURIComponent(path) : '?new=1');
      action.textContent = path?.startsWith('_posts/') ? '编辑本文' : '新建文章';
      nav.prepend(action);
    }).catch(() => {});
})();
