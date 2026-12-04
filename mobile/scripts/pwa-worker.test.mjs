import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const template=readFileSync(new URL('./sw-template.js',import.meta.url),'utf8');
const origin='https://preview.example/',cacheName='veto-mobile-shell-test';
function harness(){
 const listeners=new Map(),stored=new Map(),calls=[];
 const cache={put:async(k,v)=>stored.set(k,v),match:async(k)=>stored.get(k)};
 const fake={registration:{scope:origin},addEventListener:(n,f)=>listeners.set(n,f),skipWaiting:()=>{},clients:{claim:async()=>{}}};
 const caches={open:async()=>cache,keys:async()=>[cacheName],delete:async()=>true};
 const fetcher=async(req,opts)=>{calls.push({req,opts});return new Response('public static',{headers:{'cache-control':'public'}})};
 vm.runInNewContext(template.replace('__CACHE__',cacheName).replace('__ASSETS__',JSON.stringify(['index.html','assets/app.js'])),{self:fake,caches,fetch:fetcher,URL,Set,Response});
 function send(name,args={}){let result;listeners.get(name)({...args,waitUntil:p=>{result=p},respondWith:p=>{result=p}});return result}
 return {send,stored,calls};
}
function req(path,options={}){return {url:new URL(path,origin).href,method:'GET',headers:new Headers(),mode:'cors',...options}}
test('precache only explicit public shell with omitted credentials',async()=>{const h=harness();await h.send('install');assert.equal(h.stored.size,2);assert.ok(h.calls.every(x=>x.opts.credentials==='omit'&&x.opts.redirect==='error'))});
test('private requests and API paths not intercepted',()=>{const h=harness();for(const r of [req('api/user'),req('assets/app.js?token=x'),req('assets/app.js',{method:'POST'}),req('assets/app.js',{headers:new Headers({Authorization:'Bearer example'})}),req('https://other.example/assets/app.js')])assert.equal(h.send('fetch',{request:r}),undefined);assert.equal(h.calls.length,0)});
test('navigation and hashed assets stay on same cached release',async()=>{const h=harness();await h.send('install');const count=h.calls.length;const root=await h.send('fetch',{request:req('',{mode:'navigate'})});assert.equal(await root.text(),'public static');const js=await h.send('fetch',{request:req('assets/app.js')});assert.equal(await js.text(),'public static');assert.equal(h.calls.length,count)});
test('unlisted HTML and navigation query not cached',()=>{const h=harness();for(const r of [req('account',{mode:'navigate'}),req('?private=1',{mode:'navigate'})])assert.equal(h.send('fetch',{request:r}),undefined)});
