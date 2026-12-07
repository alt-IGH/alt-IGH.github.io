// Shared by the editor and Worker. Zone-less metadata is Beijing local time.
export function publicationTimestamp(value) {
  const match = String(value).match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?\s*(Z|[+-]\d{2}:?\d{2})?)?$/);
  if (!match) throw new Error('发布时间无效');
  const [,year,month,day,hour='00',minute='00',second='00',zone='+08:00'] = match;
  const date = `${year}-${month.padStart(2,'0')}-${day.padStart(2,'0')}`;
  const normalized = `${date}T${hour}:${minute}:${second}${zone.replace(/([+-]\d{2})(\d{2})$/, '$1:$2')}`;
  const timestamp = Date.parse(normalized);
  if (!Number.isFinite(timestamp) || new Date(`${date}T00:00:00Z`).toISOString().slice(0,10) !== date || +hour>23 || +minute>59 || +second>59) throw new Error('发布时间无效');
  return timestamp;
}
export function publicationTime(value = new Date()) {
  const timestamp = value instanceof Date ? value.getTime() : publicationTimestamp(value);
  return new Date(timestamp + 8*3600000).toISOString().slice(0,16).replace('T',' ');
}
// Stable sort retains the incoming (Jekyll) order when publication times match.
export function comparePublication(a,b) { return b.publishedTimestamp-a.publishedTimestamp; }
