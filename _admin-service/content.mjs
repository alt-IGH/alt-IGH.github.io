import {load, dump, JSON_SCHEMA} from './yaml.mjs';
import {publicationTime, publicationTimestamp} from '../assets/js/publication-time.mjs';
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
  const dateValue = attrs.date || path.match(/\d{4}-\d{1,2}-\d{1,2}/)?.[0];
  const publishedAt = publicationTime(dateValue), publishedTimestamp = publicationTimestamp(dateValue);
  return {path, sha, title: String(attrs.title || ''), date: publishedAt.slice(0,10), publishedAt, publishedTimestamp, attrs, body: match[2].replace(/^\r?\n/, ''), original: raw};
}
export function validatePost(post) {
  if (typeof post.title !== 'string' || post.title.length > 200) fail('标题最多 200 字');
  if (typeof post.body !== 'string' || !post.body.trim()) fail('请填写正文');
  const attrs = post.attrs || {};
  if (typeof attrs !== 'object' || Array.isArray(attrs)) fail('属性必须为 YAML 对象');
  if (attrs.published !== undefined && attrs.published !== true) fail('未公开的内容请保存为草稿或私密文章');
  return attrs;
}
export function serializePost(post, original = null, now = new Date()) {
  const attrs = validatePost(post);
  const metadata = {...attrs, layout: attrs.layout || 'post', title: post.title.trim()};
  // Only the server's repository snapshot can supply an existing date.
  delete metadata.date;
  if (!original) metadata.date = publicationTime(now) + ' +0800';
  else if (Object.hasOwn(original.attrs, 'date')) metadata.date = original.attrs.date;
  const title = metadata.title ? '' : 'title: ""\n';
  if (title) delete metadata.title;
  return '---\n' + title + dump(metadata, {schema:JSON_SCHEMA, lineWidth:-1, noRefs:true}) + '---\n\n' + post.body + '\n';
}
export function newPath(post) {
  const slug = String(post.title || '').trim().replace(/[^\p{L}\p{N}_-]+/gu,'-').replace(/^-|-$/g,'').slice(0,60) || 'post';
  return `_posts/${post.date}-${slug}.md`;
}
