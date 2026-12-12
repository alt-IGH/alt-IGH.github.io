import {fail} from './content.mjs';
import {homeLinks} from './home-links.mjs';

export const noteIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const maxBytes = 7 * 1024 * 1024;
const chunkLength = 256 * 1024;

export class NoteLibrary {
  constructor(ctx) {
    this.storage = ctx.storage;
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY, title TEXT NOT NULL, kind TEXT NOT NULL,
      updated INTEGER NOT NULL, revision TEXT NOT NULL
    )`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS note_body (
      id TEXT REFERENCES notes(id) ON DELETE CASCADE, part INTEGER, text TEXT NOT NULL,
      PRIMARY KEY (id, part)
    )`);
  }

  async fetch(request) {
    try {
      return Response.json(await this.route(request));
    } catch (error) {
      if (!error.status) throw error;
      return Response.json({message:error.message}, {status:error.status});
    }
  }

  async route(request) {
    const url = new URL(request.url);
    if (url.pathname === '/home-links' || url.pathname === '/admin/home-links') {
      return homeLinks(this.storage, request, url.pathname === '/admin/home-links');
    }
    if (url.pathname === '/notes' && request.method === 'GET') {
      return {notes:this.sql.exec('SELECT * FROM notes ORDER BY updated DESC').toArray()};
    }
    const id = url.searchParams.get('id');
    if (!noteIdPattern.test(id || '')) fail('随手记编号无效');
    if (request.method === 'GET') {
      const note = this.lookup(id);
      if (!note) fail('随手记已删除',404);
      const body = this.sql.exec('SELECT text FROM note_body WHERE id = ? ORDER BY part',id).toArray().map(row=>row.text).join('');
      return {...note,body};
    }
    if (request.method === 'DELETE') {
      const revision = url.searchParams.get('revision');
      return this.storage.transactionSync(()=>{
        const note = this.lookup(id);
        if (note && note.revision !== revision) fail('另一台设备修改了这条随手记，请刷新后查看',409);
        if (note) {
          this.sql.exec('DELETE FROM note_body WHERE id = ?',id);
          this.sql.exec('DELETE FROM notes WHERE id = ?',id);
        }
        return {ok:true};
      });
    }
    if (request.method !== 'POST') fail('接口不存在',404);
    if (!request.headers.get('Content-Type')?.startsWith('application/json')) fail('仅支持 JSON');
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength > maxBytes) fail('随手记及图片合计超过 7 MB',413);
    let data;
    try {data=JSON.parse(new TextDecoder().decode(bytes));} catch {fail('JSON 无效');}
    if (!data || typeof data.title !== 'string' || data.title.length > 200 || typeof data.body !== 'string' ||
      !['draft','private'].includes(data.kind)) fail('请检查标题、正文和保存方式');
    const {title,body,kind,revision} = data;
    return this.storage.transactionSync(()=>{
      const previous = this.lookup(id);
      if ((previous?.revision ?? null) !== revision) fail('另一台设备修改了这条随手记',409);
      const updated = Date.now(), next = crypto.randomUUID();
      this.sql.exec(`INSERT INTO notes VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET title=excluded.title, kind=excluded.kind, updated=excluded.updated, revision=excluded.revision`,
        id,title,kind,updated,next);
      this.sql.exec('DELETE FROM note_body WHERE id = ?',id);
      let offset = 0, part = 0;
      while (offset < body.length) {
        let end = Math.min(offset+chunkLength,body.length);
        if (/[\uDC00-\uDFFF]/.test(body.charAt(end))) end--;
        this.sql.exec('INSERT INTO note_body VALUES (?, ?, ?)',id,part++,body.slice(offset,end));
        offset=end;
      }
      return {id,title,kind,updated,revision:next};
    });
  }

  lookup(id) {
    return this.sql.exec('SELECT * FROM notes WHERE id = ?',id).toArray()[0];
  }
}
