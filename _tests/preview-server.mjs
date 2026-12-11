import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fixture} from './admin-fixture.mjs';
export async function start(root='E:/vs/blog'){
  const test=fixture(),token=await test.session();
  const server=http.createServer(async(req,res)=>{try{
    const url=new URL(req.url,test.env.SITE_ORIGIN);
    if(url.pathname==='/test-login'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(`<script>sessionStorage.setItem('blog-admin-session',${JSON.stringify(token)});location.replace('/admin/');</script>`);return;}
    if(url.pathname.startsWith('/api/')){let body='';for await(const chunk of req)body+=chunk;const request=new Request(test.env.SITE_ORIGIN+url.pathname.slice(4)+url.search,{method:req.method,headers:req.headers,body:body||undefined});const response=await test.handler(request,test.env);res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());return;}
    if(url.pathname==='/mobile'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<meta charset="utf-8"><style>body{margin:0;background:#ddd}iframe{display:block;width:390px;height:844px;margin:12px auto;border:0;background:white}</style><iframe src="/admin/"></iframe>');return;}
    const relative=decodeURIComponent(url.pathname).replace(/^\//,'')||'admin/index.html';const file=path.resolve(root,relative.endsWith('/')?relative+'index.html':relative);
    if(!file.startsWith(path.resolve(root)+path.sep)||relative.startsWith('_')||relative.startsWith('.')){res.writeHead(404);res.end();return;}
    let buffer=await fs.readFile(file);const ext=path.extname(file);const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8'};
    if(ext==='.html'){
      let html=buffer.toString().replace(/^---[\s\S]*?---\s*/,'');
      if(html.includes('{% include site-header.html %}')){
        const header=await fs.readFile(path.join(root,'_includes/site-header.html'),'utf8');
        html=html.replace('{% include site-header.html %}',header
          .replace(/\{% if page\.admin %\}([\s\S]*?)\{% else %\}[\s\S]*?\{% endif %\}/,'$1')
          .replace(/\{% if page\.url [^%]*%\}[\s\S]*?\{% endif %\}/g,''));
      }
      buffer=Buffer.from(html.replace(/\{\{\s*'([^']+)'\s*\|\s*relative_url\s*\}\}/g,'$1').replace(/\{\{\s*site.title\s*\|\s*escape\s*\}\}/g,'^ ^'));
    }
    if(relative==='assets/js/admin-config.js')buffer=Buffer.from(`window.BLOG_ADMIN={api:${JSON.stringify(test.env.SITE_ORIGIN+'/api')}};`);
    res.setHeader('Content-Type',types[ext]||'application/octet-stream');res.end(buffer);
  }catch(e){res.writeHead(500);res.end(e.message);}});
  await new Promise(resolve=>server.listen(18764,'127.0.0.1',resolve));return {server,test};
}
