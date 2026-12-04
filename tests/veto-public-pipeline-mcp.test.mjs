import test from "node:test";
import assert from "node:assert/strict";
import { buildVetoPublicPipelineReadout, buildVetoMarketFallbackReadout } from "../src/domain/veto-public-pipeline-readout.ts";
import { parseVetoPublicChainEvidence } from "../src/domain/veto-decision-evidence-chain.ts";
import { handleVetoPublicMcpRpc, VETO_PUBLIC_TOOLS } from "../src/domain/veto-public-mcp.ts";

const NOW=Date.parse("2026-10-15T00:30:00Z");
const ago=s=>new Date(NOW-s*1000).toISOString();
const ASSETS=["BTC","ETH","SOL","BNB","XRP","DOGE","AVAX","LINK","SUI","AAVE"];
const STAGES=["orderbook","features","market","decision"];
test("Charts fallback preserves the failure and credits only a fresh market observation",()=>{
 const report={status:"READY",upstreamStatus:"CURRENT",markets:[{symbol:"BTC",markPx:100,priceObservedAt:NOW-2000}]};
 const packet=buildVetoMarketFallbackReadout(report,"PUBLIC_PIPELINE_HTTP_402",NOW,"BTC");
 assert.equal(packet.status,"PARTIAL");
 assert.equal(packet.reason,"PUBLIC_PIPELINE_HTTP_402");
 assert.equal(packet.currentAssets,0);
 assert.equal(packet.assets[0].stages.market.status,"LIVE");
 assert.equal(packet.assets[0].stages.decision.status,"MISSING");
 assert.equal(parseVetoPublicChainEvidence(packet,"BTC",NOW)?.observedStages,1);
 assert.equal(parseVetoPublicChainEvidence({...packet,status:"CURRENT"},"BTC",NOW),null);
 assert.equal(buildVetoMarketFallbackReadout({...report,upstreamStatus:"LAST_GOOD_UPSTREAM_UNAVAILABLE"},"outage",NOW,"BTC"),null);
 assert.equal(buildVetoMarketFallbackReadout(report,"outage",NOW+100_000,"BTC"),null);
});
function rows(){
 return ASSETS.flatMap(instrument_id=>STAGES.map(dataset=>({
   dataset,instrument_id,status:"LIVE",observed_at:ago(3),updated_at:ago(2),
   stale_after_seconds:30,
   private_api_key:"NEVER_EXPOSE_THIS",
 })));
}
const call=(symbol)=>({jsonrpc:"2.0",id:23,method:"tools/call",params:{
 name:"veto_public_pipeline_health",arguments:symbol?{symbol}:{},
}});
test("MCP advertises the twelfth source-backed read-only pipeline tool",()=>{
 const item=VETO_PUBLIC_TOOLS.find(x=>x.name==="veto_public_pipeline_health");
 assert.equal(VETO_PUBLIC_TOOLS.length,12);
 assert.equal(item?.annotations.readOnlyHint,true);
 assert.equal(item?.inputSchema.additionalProperties,false);
});
test("40 fresh public stage rows produce exactly 10/10 source-backed pipeline evaluations",()=>{
 const out=buildVetoPublicPipelineReadout(rows(),NOW);
 assert.equal(out?.status,"CURRENT");
 assert.equal(out?.inspectedAssets,10);
 assert.equal(out?.currentAssets,10);
 assert.equal(out?.assets[0].authorizesTrade,false);
 assert.equal(out?.assets[0].stages.orderbook.status,"LIVE");
 assert.equal(out?.assets[0].stages.decision.status,"LIVE");
 assert.equal(out?.authorizesTrade,false);
 assert.equal(out?.liveExchangeQuoteVerified,false);
 assert.doesNotMatch(JSON.stringify(out),/NEVER_EXPOSE_THIS/);
});
test("fresh BTC source cannot conceal LINK scoring that has stopped",()=>{
 const input=rows();
 const link=input.find(x=>x.dataset==="features"&&x.instrument_id==="LINK");
 link.observed_at=ago(65);
 const out=buildVetoPublicPipelineReadout(input,NOW);
 assert.equal(out?.status,"PARTIAL");
 assert.equal(out?.currentAssets,9);
 const linkState=out?.assets.find(x=>x.symbol==="LINK");
 assert.equal(linkState?.diagnosis,"SCORING_NOT_CURRENT");
 assert.equal(linkState?.stages.orderbook.status,"LIVE");
 assert.equal(linkState?.stages.features.status,"DEGRADED");
});
test("unknown, future, stale and incomplete health data cannot produce false GREEN",()=>{
 const sample=rows();
 const btc=sample.find(x=>x.dataset==="orderbook"&&x.instrument_id==="BTC");
 btc.updated_at=ago(30);
 const out=buildVetoPublicPipelineReadout(sample,NOW);
 assert.equal(out?.status,"PARTIAL");
 assert.equal(out?.currentAssets,9);
 assert.equal(out?.assets.find(x=>x.symbol==="BTC")?.diagnosis,"SOURCE_CHECKPOINT_NOT_CURRENT");
 const missing=buildVetoPublicPipelineReadout(sample.filter(x=>!(x.instrument_id==="BTC"&&x.dataset==="orderbook")),NOW);
 assert.equal(missing?.currentAssets,9);
 assert.equal(missing?.assets.find(x=>x.symbol==="BTC")?.stages.orderbook.status,"MISSING");
 const future=rows();
 future[0].updated_at=new Date(NOW+8000).toISOString();
 assert.equal(buildVetoPublicPipelineReadout(future,NOW)?.currentAssets,9);
 assert.equal(buildVetoPublicPipelineReadout([],NOW)?.currentAssets,0);
 assert.equal(buildVetoPublicPipelineReadout([{},...rows()],NOW),null);
 assert.equal(buildVetoPublicPipelineReadout([...rows(),rows()[0]],NOW),null);
});
test("MCP returns only actual public packet and never orders, with strict single-asset parameters",async()=>{
 const source=rows();
 const response=await handleVetoPublicMcpRpc(call("BTC"),async(target,symbol)=>{
   assert.equal(target,"pipeline");assert.equal(symbol,"BTC");
   return buildVetoPublicPipelineReadout(source,NOW,symbol);
 },NOW);
 assert.equal(response?.result?.isError,false);
 const packet=JSON.parse(response.result.content[0].text);
 assert.equal(packet.inspectedAssets,1);
 assert.equal(packet.assets[0].symbol,"BTC");
 assert.equal(packet.authorizesTrade,false);
 assert.doesNotMatch(JSON.stringify(packet),/NEVER_EXPOSE_THIS/);
 const invalid=await handleVetoPublicMcpRpc(call("../../.env"),async()=>{throw Error("should not call")},NOW);
 assert.equal(invalid?.error?.code,-32602);
 const extra=await handleVetoPublicMcpRpc({jsonrpc:"2.0",id:4,method:"tools/call",params:{
  name:"veto_public_pipeline_health",arguments:{apiKey:"secret"}
 }},async()=>null,NOW);
 assert.equal(extra?.error?.code,-32602);
 const lost=await handleVetoPublicMcpRpc(call(),async()=>{throw Error("no DB")},NOW);
 assert.equal(lost?.result?.isError,true);
 assert.equal(JSON.parse(lost.result.content[0].text).status,"UNAVAILABLE");
});
