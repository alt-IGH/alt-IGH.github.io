export function wordCount(markdown) {
  const text = markdown.replace(/!\[([^\]]*)\]\([^\n]*?\)/g,'$1');
  const han = (text.match(/\p{Script=Han}/gu) || []).length;
  const other = (text.replace(/\p{Script=Han}/gu,' ').match(/[\p{L}\p{N}]+/gu) || []).length;
  return han+other;
}

export async function imageData(blob) {
  if (!['image/png','image/jpeg','image/gif','image/webp'].includes(blob.type) || blob.size>5*1024*1024) {
    throw new Error('请选择 5 MB 以内的 PNG、JPEG、GIF 或 WebP 图片');
  }
  return new Promise((resolve,reject)=>{
    const reader = new FileReader();
    reader.onload = ()=>resolve(reader.result);
    reader.onerror = ()=>reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
