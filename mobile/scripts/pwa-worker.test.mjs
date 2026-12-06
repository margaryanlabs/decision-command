import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createHash,webcrypto} from 'node:crypto';
const template=readFileSync(new URL('./sw-template.js',import.meta.url),'utf8');
const origin='https://preview.example/',cacheName='veto-mobile-shell-test';
function harness({networkBody='public static',networkHeaders={},windows=[{id:'one',url:origin}]}={}){
 const listeners=new Map(),stored=new Map(),calls=[],deleted=[],messages=[];let skipped=0;
 const cache={put:async(k,v)=>stored.set(k,v),match:async(k)=>stored.get(k)};
 const fake={registration:{scope:origin},addEventListener:(n,f)=>listeners.set(n,f),skipWaiting:async()=>{skipped++},clients:{claim:async()=>{},matchAll:async()=>windows}};
 const caches={open:async()=>cache,keys:async()=>[cacheName],delete:async key=>{deleted.push(key);stored.clear();return true}};
 const fetcher=async(req,opts)=>{calls.push({req,opts});return new Response(networkBody,{headers:{'cache-control':'public',...networkHeaders}})};
 const paths=['index.html','assets/app.js'],digest=createHash('sha256').update('public static').digest('hex');
 vm.runInNewContext(template.replace('__CACHE__',cacheName).replace('__ASSETS__',JSON.stringify(paths)).replace('__DIGESTS__',JSON.stringify(Object.fromEntries(paths.map(p=>[p,digest])))),{self:fake,caches,fetch:fetcher,URL,Set,Response,crypto:webcrypto});
 function send(name,args={}){let result;listeners.get(name)({...args,waitUntil:p=>{result=p},respondWith:p=>{result=p}});return result}
 return {send,stored,calls,deleted,messages,source:{id:'one',postMessage:m=>messages.push(m)},skipped:()=>skipped};
}
function req(path,options={}){return {url:new URL(path,origin).href,method:'GET',headers:new Headers(),mode:'cors',...options}}
test('precache only explicit public shell with omitted credentials',async()=>{const h=harness();await h.send('install');assert.equal(h.stored.size,2);assert.ok(h.calls.every(x=>x.opts.credentials==='omit'&&x.opts.redirect==='error'))});
test('private requests and API paths not intercepted',()=>{const h=harness();for(const r of [req('api/user'),req('assets/app.js?token=x'),req('assets/app.js',{method:'POST'}),req('assets/app.js',{headers:new Headers({Authorization:'Bearer example'})}),req('https://other.example/assets/app.js')])assert.equal(h.send('fetch',{request:r}),undefined);assert.equal(h.calls.length,0)});
test('navigation and hashed assets stay on same cached release',async()=>{const h=harness();await h.send('install');const count=h.calls.length;const root=await h.send('fetch',{request:req('',{mode:'navigate'})});assert.equal(await root.text(),'public static');const js=await h.send('fetch',{request:req('assets/app.js')});assert.equal(await js.text(),'public static');assert.equal(h.calls.length,count)});
test('unlisted HTML and navigation query not cached',()=>{const h=harness();for(const r of [req('account',{mode:'navigate'}),req('?private=1',{mode:'navigate'})])assert.equal(h.send('fetch',{request:r}),undefined)});

test('mixed deployment bytes reject installation and remove incomplete candidate cache',async()=>{const h=harness({networkBody:'different release'});await assert.rejects(h.send('install'),/STATIC_PRECACHE_FAILED/);assert.equal(h.stored.size,0);assert.deepEqual(h.deleted,[cacheName])});
test('private or cookie-bearing shell responses cannot enter precache',async()=>{for(const networkHeaders of [{'cache-control':'private, max-age=0'},{'cache-control':'no-store'},{'set-cookie':'fixture=private'}]){const h=harness({networkHeaders});await assert.rejects(h.send('install'),/STATIC_PRECACHE_FAILED/);assert.equal(h.stored.size,0);assert.deepEqual(h.deleted,[cacheName])}});

test('cache miss admits only exact public bytes and never writes runtime cache',async()=>{
 const h=harness();const result=await h.send('fetch',{request:req('',{mode:'navigate'})});
 assert.equal(await result.text(),'public static');assert.equal(h.calls[0].req,origin+'index.html');assert.equal(h.calls[0].opts.credentials,'omit');assert.equal(h.calls[0].opts.redirect,'error');assert.equal(h.stored.size,0);
 const bad=harness({networkBody:'another release'});const response=await bad.send('fetch',{request:req('assets/app.js')});assert.equal(response.status,503);assert.equal(bad.stored.size,0);
});
test('explicit update refuses other windows and accepts sole requesting client',async()=>{
 const blocked=harness({windows:[{id:'one',url:origin},{id:'two',url:origin}]});await blocked.send('message',{data:{type:'VETO_APPLY_UPDATE'},source:blocked.source});assert.equal(blocked.skipped(),0);assert.equal(blocked.messages[0].reason,'OTHER_WINDOWS');
 const single=harness();await single.send('message',{data:{type:'VETO_APPLY_UPDATE'},source:single.source});assert.equal(single.skipped(),1);
 const foreign=harness();await foreign.send('message',{data:{type:'VETO_APPLY_UPDATE'},source:{id:'foreign',postMessage:()=>{}}});assert.equal(foreign.skipped(),0);
});
