import test from "node:test";
import assert from "node:assert/strict";
import {createHelixResearchGateway} from "../src/domain/veto-helix-research-gateway.mjs";
const A="11111111-1111-4111-8111-111111111111",B="22222222-2222-4222-8222-222222222222";
const request=(token="a",signal)=>new Request("https://example.invalid/research",{headers:{Authorization:"Bearer "+token},signal});
const page=owner=>({status:"READ",page:{schema:"HELIX_COMMAND_PAGE_V1",source:"LOCAL_SYNTHETIC_RESEARCH",ownerId:owner,observedAt:Date.now(),countScope:"CURRENT_PAGE_ONLY",consistentSnapshot:false,authenticationVerified:false,validatedProfitability:false,holdoutAccessGranted:false,paperAuthorized:false,liveAuthorized:false,items:[],nextCursor:null}});
const defaults={enabled:true,allowedOwners:[A,B],verifyUser:async r=>({id:r.headers.get("authorization")==="Bearer a"?A:B}),readPage:page};
const defer=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
const turn=()=>new Promise(r=>setImmediate(r));
test("global concurrency caps authentication and releases after actual settlement",async()=>{const d=defer(),g=createHelixResearchGateway({...defaults,protectionOptions:{maxConcurrent:1},verifyUser:()=>d.promise});const first=g(request());const busy=await g(request());assert.equal(busy.status,503);assert.equal((await busy.json()).code,"READ_CAPACITY");d.resolve({id:A});assert.equal((await first).status,200);assert.equal((await g(request())).status,200);});
test("timed-out verifier retains capacity and cannot reach data source after deadline",async()=>{const d=defer();let reads=0;const g=createHelixResearchGateway({...defaults,protectionOptions:{maxConcurrent:1,deadlineMs:20},verifyUser:()=>d.promise,readPage:o=>{reads++;return page(o);}});const first=await g(request());assert.equal(first.status,504);assert.equal((await first.json()).code,"READ_DEADLINE");assert.equal((await g(request())).status,503);d.resolve({id:A});await turn();assert.equal(reads,0);assert.equal((await g(request())).status,200);assert.equal(reads,1);});
test("owner window is isolated and rejects before source access",async()=>{let reads=0;const g=createHelixResearchGateway({...defaults,protectionOptions:{ownerBurst:1,ownerWindowMs:10000},readPage:o=>{reads++;return page(o);}});assert.equal((await g(request())).status,200);const limited=await g(request());assert.equal(limited.status,429);assert.ok(Number(limited.headers.get("retry-after"))>=1);assert.equal((await g(request("b"))).status,200);assert.equal(reads,2);});
test("client abort propagates to read source; slot held until read settles",async()=>{const d=defer(),entered=defer();const ctrl=new AbortController();let sourceSignal;const g=createHelixResearchGateway({...defaults,protectionOptions:{maxConcurrent:1},readPage:(o,opts)=>{sourceSignal=opts.signal;entered.resolve();return d.promise;}});const first=g(request("a",ctrl.signal));await entered.promise;ctrl.abort();assert.equal((await first).status,408);assert.equal(sourceSignal.aborted,true);assert.equal((await g(request())).status,503);d.resolve(page(A));await turn();assert.equal((await g(request())).status,200);});
test("source timeout signals abort and fails closed; late response not returned",async()=>{const d=defer();let s;const g=createHelixResearchGateway({...defaults,protectionOptions:{maxConcurrent:1,deadlineMs:20},readPage:(o,opts)=>{s=opts.signal;return d.promise;}});const response=await g(request());assert.equal(response.status,504);assert.equal(s.aborted,true);assert.equal(response.headers.get("cache-control"),"private, no-store");assert.equal((await g(request())).status,503);d.resolve(page(A));await turn();assert.equal((await g(request())).status,200);});

test("abort before deferred work starts never calls authentication or consumes owner budget",async()=>{
 let authCalls=0,reads=0;
 const g=createHelixResearchGateway({...defaults,protectionOptions:{maxConcurrent:1,ownerBurst:1},
   verifyUser:async()=>{authCalls++;return {id:A};},readPage:o=>{reads++;return page(o);}});
 const ctrl=new AbortController(),pending=g(request("a",ctrl.signal));
 ctrl.abort();
 const cancelled=await pending;
 assert.equal(cancelled.status,408);
 assert.equal((await cancelled.json()).code,"REQUEST_ABORTED");
 await turn();
 assert.equal(authCalls,0);assert.equal(reads,0);
 assert.equal((await g(request())).status,200);
 assert.equal(authCalls,1);assert.equal(reads,1);
});

test("synchronous source work past deadline cannot publish a successful response",async()=>{
 const g=createHelixResearchGateway({...defaults,protectionOptions:{deadlineMs:10},readPage:owner=>{
   const until=performance.now()+30;
   while(performance.now()<until){} // Model non-interruptible synchronous SQLite work.
   return page(owner);
 }});
 const response=await g(request());
 assert.equal(response.status,504);
 assert.equal((await response.json()).code,"READ_DEADLINE");
 assert.equal(response.headers.get("cache-control"),"private, no-store");
});
