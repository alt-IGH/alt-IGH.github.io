import {load, dump, JSON_SCHEMA} from './yaml.mjs';
export function fail(message, status = 400) { throw Object.assign(new Error(message), {status}); }
export function postPath(path) {
  if (typeof path !== 'string' || !/^_posts\/\d{4}-\d{1,2}-\d{1,2}-[^/\\]+\.md$/.test(path) || path.includes('..')) fail('文章路径无效');
  return path;
}
export function parsePost(raw, path, sha) {
  const match = raw.replace(/^\uFEFF/, '').match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) fail('文章缺少有效的 Front Matter');
  const attrs = load(match[1], {schema: JSON_SCHEMA}) || {};
  if (typeof attrs !== 'object' || Array.isArray(attrs)) fail('Front Matter 必须为属性对象');
  const day = String(attrs.date || path.match(/\d{4}-\d{1,2}-\d{1,2}/)?.[0] || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  return {path, sha, title: String(attrs.title || ''), date: day ? `${day[1]}-${day[2].padStart(2,'0')}-${day[3].padStart(2,'0')}` : '', attrs, body: match[2].replace(/^\r?\n/, ''), original: raw};
}
export function serializePost(post) {
  if (!post.title?.trim() || post.title.length > 200 || typeof post.body !== 'string' || !post.body.trim()) fail('请填写标题和正文（标题最多 200 字）');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(post.date) || !Number.isFinite(new Date(post.date).getTime()) || new Date(post.date).toISOString().slice(0,10) !== post.date) fail('日期无效');
  if (post.date > new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Shanghai', year:'numeric', month:'2-digit', day:'2-digit'}).format(new Date())) fail('未来日期请先保存为本地草稿');
  const attrs = post.attrs || {};
  if (typeof attrs !== 'object' || Array.isArray(attrs)) fail('属性必须为 YAML 对象');
  if (attrs.published !== undefined && attrs.published !== true) fail('未发布内容请保存在本地草稿，不得上传公开仓库');
  const originalDate=String(attrs.date||'');
  const date=originalDate.startsWith(post.date) && /^\d{4}-\d{2}-\d{2}[T ]\d{2}:/.test(originalDate) ? originalDate : post.date;
  return '---\n' + dump({...attrs, layout: attrs.layout || 'post', title: post.title.trim(), date}, {schema:JSON_SCHEMA, lineWidth:-1, noRefs:true}) + '---\n\n' + post.body + '\n';
}
export function newPath(post) {
  const slug = post.title.trim().replace(/[^\p{L}\p{N}_-]+/gu,'-').replace(/^-|-$/g,'').slice(0,60) || 'post';
  return `_posts/${post.date}-${slug}.md`;
}
