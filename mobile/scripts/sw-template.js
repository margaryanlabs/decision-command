// Generated static-only worker. No runtime caching of network responses.
const CACHE = '__CACHE__';
const ASSETS = __ASSETS__;
const DIGESTS = __DIGESTS__;
const scope=new URL(self.registration.scope);
const allowed=new Set(ASSETS.map(p=>new URL(p,scope).href));
const index=new URL('index.html',scope).href;
const digests=new Map(ASSETS.map(p=>[new URL(p,scope).href,DIGESTS[p]]));
async function verifiedStatic(href,response){
 if(!response.ok||response.type==='opaque'||response.redirected||response.headers.has('set-cookie')||/\bprivate\b|\bno-store\b/i.test(response.headers.get('cache-control')??''))return false;
 const expected=digests.get(href);if(typeof expected!=='string'||!/^[a-f0-9]{64}$/.test(expected))return false;
 const bytes=await response.clone().arrayBuffer();
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')===expected;
}
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  try{
   for(const href of allowed){
    const response=await fetch(href,{credentials:'omit',cache:'reload',redirect:'error'});
    if(!await verifiedStatic(href,response))throw Error('STATIC_PRECACHE_FAILED');
    await cache.put(href,response);
   }
  }catch(e){await caches.delete(CACHE);throw e}
 })());
});
self.addEventListener('message',event=>{if(event.data?.type==='VETO_APPLY_UPDATE')self.skipWaiting()});
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('veto-mobile-shell-')&&key!==CACHE)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
 const r=event.request,u=new URL(r.url);
 if(r.method!=='GET'||u.origin!==scope.origin||u.search||u.hash||r.headers.has('authorization'))return;
 if(r.mode==='navigate'&&(u.href===scope.href||u.href===index)){
  // Keep HTML and hashed assets on one release until an update is explicitly accepted.
  event.respondWith((async()=>{const cached=await (await caches.open(CACHE)).match(index);return cached||fetch(r,{cache:'no-store'})})());return;
 }
 if(!allowed.has(u.href))return;
 event.respondWith((async()=>{const cached=await (await caches.open(CACHE)).match(u.href);return cached||fetch(r)})());
});
