import http from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.dirname(fileURLToPath(import.meta.url));
const contentTypes={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.json':'application/json; charset=utf-8','.woff2':'font/woff2','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg'};
const port=Number(process.env.PORT||3000);
http.createServer(async(req,res)=>{
 try{
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end('Method not allowed');return;}
  const url=new URL(req.url,'http://localhost');
  const relative=decodeURIComponent(url.pathname).replace(/^\/+/,'');
  let target=path.resolve(root,relative||'index.html');
  if(target!==root&&!target.startsWith(root+path.sep)){res.writeHead(403);res.end('Forbidden');return;}
  let info=await stat(target).catch(()=>null);
  if(info?.isDirectory()){target=path.join(target,'index.html');info=await stat(target).catch(()=>null);}
  if(!info?.isFile()){res.writeHead(404);res.end('Not found');return;}
  const ext=path.extname(target).toLowerCase();
  const headers={'Content-Type':contentTypes[ext]||'application/octet-stream','X-Content-Type-Options':'nosniff','Cache-Control':ext==='.html'||ext==='.json'?'no-cache':'public,max-age=3600'};
  res.writeHead(200,headers);
  if(req.method==='HEAD'){res.end();return;}
  res.end(await readFile(target));
 }catch(error){res.writeHead(500);res.end('Server error');console.error('Static preview request failed:',error?.message);}
}).listen(port,'0.0.0.0',()=>console.log('Market Remembers V36 public preview on :'+port));
