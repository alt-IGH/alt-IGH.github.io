import {fail} from './content.mjs';

const defaults = [
  {icon:'book', name:'文学阅读站', url:'https://read.weiyi0755.workers.dev', description:'', visible:true, private:false},
  {icon:'quote', name:'阅读摘抄', url:'', description:'', visible:true, private:false},
  {icon:'calendar', name:'DDL', url:'', description:'', visible:true, private:false}
];

function validateLink(link, index) {
  const invalid = message => fail(`第 ${index + 1} 个链接：${message}`);
  if (!link || !['book','quote','calendar','link'].includes(link.icon) ||
      typeof link.visible !== 'boolean' || typeof link.private !== 'boolean' ||
      typeof link.name !== 'string' || typeof link.description !== 'string' || typeof link.url !== 'string') {
    invalid('格式不正确');
  }
  const {icon, visible, private: onlyMe} = link;
  const name = link.name.trim(), description = link.description.trim(), url = link.url.trim();
  if (!name || name.length > 40) invalid('名称应为 1 至 40 个字符');
  if (description.length > 100) invalid('说明不得超过 100 个字符');
  if (url || !['quote','calendar'].includes(icon)) {
    if (url.length > 2048 || !/^https?:\/\//i.test(url) || /\s/.test(url)) invalid('请填写完整的 HTTP 或 HTTPS 网址');
    let target;
    try { target = new URL(url); } catch { invalid('网址无效'); }
    if (target.username || target.password) invalid('网址不能包含账号或密码');
  }
  return {icon, name, description, url, visible, private: onlyMe};
}

export async function homeLinks(storage, request, admin) {
  const sql = storage.sql;
  sql.exec('CREATE TABLE IF NOT EXISTS home_links (id INTEGER PRIMARY KEY, revision TEXT NOT NULL, links TEXT NOT NULL)');
  const read = () => {
    const row = sql.exec('SELECT revision, links FROM home_links WHERE id = 1').toArray()[0];
    return row ? {revision:row.revision, links:JSON.parse(row.links)} : {revision:null, links:defaults};
  };
  if (request.method === 'GET') {
    const config = read();
    if (admin) return config;
    return {links:config.links.filter(link => link.visible && !link.private)
      .map(({icon,name,description,url}) => ({icon,name,description,url}))};
  }
  if (!admin || request.method !== 'POST') fail('不支持此操作',405);
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) fail('仅支持 JSON');
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > 512 * 1024) fail('链接配置过大',413);
  let data;
  try { data = JSON.parse(new TextDecoder().decode(bytes)); } catch { fail('JSON 无效'); }
  if (!Array.isArray(data?.links) || data.links.length > 100) fail('最多可设置 100 个链接');
  const links = data.links.map(validateLink);
  return storage.transactionSync(() => {
    if (read().revision !== data.revision) fail('其他设备已修改链接，请取消并重新打开管理窗口后再编辑。',409);
    const revision = crypto.randomUUID();
    sql.exec('INSERT OR REPLACE INTO home_links (id, revision, links) VALUES (1, ?, ?)', revision, JSON.stringify(links));
    return {revision, links};
  });
}
