import {adminRequest, sessionKey, sessionToken} from './admin-session.mjs';
import {openLinkManager} from './link-manager.js';

const space = document.querySelector('.space-links');
const list = document.getElementById('space-list');
const manage = space.querySelector('[data-manage-links]');
const add = space.querySelector('[data-add-link]');
const paths = {
  book: 'M12 6Q7 2 2 5v14q5-3 10 0 5-3 10 0V5q-5-3-10 1Zm0 0v13',
  quote: 'M10 5C5 6 3 10 3 15v4h7v-7H6q0-3 4-4ZM21 5c-5 1-7 5-7 10v4h7v-7h-4q0-3 4-4Z',
  calendar: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18m-13 5 3 3 5-5',
  link: 'm9 15 6-6m-4-2 2-2a4.25 4.25 0 0 1 6 6l-2 2m-4 4-2 2a4.25 4.25 0 0 1-6-6l2-2',
  outbound: 'M5 19 19 5M6 5h13v13',
  lock: 'M5 10h14v11H5Zm3 0V7a4 4 0 0 1 8 0v3'
};
let generation = 0;

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('class', 'icon ' + name);
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  const path = document.createElementNS(svg.namespaceURI,'path');
  path.setAttribute('d',paths[name]);
  svg.append(path);
  return svg;
}

function edit(options = {}) {
  openLinkManager({...options, onSave:config => {
    generation++;
    render(config.links, true);
  }});
}
manage.onclick = () => edit();
add.onclick = () => edit({add:true});

function render(links, admin) {
  manage.hidden = add.hidden = !admin;
  list.replaceChildren();
  for (const link of links) {
    if (link.visible === false || (!admin && link.private)) continue;
    const row = document.createElement('li');
    const ready = /^https?:\/\//i.test(link.url);
    const item = document.createElement(ready ? 'a' : admin ? 'button' : 'span');
    item.className = 'space-item';
    const title = document.createElement('span');
    title.textContent = link.name;
    if (link.private) {
      title.append(icon('lock'));
      item.setAttribute('aria-label',link.name + '，仅自己可见');
    }
    if (link.description) {
      const description = document.createElement('small');
      description.textContent = link.description;
      title.append(description);
      item.title = link.description;
    }
    item.append(icon(link.icon),title);
    if (ready) {
      item.href = link.url;
      item.target = '_blank';
      item.rel = 'noopener noreferrer';
      item.append(icon('outbound'));
    } else {
      const pending = document.createElement('small');
      pending.className = 'pending';
      pending.textContent = admin ? '设置网址' : '待开放';
      item.append(pending);
      if (admin) item.onclick = () => edit({icon:link.icon});
    }
    row.append(item);
    list.append(row);
  }
  space.hidden = !admin && !list.childElementCount;
}

async function refresh() {
  const turn = ++generation;
  const token = sessionToken();
  if (!token) list.replaceChildren();
  try {
    const data = await adminRequest(token ? '/admin/home-links' : '/home-links');
    if (turn === generation && token === sessionToken()) render(data.links, Boolean(token));
  } catch {
    if (turn !== generation) return;
    render([], false);
    const retry = document.createElement('button');
    retry.textContent = '链接加载失败，点击重试';
    retry.onclick = refresh;
    list.append(retry);
    space.hidden = false;
  }
}

window.addEventListener('storage', event => {
  if (!event.key || event.key === sessionKey || event.key === 'blog-links-updated') refresh();
});
window.addEventListener('blog-admin-session-change', refresh);
window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
refresh();
