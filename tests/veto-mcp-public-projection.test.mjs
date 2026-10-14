import test from "node:test";
import assert from "node:assert/strict";
import {projectVetoMcpModelReadout} from "../src/domain/veto-mcp-public-projection.ts";
import {handleVetoPublicMcpRpc} from "../src/domain/veto-public-mcp.ts";
const NOW=Date.parse("2026-10-14T15:30:00Z");
const at=ms=>new Date(NOW+ms).toISOString();
const raw=(patch={})=>({
  kind:"VETO_PUBLIC_READOUT_V1",source:"VETO_PUBLIC_READ_MODELS",requestedSymbol:"BTC",
  checkedAt:at(-1000),sourceVerified:true,status:"RECENT_PUBLIC_MODEL_EVIDENCE",
  authorizesTrade:false,liveExchangeQuoteVerified:false,verifiedLiveTradeDecisionAvailable:false,
  heartbeat:{observedAt:at(-3000),verified:true,secret:"EXCHANGE-HEARTBEAT-SECRET"},
  marketState:{asOf:at(-2000),verified:true,label:"READY",qualityScore:91,privateAccount:"DO-NOT-SEND"},
  marketSafety:{asOf:at(-2000),verified:true,verdict:"CLEAN",safetyScore:88,privateUser:"WALLET"},
  publishedModelAdmissions:[{direction:"long",publishedAction:"WAIT",asOf:at(-2000),expiresAt:at(7000),
    modelVersion:"empirical-1",confidenceOfModelPct:53,evidenceCoveragePct:89,
    privateToken:"LIVE_PRIVATE_PNL",reasonCodes:["NO_EDGE"]}],
  privateKey:"PRIVATE-ROOT",
  ...patch,
});
const rpc=()=>({jsonrpc:"2.0",id:1,method:"tools/call",params:{
  name:"veto_public_model_readout",arguments:{symbol:"BTC"}
}});
test("model observation requires independent source freshness and has bounded expiry",()=>{
 const p=projectVetoMcpModelReadout(raw(),NOW,"BTC");
 assert.equal(p.sourceVerified,true);
 assert.equal(p.admissionReadiness,"RECENT");
 assert.equal(p.admissionObservationCount,1);
 assert.equal(p.admissionValidUntil,at(7000));
 assert.equal(p.publishedModelAdmissions[0].publishedAction,"WAIT");
 assert.equal(p.publishedModelAdmissions[0].confidenceOfModelPct,53);
 assert.equal(p.authorizesTrade,false);
 assert.equal(p.liveExchangeQuoteVerified,false);
 assert.equal(p.verifiedLiveTradeDecisionAvailable,false);
 assert.equal(p.publishedModelAdmissions[0].suppressedDirectionalAction,false);
});
test("private fields in upstream and every nested source MUST be deleted rather than copied",()=>{
 const p=projectVetoMcpModelReadout(raw(),NOW,"BTC");
 const serialized=JSON.stringify(p);
 assert.doesNotMatch(serialized,/PRIVATE-ROOT|EXCHANGE-HEARTBEAT-SECRET|DO-NOT-SEND|WALLET|LIVE_PRIVATE_PNL/);
 for(const key of ["privateKey","privateToken","privateAccount","privateUser"])assert.doesNotMatch(serialized,new RegExp(key));
});
test("no actual published model observation is distinguishable from a broken source",()=>{
 const p=projectVetoMcpModelReadout(raw({publishedModelAdmissions:[]}),NOW,"BTC");
 assert.equal(p.admissionReadiness,"NO_ADMISSION");
 assert.equal(p.sourceVerified,true);
 assert.equal(p.admissionObservationCount,0);
 assert.deepEqual(p.publishedModelAdmissions,[]);
 assert.equal(p.status,"NO_ADMISSION");
});
test("stale or invalid actions are hidden at the MCP layer, including suppressed ENTER",()=>{
 const scenarios=[
  {raw:raw({publishedModelAdmissions:[{direction:"long",publishedAction:null,
    asOf:at(-2000),expiresAt:at(5000),suppressedDirectionalAction:true}]}),status:"NO_ADMISSION"},
  {raw:raw({publishedModelAdmissions:[{direction:"long",publishedAction:"ENTER_LONG",
    asOf:at(-2000),expiresAt:at(-10),modelVersion:"v1",confidenceOfModelPct:80,evidenceCoveragePct:85}]}),status:"EXPIRED"},
  {raw:raw({sourceVerified:false}),status:"INSUFFICIENT"},
  {raw:raw({heartbeat:{verified:false,observedAt:at(-3000)}}),status:"INSUFFICIENT"},
  {raw:raw({checkedAt:at(-30000-1)}),status:"EXPIRED"}
 ];
 for(const {raw:packet,status} of scenarios){
  const p=projectVetoMcpModelReadout(packet,NOW,"BTC");
  assert.equal(p.admissionReadiness,status);
  assert.deepEqual(p.publishedModelAdmissions,[]);
  assert.equal(p.admissionObservationCount,0);
  assert.equal(p.authorizesTrade,false);
  if(status!=="NO_ADMISSION")assert.equal(p.sourceVerified,false);
 }
});
test("invalid source name, wrong asset, order/quote authority or malformed timestamp is rejected",()=>{
 for(const patch of [
  {source:"SOMEONE_ELSE"},
  {requestedSymbol:"ETH"},
  {authorizesTrade:true},
  {liveExchangeQuoteVerified:true},
  {verifiedLiveTradeDecisionAvailable:true},
  {checkedAt:"tomorrow"}
 ]) assert.equal(projectVetoMcpModelReadout(raw(patch),NOW,"BTC"),null);
});
test("RPC response uses exact projected packet and never upstream private keys",async()=>{
 const r=await handleVetoPublicMcpRpc(rpc(),async()=>raw(),NOW);
 assert.equal(r.result.isError,false);
 const p=JSON.parse(r.result.content[0].text);
 assert.equal(p.admissionReadiness,"RECENT");
 assert.doesNotMatch(JSON.stringify(r),/PRIVATE-ROOT|LIVE_PRIVATE_PNL/);
 const stale=await handleVetoPublicMcpRpc(rpc(),async()=>raw({sourceVerified:false}),NOW);
 const bad=JSON.parse(stale.result.content[0].text);
 assert.equal(bad.admissionReadiness,"INSUFFICIENT");
 assert.equal(bad.publishedModelAdmissions.length,0);
});

test("stale source never exposes seemingly current market state or safety explanation",()=>{
 const dirty=raw({
   sourceVerified:false,
   marketState:{asOf:at(-2000),verified:true,label:"READY",qualityScore:99,qualityStatus:"GOOD"},
   marketSafety:{asOf:at(-2000),verified:true,verdict:"CLEAN",safetyScore:99,
     reasonCodes:["FRESH_LOOKING_REASON"],reevaluateWhen:["REVIEW_NOW"]},
 });
 const result=projectVetoMcpModelReadout(dirty,NOW,"BTC");
 assert.equal(result.admissionReadiness,"INSUFFICIENT");
 assert.equal(result.sourceVerified,false);
 assert.equal(result.marketState.verified,false);
 assert.equal(result.marketState.label,null);
 assert.equal(result.marketState.qualityScore,null);
 assert.equal(result.marketState.qualityStatus,null);
 assert.equal(result.marketSafety.verified,false);
 assert.equal(result.marketSafety.verdict,null);
 assert.equal(result.marketSafety.safetyScore,null);
 assert.deepEqual(result.marketSafety.reasonCodes,[]);
 assert.deepEqual(result.marketSafety.reevaluateWhen,[]);
 assert.deepEqual(result.publishedModelAdmissions,[]);
});
test("no current admission still permits trusted public source context",()=>{
 const result=projectVetoMcpModelReadout(raw({publishedModelAdmissions:[]}),NOW,"BTC");
 assert.equal(result.admissionReadiness,"NO_ADMISSION");
 assert.equal(result.sourceVerified,true);
 assert.equal(result.heartbeat.verified,true);
 assert.equal(result.marketState.label,"READY");
 assert.equal(result.marketSafety.verdict,"CLEAN");
 assert.deepEqual(result.publishedModelAdmissions,[]);
});

test("slow async upstream source is judged against response-time clock, not request start",async(t)=>{
 let now=NOW;
 t.mock.method(Date,"now",()=>now);
 const packet=await handleVetoPublicMcpRpc(rpc(),async()=>{
   now=NOW+4000;
   return raw({
     checkedAt:at(3000),
     heartbeat:{observedAt:at(1500),verified:true},
     marketState:{asOf:at(2500),verified:true,label:"READY",qualityScore:92},
     marketSafety:{asOf:at(2500),verified:true,verdict:"CLEAN",safetyScore:87},
     publishedModelAdmissions:[{
       direction:"long",publishedAction:"WAIT",asOf:at(3000),expiresAt:at(12000),
       modelVersion:"empirical-late-source",confidenceOfModelPct:53,evidenceCoveragePct:89
     }]
   });
 });
 assert.equal(packet.result.isError,false);
 const publicPacket=JSON.parse(packet.result.content[0].text);
 assert.equal(publicPacket.admissionReadiness,"RECENT");
 assert.equal(publicPacket.admissionObservationCount,1);
 assert.equal(publicPacket.marketState.label,"READY");
 assert.equal(publicPacket.sourceVerified,true);
 assert.equal(publicPacket.authorizesTrade,false);
});
test("explicit injected fixture clocks remain deterministic after async read",async()=>{
 const p=await handleVetoPublicMcpRpc(rpc(),async()=>raw(),NOW);
 assert.equal(p.result.structuredContent.admissionReadiness,"RECENT");
});
