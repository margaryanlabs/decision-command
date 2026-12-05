import {createServer} from 'node:http';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {join,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../dist/',import.meta.url));
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webmanifest':'application/manifest+json','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8'};
const files=new Map();
function collect(dir,prefix=''){for(const entry of readdirSync(dir,{withFileTypes:true})){const key=prefix+entry.name;if(entry.isDirectory())collect(join(dir,entry.name),key+'/');else if(entry.isFile()&&mime[extname(key)])files.set('/'+key,join(dir,entry.name))}}
collect(root);if(!files.has('/index.html')||!files.has('/sw.js'))throw Error('PWA_BUILD_REQUIRED');
// Same-origin microphone permission only in the explicitly enabled device-voice build.
const voiceAllowed=process.env.VITE_MOBILE_DEVICE_VOICE_ENABLED==='true';
const microphonePolicy=voiceAllowed?'microphone=(self)':'microphone=()';
const headers={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','X-Frame-Options':'DENY','Permissions-Policy':'camera=(), '+microphonePolicy+', geolocation=()','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://vetointelligence.com https://zomtqhwbkzvgbaxfzxvs.supabase.co https://api.hyperliquid.xyz wss://api.hyperliquid.xyz; worker-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"};
createServer((req,res)=>{
 const path=(req.url??'').split('?')[0],key=path==='/'?'/index.html':path,file=files.get(key);
 if(!['GET','HEAD'].includes(req.method)||!file){res.writeHead(file?405:404,{...headers,'Cache-Control':'no-store'});return res.end()}
 const cache=key.startsWith('/assets/')?'public, max-age=31536000, immutable':'public, max-age=0, must-revalidate';
 res.writeHead(200,{...headers,'Content-Type':mime[extname(file)],'Content-Length':statSync(file).size,'Cache-Control':cache});
 res.end(req.method==='HEAD'?undefined:readFileSync(file));
}).listen(Number(process.env.PORT??4173),'0.0.0.0',()=>console.log('VETO Mobile static preview listening'));
