import test from "node:test";
import assert from "node:assert/strict";
import {buildVetoPublicReadout} from "../src/domain/veto-public-readout.ts";
import {projectVetoPublicAssetEvidence} from "../src/domain/veto-mcp-public-asset-evidence.ts";
import {handleVetoPublicMcpRpc,VETO_PUBLIC_TOOLS} from "../src/domain/veto-public-mcp.ts";

const NOW=Date.parse("2026-10-14T15:30:30Z");
const at=(diff=0)=>new Date(NOW+diff).toISOString();
function upstream(overrides={}){
 const packet=buildVetoPublicReadout("BTC",{
  heartbeats:[{status:"HEALTHY",heartbeat_at:at(-2500),secret:"HIDDEN_PRIVATE_KEY"}],
  states:[{symbol:"BTC",event_ts:at(-2400),market_state:"READY",data_quality_status:"GOOD",data_quality_score:92}],
  safety:[{symbol:"BTC",event_ts:at(-2200),verdict:"CLEAN",safety_score:87,privateKey:"NEVER_LEAK"}],
  admissions:[{symbol:"BTC",direction:"long",event_ts:at(-2100),expires_at:at(7000),
    action:"WAIT",confidence:0.52,evidence_coverage:86,score:77,model_version:"empirical-1",hard_vetoes:["NO_EDGE"],review_reasons:[]}],
 },NOW);
 if(!packet)throw Error("missing fixture");
 return {...packet,...overrides};
}
const rpc=(name,args)=>({jsonrpc:"2.0",id:1,method:"tools/call",params:{name,arguments:args}});

test("public per-asset MCP tool is read-only, bounded to actual configured symbols",()=>{
 const definition=VETO_PUBLIC_TOOLS.find(t=>t.name==="veto_public_asset_evidence");
 assert.ok(definition);
 assert.equal(definition.annotations.readOnlyHint,true);
 assert.equal(definition.inputSchema.additionalProperties,false);
 assert.ok(definition.inputSchema.properties.symbol.enum.includes("BTC"));
 assert.equal(VETO_PUBLIC_TOOLS.length,11);
});
test("source-verified BTC evidence is preserved as model observation only, not trading permission",async()=>{
 const loaded=[];
 const result=await handleVetoPublicMcpRpc(rpc("veto_public_asset_evidence",{symbol:"BTC"}),
  async(target,symbol)=>{loaded.push([target,symbol]);return upstream()},NOW);
 assert.deepEqual(loaded,[["asset_evidence","BTC"]]);
 assert.equal(result.result.isError,false);
 const packet=JSON.parse(result.result.content[0].text);
 assert.equal(packet.kind,"VETO_MCP_PUBLIC_ASSET_EVIDENCE_V1");
 assert.equal(packet.status,"RECENT_PUBLIC_MODEL_EVIDENCE");
 assert.equal(packet.sourceVerified,true);
 assert.equal(packet.heartbeat.verified,true);
 assert.equal(packet.marketState.label,"READY");
 assert.equal(packet.marketSafety.verdict,"CLEAN");
 assert.equal(packet.publishedModelObservations[0].publishedModelAction,"WAIT");
 assert.equal(packet.publishedModelObservations[0].modelConfidencePct,52);
 assert.equal(packet.isLiveExchangePrice,false);
 assert.equal(packet.isOrderAdmission,false);
 assert.equal(packet.authorizesTrade,false);
 assert.doesNotMatch(JSON.stringify(packet),/HIDDEN_PRIVATE_KEY|NEVER_LEAK/);
});
test("stale, forged, future, unauthorized source packets are rejected or degraded",()=>{
 for(const invalid of [
  {checkedAt:at(-35_000)},
  {checkedAt:at(35_000)},
  {source:"UNTRUSTED_THIRD_PARTY"},
  {requestedSymbol:"ETH"},
  {authorizesTrade:true},
  {liveExchangeQuoteVerified:true},
  {verifiedLiveTradeDecisionAvailable:true},
 ]){
  assert.equal(projectVetoPublicAssetEvidence("BTC",upstream(invalid),NOW),null);
 }
 const stale=upstream({heartbeat:{observedAt:at(-120_000),verified:true}});
 const packet=projectVetoPublicAssetEvidence("BTC",stale,NOW);
 assert.equal(packet.sourceVerified,false);
 assert.equal(packet.marketSafety.verdict,null);
 assert.equal(packet.publishedModelObservations.length,0);
 assert.equal(packet.reason,"WORKER_HEARTBEAT_UNVERIFIED");
});
test("upstream evidence missing safety never promotes model action",()=>{
 const data=upstream({
  sourceVerified:false,
  status:"INSUFFICIENT_VERIFIED_EVIDENCE",
  marketSafety:{asOf:at(-60_000),verified:false,verdict:null,safetyScore:null}
 });
 const p=projectVetoPublicAssetEvidence("BTC",data,NOW);
 assert.equal(p.sourceVerified,false);
 assert.equal(p.publishedModelObservations.length,0);
 assert.equal(p.status,"INSUFFICIENT_VERIFIED_EVIDENCE");
});
test("invalid symbol / unexpected secret fields never call loader",async()=>{
 let calls=0;
 const load=async()=>{calls++;return upstream();};
 for(const args of [{symbol:"../../admin"},{symbol:"btc"},{symbol:"BTC",token:"SECRET"},{},[]]){
  const result=await handleVetoPublicMcpRpc(rpc("veto_public_asset_evidence",args),load,NOW);
  assert.equal(result.error.code,-32602);
 }
 assert.equal(calls,0);
});
test("unavailable upstream results become explicitly unavailable, never success",async()=>{
 const res=await handleVetoPublicMcpRpc(rpc("veto_public_asset_evidence",{symbol:"BTC"}),
  async()=>{throw Error("POSTGREST_UNAVAILABLE")},NOW);
 assert.equal(res.result.isError,true);
 const packet=JSON.parse(res.result.content[0].text);
 assert.equal(packet.status,"UNAVAILABLE");
 assert.equal(packet.authorizesTrade,false);
});
test("mismatched or untrusted admission action never becomes executable advice",()=>{
 const raw=upstream();
 raw.publishedModelAdmissions=[{
  direction:"long",publishedAction:"ENTER_SHORT",asOf:at(-1000),expiresAt:at(7000),
  confidenceOfModelPct:75,evidenceCoveragePct:90,modelVersion:"fake",
  reasonCodes:["FAKE_ACCESS"],
 }];
 const p=projectVetoPublicAssetEvidence("BTC",raw,NOW);
 assert.equal(p.sourceVerified,true);
 assert.equal(p.publishedModelObservations.length,0);
 assert.equal(p.authorizesTrade,false);
});
