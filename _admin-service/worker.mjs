import {fail, postPath, parsePost, validatePost, serializePost, newPath} from './content.mjs';
import {publicationTime} from '../assets/js/publication-time.mjs';
import {noteIdPattern} from './notes.mjs';
export {NoteLibrary} from './notes.mjs';
const SESSION_SECONDS = 90 * 24 * 60 * 60;
const json = (data, status=200) => new Response(JSON.stringify(data), {status, headers:{'Content-Type':'application/json; charset=utf-8'}});
const random = () => crypto.randomUUID() + crypto.randomUUID();
const hash = async value => btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const decode = str => new TextDecoder().decode(Uint8Array.from(atob(str.replace(/\s/g,'')), c=>c.charCodeAt(0)));
export function createHandler(fetcher = fetch) {
  return async function handle(request, env) {
    const url = new URL(request.url), origin = request.headers.get('Origin');
    let response;
    try {
      if (origin && origin !== env.SITE_ORIGIN) fail('来源不受信任',403);
      if (request.method === 'OPTIONS') response = new Response(null, {status:204});
      else response = await route(request, env, url, fetcher);
    } catch(e) { response = json({message: e.status ? e.message : '服务暂时不可用，请稍后重试；编辑内容仍保留在本地'}, e.status || 500); }
    const headers = new Headers(response.headers);
    headers.set('Cache-Control','no-store'); headers.set('Referrer-Policy','no-referrer');
    headers.set('X-Content-Type-Options','nosniff');
    if (origin === env.SITE_ORIGIN) {
      headers.set('Access-Control-Allow-Origin',origin); headers.set('Vary','Origin');
      headers.set('Access-Control-Allow-Headers','Authorization, Content-Type');
      headers.set('Access-Control-Allow-Methods','GET, POST, DELETE, OPTIONS');
    }
    return new Response(response.body,{status:response.status,headers});
  };
}
async function route(req, env, url, fetcher) {
  const gh = async (path, method='GET', body, token=env.GITHUB_WRITE_TOKEN) => {
    const r = await fetcher('https://api.github.com' + path, {method, headers:{Authorization:`Bearer ${token}`, Accept:'application/vnd.github+json','User-Agent':'blog-admin','X-GitHub-Api-Version':'2022-11-28'}, body: body === undefined ? undefined : JSON.stringify(body)});
    if (!r.ok) fail(r.status === 409 || r.status === 422 ? '仓库已发生变化，请保留草稿并重新加载原文后合并' : r.status === 401 || r.status === 403 ? 'GitHub 授权失效或权限不足，请检查服务配置' : 'GitHub 请求失败，请稍后重试', r.status === 404 ? 404 : r.status === 409 || r.status === 422 ? 409 : 502);
    return r.status === 204 ? {} : r.json();
  };
  const readJson = async () => {
    if (!req.headers.get('Content-Type')?.startsWith('application/json')) fail('仅支持 JSON');
    const raw = await req.text(); if (raw.length > 12*1024*1024) fail('请求过大（最多 12MB）',413);
    try {return JSON.parse(raw);} catch {fail('JSON 无效');}
  };
  const kvGet = async key => { const raw=await env.AUTH.get(key); return raw ? JSON.parse(raw) : null; };
  const put = (key,value,seconds) => env.AUTH.put(key,JSON.stringify(value),{expirationTtl:seconds});
  if (url.pathname === '/auth/start' && req.method === 'GET') {
    const challenge=url.searchParams.get('challenge'); if (!/^[\w-]{43}$/.test(challenge || '')) fail('登录校验参数无效');
    const state=random(); await put('oauth:'+state,{challenge},600);
    const target=new URL('https://github.com/login/oauth/authorize');
    target.search=new URLSearchParams({client_id:env.GITHUB_CLIENT_ID, redirect_uri:url.origin+'/auth/callback',scope:'read:user',state}).toString();
    return Response.redirect(target.toString(),302);
  }
  if (url.pathname === '/auth/callback' && req.method === 'GET') {
    const state=url.searchParams.get('state'), data=await kvGet('oauth:'+state);
    if (!data) fail('登录已过期，请重新登录',401);
    await env.AUTH.delete('oauth:'+state);
    if (url.searchParams.has('error')) return Response.redirect(env.ADMIN_URL+'#error=denied',302);
    const r=await fetcher('https://github.com/login/oauth/access_token',{method:'POST',headers:{Accept:'application/json','Content-Type':'application/json'},body:JSON.stringify({client_id:env.GITHUB_CLIENT_ID,client_secret:env.GITHUB_CLIENT_SECRET,code:url.searchParams.get('code'),redirect_uri:url.origin+'/auth/callback'})});
    const oauth=await r.json(); if (!oauth.access_token) fail('GitHub 登录失败',401);
    const user=await gh('/user','GET',undefined,oauth.access_token);
    if (String(user.id)!==String(env.ADMIN_ID) || user.login.toLowerCase()!==env.ADMIN_LOGIN.toLowerCase()) fail('此账户不是博客管理员',403);
    const code=random(); await put('exchange:'+code,{challenge:data.challenge,login:user.login,id:user.id},120);
    return Response.redirect(env.ADMIN_URL+'#code='+encodeURIComponent(code),302);
  }
  if (url.pathname === '/auth/exchange' && req.method === 'POST') {
    const {code,verifier}=await readJson(), data=await kvGet('exchange:'+code);
    if (!data || typeof verifier !== 'string' || await hash(verifier)!==data.challenge) fail('登录验证失败，请重新登录',401);
    await env.AUTH.delete('exchange:'+code);
    const token=random(), expires=Date.now()+SESSION_SECONDS*1000;
    await put('session:'+await hash(token),{login:data.login,id:data.id,expires},SESSION_SECONDS);
    return json({token,login:data.login,expires});
  }
  if (url.pathname === '/home-links' && req.method === 'GET') {
    return env.NOTES.get(env.NOTES.idFromName(String(env.ADMIN_ID))).fetch(req);
  }
  const token=req.headers.get('Authorization')?.replace(/^Bearer /,'');
  const session=token && await kvGet('session:'+await hash(token));
  if (!session || session.expires <= Date.now() || String(session.id)!==String(env.ADMIN_ID) || session.login.toLowerCase()!==env.ADMIN_LOGIN.toLowerCase()) fail('请先以管理员身份登录',401);
  if (url.pathname === '/session' && req.method === 'GET') return json({login:session.login,expires:session.expires});
  if (url.pathname === '/session' && req.method === 'DELETE') {await env.AUTH.delete('session:'+await hash(token)); return json({ok:true});}
  if (url.pathname === '/notes' || url.pathname === '/note' || url.pathname === '/admin/home-links') {
    return env.NOTES.get(env.NOTES.idFromName(String(session.id))).fetch(req);
  }
  const base=`/repos/${env.REPO_OWNER}/${env.REPO_NAME}`, branch=env.REPO_BRANCH || 'main';
  const ref=()=>gh(base+'/git/ref/heads/'+encodeURIComponent(branch));
  const treeAt=async head=>{const commit=await gh(base+'/git/commits/'+head); const tree=await gh(base+'/git/trees/'+commit.tree.sha+'?recursive=1'); if(tree.truncated) fail('仓库目录过大，无法安全处理'); return {entries:tree.tree,tree:commit.tree.sha};};
  if (url.pathname === '/posts' && req.method === 'GET') {
    const head=(await ref()).object.sha, {entries}=await treeAt(head);
    // Jekyll's existing tie order is descending path; retain it during stable date sorting.
    const posts=entries.filter(e=>e.type==='blob' && /^_posts\/[^/]+\.md$/.test(e.path)).sort((a,b)=>a.path>b.path?-1:a.path<b.path?1:0);
    // Sequential batches avoid exhausting Worker subrequest limits.
    return json({posts: posts.map(e=>({path:e.path,sha:e.sha})),head});
  }
  if (url.pathname === '/post' && req.method === 'GET') {
    const path=postPath(url.searchParams.get('path'));
    const entry=await gh(base+'/contents/'+path.split('/').map(encodeURIComponent).join('/')+'?ref='+encodeURIComponent(branch));
    return json(parsePost(decode(entry.content),path,entry.sha));
  }
  if (url.pathname === '/deployment' && req.method === 'GET') {
    const sha=url.searchParams.get('sha'); if(!/^[a-f0-9]{40}$/.test(sha||'')) fail('提交编号无效');
    const result=await gh(base+'/actions/runs?head_sha='+sha+'&per_page=20');
    const run=result.workflow_runs.find(r=>r.name==='pages build and deployment');
    return json(run ? {status:run.status,conclusion:run.conclusion,url:run.html_url} : {status:'queued',url:`https://github.com/${env.REPO_OWNER}/${env.REPO_NAME}/actions`});
  }
  if (url.pathname === '/post' && ['POST','DELETE'].includes(req.method)) {
    const post=await readJson(), isDelete=req.method==='DELETE';
    if (!post || typeof post !== 'object' || Array.isArray(post)) fail('文章数据无效');
    if (isDelete && !post.path) fail('删除必须指定原文章路径');
    if (!isDelete) validatePost(post);
    if (post.path) postPath(post.path);
    const now = new Date();
    const noteId=post.noteId;
    if (noteId !== undefined && (isDelete || post.path || typeof noteId !== 'string' || !noteIdPattern.test(noteId))) fail('随手记编号无效');
    const publishedAt=publicationTime(now);
    const head=(await ref()).object.sha, {entries,tree:baseTree}=await treeAt(head);
    const day=publishedAt.slice(0,10);
    const noteSuffix=noteId ? '-note-'+noteId+'.md' : '';
    const publishedNote=noteId && entries.find(e=>e.path.startsWith('_posts/') && e.path.endsWith(noteSuffix));
    if (publishedNote) {
      const blob=await gh(base+'/git/blobs/'+publishedNote.sha);
      const original=parsePost(decode(blob.content),publishedNote.path,publishedNote.sha);
      return json({path:original.path,commit:head,title:original.title,publishedAt:original.publishedAt});
    }
    const path=post.path ? postPath(post.path) : noteId ? '_posts/'+day+noteSuffix : newPath({...post,date:day});
    const existing=entries.find(e=>e.path===path);
    if (post.path ? !existing || !post.sha || existing.sha!==post.sha : existing) fail('原文已更改或文件已存在，请重新加载后合并；本地草稿仍保留',409);
    let original=null;
    if (!isDelete && existing) {
      const blob=await gh(base+'/git/blobs/'+existing.sha);
      original=parsePost(decode(blob.content),path,existing.sha);
    }
    const changes=[];
    if (isDelete) { if (!post.path || post.confirm !== post.path) fail('删除必须二次确认'); changes.push({path,mode:'100644',type:'blob',sha:null}); }
    else {
      let raw=serializePost(post,original,now);
      const images=[...new Set(raw.match(/data:image\/(?:png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+/g)||[])];
      if(images.length>12) fail('单次发布最多 12 张本地图片');
      for (const image of images) {
        const [prefix,content]=image.split(','); if(content.length>7*1024*1024) fail('单张图片不得超过 5MB');
        const ext=prefix.match(/image\/(\w+)/)[1];
        const bytes=Uint8Array.from(atob(content),c=>c.charCodeAt(0));
        const magic=Array.from(bytes.slice(0,12));
        if (!(ext==='png' && magic.slice(0,8).join(',')==='137,80,78,71,13,10,26,10' || ext==='jpeg' && magic[0]===255 && magic[1]===216 && magic[2]===255 || ext==='gif' && String.fromCharCode(...bytes.slice(0,6)).match(/^GIF8[79]a$/) || ext==='webp' && String.fromCharCode(...bytes.slice(0,4))==='RIFF' && String.fromCharCode(...bytes.slice(8,12))==='WEBP')) fail('图片内容与格式不符');
        const imagePath='assets/uploads/'+await hash(image)+'.'+ext;
        const blob=await gh(base+'/git/blobs','POST',{content,encoding:'base64'});
        changes.push({path:imagePath,mode:'100644',type:'blob',sha:blob.sha});
        raw=raw.split(image).join((env.SITE_BASEURL||'')+'/'+imagePath);
      }
      if (/data:image\//i.test(raw)) fail('图片格式不支持，请使用 PNG、JPEG、GIF 或 WebP');
      changes.push({path,mode:'100644',type:'blob',content:raw});
    }
    const tree=await gh(base+'/git/trees','POST',{base_tree:baseTree,tree:changes});
    const commit=await gh(base+'/git/commits','POST',{message:(isDelete?'Delete ':post.path?'Update ':'Publish ')+path,tree:tree.sha,parents:[head]});
    await gh(base+'/git/refs/heads/'+encodeURIComponent(branch),'PATCH',{sha:commit.sha,force:false});
    // New content SHA comes from the actual tree, never assumed from user input.
    return json({path,commit:commit.sha,title:post.title?.trim(),publishedAt:original?.publishedAt || publishedAt,url:`https://github.com/${env.REPO_OWNER}/${env.REPO_NAME}/commit/${commit.sha}`});
  }
  fail('接口不存在',404);
}
export default {fetch:createHandler()};
