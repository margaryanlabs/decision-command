import {test} from "node:test";
import assert from "node:assert/strict";
import {toggleWatch,spotHandoff,selectRows,sourceFreshness,projectContext,readEye,eyeSourceRequestState,eyeContextFreshness} from "./src/eye-mobile.mjs";
test("watchlist accepts only supported mobile symbols",()=>{const a=["BTC"];assert.equal(toggleWatch(a,"XAU"),a);assert.deepEqual(toggleWatch(a,"BTC"),[]);assert.deepEqual(toggleWatch(a,"ETH"),["BTC","ETH"])});
test("spot handoff is explicit and bounded",()=>{assert.equal(spotHandoff("SOL"),"SOLUSDT");assert.equal(spotHandoff("HYPE"),null)});
test("search and watch filters preserve source rows",()=>{const r={markets:[{symbol:"BTC"},{symbol:"ETH"},{symbol:"SOL"}]};assert.deepEqual(selectRows(r," eth ",["ETH"]),[{symbol:"ETH"}]);assert.equal(selectRows(r,"BTC",["SOL"]).length,0)});
test("unavailable and cached never labeled fresh",()=>{const r={status:"READY",observedAt:1000000};assert.equal(sourceFreshness(r,"ready",1000100),"recent");assert.equal(sourceFreshness(r,"ready",1200000),"stale");assert.equal(sourceFreshness(r,"error",1000100),"unavailable");assert.equal(sourceFreshness({...r,status:"UNAVAILABLE"},"ready",1000100),"unavailable");assert.equal(sourceFreshness({...r,status:"PARTIAL",upstreamStatus:"LAST_GOOD_UPSTREAM_UNAVAILABLE"},"ready",1000100),"cached")});
test("context projection retains metadata only",()=>{const r={asOf:1000,news:[{title:"sample"}],social:["sample"],sentiment:42,sourceReceipts:[{id:"GDELT",status:"READY",checkedAt:900,acceptedCount:1,licensing:"REVIEW_REQUIRED"}]};const p=projectContext(r,x=>x,1100);assert.deepEqual(Object.keys(p),["asOf","receipts"]);assert.equal(p.receipts[0].licensing,"REVIEW_REQUIRED");assert.equal(projectContext({...r,asOf:999999},x=>x,1100),null);assert.equal(projectContext(r,()=>[],1100),null)});
test("public transport uses fixed routes and no credentials",async()=>{const result=await readEye("market",async(url,o)=>{assert.equal(url,"https://vetointelligence.com/api/eye-lite-market?symbol=ETH");assert.equal(o.credentials,"omit");assert.equal(o.redirect,"error");assert.equal(o.method,"GET");return {status:200,json:async()=>({ok:true})}},x=>x,undefined,"ETH");assert.deepEqual(result,{ok:true});assert.equal(await readEye("other",()=>assert.fail(),x=>x),null)});
test("bad HTTP and parser failures are unavailable",async()=>{assert.equal(await readEye("context",async()=>({status:503}),x=>x),null);assert.equal(await readEye("context",async()=>({status:200,json:async()=>({})}),()=>{throw Error("invalid")}),null)});

test('independent source settlement preserves successful result on partial deadline',()=>{
 let s=eyeSourceRequestState(null,'start');s=eyeSourceRequestState(s,{kind:'market',state:'ready'});assert.deepEqual(s,{market:'ready',context:'loading'});s=eyeSourceRequestState(s,'timeout');assert.deepEqual(s,{market:'ready',context:'timeout'});assert.equal(eyeSourceRequestState(s,{kind:'context',state:'ready'}),s);
 assert.deepEqual(eyeSourceRequestState(eyeSourceRequestState(null,'start'),'cancelled'),{market:'cancelled',context:'cancelled'});
});
test('retained and future context is not fresh after failed refresh',()=>{
 const c={asOf:1000000};assert.equal(eyeContextFreshness(c,'ready',1000100),'recent');assert.equal(eyeContextFreshness(c,'ready',1360001),'stale');assert.equal(eyeContextFreshness(c,'error',1000100),'retained');assert.equal(eyeContextFreshness(c,'ready',999999),'unavailable');assert.equal(eyeContextFreshness(null,'timeout',1000100),'timeout');assert.equal(sourceFreshness({status:'READY',observedAt:1000000},'timeout',1000100),'retained');
});
test('aborted transport never decodes late response',async()=>{
 const signal={aborted:false};let decoded=false;
 const r=await readEye('market',async()=>({status:200,json:async()=>{signal.aborted=true;return {ok:true}}}),()=>{decoded=true},signal,'BTC');assert.equal(r,null);assert.equal(decoded,false);
});
