// Test-only GitHub emulator. Never included by Jekyll or the production Worker.
import {createHash} from 'node:crypto';
import {createHandler} from '../_admin-service/worker.mjs';
import {NoteLibrary} from '../_admin-service/notes.mjs';
export const digest=value=>createHash('sha256').update(value).digest('base64url');
export async function bindNotes(env, filename = ':memory:') {
  const {DatabaseSync} = await import('node:sqlite');
  const database = new DatabaseSync(filename);
  const library = new NoteLibrary({storage:{
    sql:{exec(query,...bindings) {
      const statement = database.prepare(query);
      if (!statement.columns().length) {
        statement.run(...bindings);
        return {toArray:()=>[]};
      }
      const rows = statement.all(...bindings);
      return {toArray:()=>rows};
    }},
    transactionSync(action) {
      database.exec('BEGIN');
      try {const result=action();database.exec('COMMIT');return result;}
      catch (error) {database.exec('ROLLBACK');throw error;}
    }
  }});
  env.NOTES={idFromName:id=>id,get:()=>library};
}
const sha=value=>createHash('sha1').update(value).digest('hex');
export function fixture(initialFiles){
  const kv=new Map(), blobs=new Map(), trees=new Map(), commits=new Map();let sequence=0;
  let files=new Map([['_posts/2026-08-18-first-post.md','---\nlayout: post\ntitle: 原有文章\ndate: 2026-08-18\ntags: [随笔]\ncustom: 保留\n---\n\n原有正文。\n']]);
  function treeFor(source){return [...source].map(([path,content])=>{const id=sha(content);blobs.set(id,content);return {path,sha:id,type:'blob',mode:'100644'};});}
  if (initialFiles) files = new Map(initialFiles);
  const initialTree=treeFor(files);trees.set('initial-tree',initialTree);let head=sha('initial');commits.set(head,{tree:{sha:'initial-tree'},parents:[]});
  const env={SITE_ORIGIN:'http://127.0.0.1:18764',ADMIN_URL:'http://127.0.0.1:18764/admin/',ADMIN_LOGIN:'alt-IGH',ADMIN_ID:'294467295',REPO_OWNER:'alt-IGH',REPO_NAME:'alt-IGH.github.io',REPO_BRANCH:'main',GITHUB_WRITE_TOKEN:'test-only',GITHUB_CLIENT_ID:'test-client',GITHUB_CLIENT_SECRET:'test-only',AUTH:{async get(k){return kv.get(k)||null;},async put(k,v){kv.set(k,v);},async delete(k){kv.delete(k);}}};
  const logs=[];
  let nextFailure=false, race=false;
  async function github(url, options={}){
    const u=new URL(url),path=decodeURIComponent(u.pathname),method=options.method||'GET',data=options.body?JSON.parse(options.body):{};logs.push({path,method});
    const ok=(x,status=200)=>new Response(JSON.stringify(x),{status});
    if(nextFailure){nextFailure=false;return ok({},503);}
    if(path==='/login/oauth/access_token')return ok({access_token:'oauth-test-only'});
    if(path==='/user')return ok({login:'alt-IGH',id:294467295});
    const route=path.replace('/repos/alt-IGH/alt-IGH.github.io','');
    if(route==='/git/ref/heads/main')return ok({object:{sha:head}});
    if(route.startsWith('/git/commits/')&&method==='GET')return ok(commits.get(route.split('/').pop()));
    if(route.startsWith('/git/trees/')&&method==='GET')return ok({tree:trees.get(route.split('/').pop())});
    if(route.startsWith('/contents/')){const path=route.slice('/contents/'.length),body=files.get(path);return body===undefined?ok({},404):ok({content:Buffer.from(body).toString('base64'),sha:sha(body)});}
    if(route.startsWith('/git/blobs/')&&method==='GET'){const body=blobs.get(route.split('/').pop());return body===undefined?ok({},404):ok({content:Buffer.from(body).toString('base64')});}
    if(route==='/git/blobs'){const content=Buffer.from(data.content,'base64');const id=sha(content);blobs.set(id,content);return ok({sha:id});}
    if(route==='/git/trees'&&method==='POST'){const entries=new Map(trees.get(data.base_tree).map(e=>[e.path,e]));for(const change of data.tree){if(change.sha===null){entries.delete(change.path);continue;}const id=change.sha||sha(change.content);if(change.content!==undefined)blobs.set(id,change.content);entries.set(change.path,{path:change.path,type:'blob',mode:'100644',sha:id});}const id=sha('tree'+ ++sequence);trees.set(id,[...entries.values()]);return ok({sha:id});}
    if(route==='/git/commits'&&method==='POST'){const id=sha('commit'+ ++sequence);commits.set(id,{tree:{sha:data.tree},parents:data.parents});return ok({sha:id});}
    if(route==='/git/refs/heads/main'&&method==='PATCH'){if(race){race=false;return ok({},422);}const commit=commits.get(data.sha);if(commit.parents[0]!==head||data.force)return ok({},422);head=data.sha;files=new Map(trees.get(commit.tree.sha).map(e=>[e.path,blobs.get(e.sha)]));return ok({object:{sha:head}});}
    if(route==='/actions/runs')return ok({workflow_runs:[{name:'pages build and deployment',status:'completed',conclusion:'success',html_url:'https://github.com/alt-IGH/alt-IGH.github.io/actions'}]});
    throw new Error('Unhandled fixture request: '+method+' '+route);
  }
  const handler=createHandler(github);
  async function session(){const token='local-disposable-session';await env.AUTH.put('session:'+digest(token),JSON.stringify({login:env.ADMIN_LOGIN,id:env.ADMIN_ID,expires:Date.now()+3600000}));return token;}
  return {env,handler,session,logs,get files(){return files;},get head(){return head;},failNext(){nextFailure=true;},raceNext(){race=true;}};
}
