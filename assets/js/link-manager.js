import {adminRequest, sessionKey, sessionToken} from './admin-session.mjs';

const endpoint = '/admin/home-links';

function createItem(link) {
  const item = document.createElement('li');
  item.dataset.icon = link.icon;
  item.innerHTML = `
    <div class="link-line">
      <button type="button" data-expand aria-expanded="false">
        <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>
        <strong></strong><small></small>
      </button>
      <button type="button" data-up title="上移">↑</button>
      <button type="button" data-down title="下移">↓</button>
    </div>
    <div class="link-fields" hidden>
      <label>名称<input name="name" required maxlength="40" placeholder="例如：我的书架"></label>
      <label>跳转网址<input name="url" type="url" maxlength="2048" placeholder="https://" spellcheck="false"></label>
      <label>简短说明（选填）<input name="description" maxlength="100"></label>
      <div class="link-options">
        <label><input name="visible" type="checkbox">首页显示</label>
        <label><input name="private" type="checkbox">仅自己可见</label>
        <button type="button" data-remove>删除</button>
      </div>
    </div>`;
  const fields = item.querySelector('.link-fields');
  const expand = item.querySelector('[data-expand]');
  const up = item.querySelector('[data-up]');
  const down = item.querySelector('[data-down]');
  const name = item.querySelector('[name=name]');
  const url = item.querySelector('[name=url]');
  const visible = item.querySelector('[name=visible]');
  const onlyMe = item.querySelector('[name=private]');
  name.value = link.name;
  url.value = link.url;
  url.required = !['quote','calendar'].includes(link.icon);
  if (!url.required) url.placeholder = 'https://（留空时标记为待开放）';
  item.querySelector('[name=description]').value = link.description;
  visible.checked = link.visible;
  onlyMe.checked = link.private;

  function update() {
    const label = name.value.trim() || '新链接';
    item.querySelector('strong').textContent = label;
    item.querySelector('small').textContent = !visible.checked ? '已隐藏' : onlyMe.checked ? '仅自己' : url.value ? '公开' : '待设置';
    up.setAttribute('aria-label','上移 ' + label);
    down.setAttribute('aria-label','下移 ' + label);
    name.setCustomValidity(name.value.trim() ? '' : '请填写名称');
    url.setCustomValidity(!url.value || /^https?:\/\/\S+$/i.test(url.value) ? '' : '请填写以 http:// 或 https:// 开头的网址');
  }
  expand.onclick = () => {
    fields.hidden = !fields.hidden;
    expand.setAttribute('aria-expanded', String(!fields.hidden));
  };
  item.addEventListener('input', update);
  item.addEventListener('invalid', () => { if (fields.hidden) expand.click(); }, true);
  update();
  return item;
}

function readItem(item) {
  return {
    icon: item.dataset.icon,
    name: item.querySelector('[name=name]').value.trim(),
    url: item.querySelector('[name=url]').value.trim(),
    description: item.querySelector('[name=description]').value.trim(),
    visible: item.querySelector('[name=visible]').checked,
    private: item.querySelector('[name=private]').checked
  };
}

export async function openLinkManager({add, icon, onSave}) {
  const token = sessionToken();
  if (!token || document.querySelector('.link-manager')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'link-manager';
  dialog.setAttribute('aria-labelledby','link-manager-title');
  dialog.innerHTML = `
    <form autocomplete="off">
      <header>
        <h2 id="link-manager-title">首页链接</h2>
        <p>展开链接编辑，用箭头调整顺序。保存后在所有设备生效。</p>
      </header>
      <div class="link-scroll">
        <ol></ol>
        <button type="button" class="link-add" disabled>＋ 添加链接</button>
      </div>
      <footer>
        <div role="status">正在读取…</div>
        <button type="button" data-cancel>取消</button>
        <button type="submit" class="primary" disabled>保存链接</button>
      </footer>
    </form>`;
  const form = dialog.querySelector('form');
  const list = form.querySelector('ol');
  const addButton = form.querySelector('.link-add');
  const cancel = form.querySelector('[data-cancel]');
  const save = form.querySelector('.primary');
  const status = form.querySelector('[role=status]');
  const close = () => dialog.close();
  const sessionChanged = event => {
    if ((!event.key || event.key === sessionKey) && token !== sessionToken()) close();
  };
  window.addEventListener('storage', sessionChanged);
  window.addEventListener('blog-admin-session-change', sessionChanged);
  dialog.onclose = () => {
    window.removeEventListener('storage', sessionChanged);
    window.removeEventListener('blog-admin-session-change', sessionChanged);
    dialog.remove();
  };
  cancel.onclick = close;
  dialog.oncancel = event => { if (form.inert) event.preventDefault(); };
  document.body.append(dialog);
  dialog.showModal();

  function order() {
    for (const item of list.children) {
      item.querySelector('[data-up]').disabled = !item.previousElementSibling;
      item.querySelector('[data-down]').disabled = !item.nextElementSibling;
    }
    addButton.disabled = list.children.length >= 100;
  }
  function append(link, focus) {
    const item = createItem(link);
    list.append(item);
    if (focus) {
      item.querySelector('[data-expand]').click();
      item.querySelector(`[name=${focus}]`).focus();
      item.scrollIntoView({block:'nearest'});
    }
  }
  list.addEventListener('click', event => {
    const item = event.target.closest('li');
    if (!item) return;
    if (event.target.matches('[data-remove]')) {
      item.remove();
      status.textContent = '保存后删除，取消可撤销。';
    } else if (event.target.matches('[data-up]')) {
      list.insertBefore(item,item.previousElementSibling);
    } else if (event.target.matches('[data-down]')) {
      item.nextElementSibling.after(item);
    } else return;
    order();
    if (item.isConnected) {
      const target = event.target.disabled ? item.querySelector('[data-expand]') : event.target;
      target.focus();
      target.scrollIntoView({block:'nearest'});
    }
  });
  addButton.onclick = () => {
    append({name:'',url:'',description:'',icon:'link',visible:true,private:false},'name');
    order();
  };
  let revision;
  form.onsubmit = async event => {
    event.preventDefault();
    if (form.inert || save.disabled || token !== sessionToken()) return;
    const links = Array.from(list.children,readItem);
    form.inert = true;
    status.textContent = '正在保存…';
    try {
      const config = await adminRequest(endpoint,{method:'POST', body:JSON.stringify({links,revision})});
      if (!dialog.open || token !== sessionToken()) return;
      close();
      onSave(config);
      localStorage.setItem('blog-links-updated', config.revision);
    } catch (error) {
      status.textContent = error.message;
    } finally {
      form.inert = false;
    }
  };
  try {
    const config = await adminRequest(endpoint);
    if (!dialog.open || token !== sessionToken()) return;
    revision = config.revision;
    for (const link of config.links) append(link, icon === link.icon ? 'url' : null);
    order();
    save.disabled = false;
    status.textContent = '';
    if (add) addButton.click();
  } catch (error) {
    status.textContent = error.message;
  }
}
