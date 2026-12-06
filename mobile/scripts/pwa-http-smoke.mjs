import {spawn,execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer} from 'node:net';
const port=await new Promise((resolve,reject)=>{const s=createServer();s.once('error',reject);s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p))})});
const child=spawn(process.execPath,[fileURLToPath(new URL('./serve-pwa.mjs',import.meta.url))],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','inherit']});
const origin='http://127.0.0.1:'+port;
try{
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('preview startup timeout')),8000);child.once('error',e=>{clearTimeout(timer);reject(e)});child.once('exit',code=>{clearTimeout(timer);reject(Error('preview exited '+code))});child.stdout.on('data',s=>{if(String(s).includes('static preview listening')){clearTimeout(timer);resolve()}})});
 const read=async(path)=>{const r=await fetch(origin+path,{redirect:'error'});assert.equal(r.status,200,path);assert.equal(r.headers.get('x-content-type-options'),'nosniff');return r};
 const rootResponse=await read('/');
 const expectedMic=process.env.VITE_MOBILE_DEVICE_VOICE_ENABLED==='true'?'microphone=(self)':'microphone=()';
 assert.equal(rootResponse.headers.get('permissions-policy'),'camera=(), '+expectedMic+', geolocation=()');
 const html=await rootResponse.text();assert.match(html,/rel="manifest"/);assert.match(html,/apple-touch-icon/);assert.match(html,/id="veto-launch"/);assert.match(html,/src="\.\/launch\.js"/);const launch=await(await read('/launch.js')).text();assert.match(launch,/veto:app-ready/);
 const manifest=await(await read('/manifest.webmanifest')).json();assert.equal(manifest.display,'standalone');assert.equal(manifest.scope,'./');
 for(const [name,size] of [['veto-192.png',192],['veto-512.png',512],['veto-maskable-512.png',512],['apple-touch-icon.png',180]]){
  const r=await read('/icons/'+name);assert.equal(r.headers.get('content-type'),'image/png');const png=Buffer.from(await r.arrayBuffer());assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');assert.equal(png.readUInt32BE(16),size);assert.equal(png.readUInt32BE(20),size)
 }
 const worker=await read('/sw.js');assert.match(worker.headers.get('cache-control'),/max-age=0/);const sw=await worker.text();assert.doesNotMatch(sw,/__CACHE__|__ASSETS__|__DIGESTS__/);assert.match(sw,/veto-mobile-shell-/);
 const digestMatch=sw.match(/const DIGESTS = (\{[^\n]+\});/);assert.ok(digestMatch,'shell digest manifest');const digests=JSON.parse(digestMatch[1]);assert.ok(Object.hasOwn(digests,'index.html'));for(const [path,digest] of Object.entries(digests)){assert.match(digest,/^[a-f0-9]{64}$/);const r=await read('/'+path);assert.equal(createHash('sha256').update(Buffer.from(await r.arrayBuffer())).digest('hex'),digest,path)}
 const version=await(await read('/version.json')).json();assert.match(version.version,/^[a-f0-9]{24}$/);
 const head=execFileSync('git',['rev-parse','HEAD'],{cwd:fileURLToPath(new URL('../',import.meta.url)),encoding:'utf8',timeout:10000}).trim();assert.match(head,/^[a-f0-9]{40}$/);assert.equal(version.commit,head,'served checkout provenance');
 for(const m of html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)){const res=await read('/'+m[1].slice(2));assert.match(res.headers.get('cache-control'),/immutable/)}
 assert.equal((await fetch(origin+'/api/private')).status,404);
 assert.equal((await fetch(origin+'/',{method:'POST'})).status,405);
 console.log('PWA HTTP smoke PASS: static server, manifest, four PNG dimensions, worker/version, asset cache headers, API rejection');
}finally{child.kill()}
