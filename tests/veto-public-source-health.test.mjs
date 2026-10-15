import test from "node:test";
import assert from "node:assert/strict";
import { summarizePublicMarketHealth } from "../src/domain/veto-public-source-health.ts";
import { handleVetoPublicMcpRpc, VETO_PUBLIC_TOOLS } from "../src/domain/veto-public-mcp.ts";

const NOW=Date.parse("2026-10-12T14:00:30.000Z");
const iso=(shift=0)=>new Date(NOW+shift).toISOString();
const state=(symbol,market_state="WAIT",diff=-4_000,quality="GOOD",score=91)=>({
  symbol,event_ts:iso(diff),market_state,data_quality_status:quality,data_quality_score:score,
});
const sample=()=>({
  heartbeats:[{heartbeat_at:iso(-5_000),status:"HEALTHY",last_market_event_at:iso(-7_000),last_signal_at:iso(-8_000)}],
  states:[state("BTC"),state("ETH","OBSERVE",-7_000),state("SOL","NO_DATA",-2_000,"INVALID",0)],
});
const rpc=(method,params={})=>({jsonrpc:"2.0",id:7,method,params});

test("market state health is independent of trade authority and exchange price freshness",()=>{
  const result=summarizePublicMarketHealth(sample(),NOW);
  assert.equal(result?.runtime.isHeartbeatVerified,true);
  assert.equal(result?.coverage.configuredAssets,10);
  assert.equal(result?.coverage.recentMarketStates,2);
  assert.equal(result?.coverage.observedNoData,1);
  assert.equal(result?.coverage.status,"PARTIAL");
  assert.equal(result?.isTradingSignal,false);
  assert.equal(result?.authorizesTrade,false);
  assert.equal(result?.assets.find(a=>a.symbol==="BTC")?.marketState,"WAIT");
  assert.equal(result?.assets.find(a=>a.symbol==="SOL")?.freshness,"OBSERVED_NO_DATA");
  assert.equal(result?.assets.find(a=>a.symbol==="SOL")?.isCurrentMarketStateVerified,false);
  assert.equal(result?.assets.find(a=>a.symbol==="BNB")?.reason,"NO_PUBLISHED_STATE");
  assert.ok(result?.assets.every(a=>!a.isExchangeQuoteVerified&&!a.isTradeAdmission));
});
test("stale heartbeat invalidates recent states without inventing live signal",()=>{
  const data=sample();
  data.heartbeats[0].heartbeat_at=iso(-50_000);
  const result=summarizePublicMarketHealth(data,NOW);
  assert.equal(result?.coverage.recentMarketStates,0);
  assert.equal(result?.coverage.status,"UNAVAILABLE");
  assert.equal(result?.assets.find(a=>a.symbol==="BTC")?.marketState,null);
  assert.equal(result?.assets.find(a=>a.symbol==="BTC")?.reason,"WORKER_NOT_VERIFIED");
});
test("future, stale, malformed and invalid-quality states cannot pass health checks",()=>{
  const data=sample();
  data.states=[state("BTC","READY",2_000),state("ETH","WAIT",-30_000),state("SOL","READY",-2_000,"INVALID",80),state("BNB","READY",-2_000,"GOOD",101)];
  const result=summarizePublicMarketHealth(data,NOW);
  assert.equal(result?.coverage.recentMarketStates,0);
  for (const asset of result?.assets.slice(0,4)??[]) assert.equal(asset.isCurrentMarketStateVerified,false);
  assert.equal(summarizePublicMarketHealth({heartbeats:"bad",states:[]},NOW),null);
  assert.equal(summarizePublicMarketHealth({},NOW),null);
});
test("MCP tool list, read-only call, no arg policy and failed upstream",async()=>{
  const list=await handleVetoPublicMcpRpc(rpc("tools/list"),async()=>null,NOW);
  assert.ok(list?.result && typeof list.result==="object");
  assert.equal(VETO_PUBLIC_TOOLS.length,12);
  assert.ok(VETO_PUBLIC_TOOLS.every(t=>t.annotations.readOnlyHint===true));
  const healthy=await handleVetoPublicMcpRpc(rpc("tools/call",{name:"veto_public_market_state_health",arguments:{}}),
    async target=>target==="health"?sample():null,NOW);
  const value=JSON.parse(healthy?.result.content[0].text);
  assert.equal(value.coverage.recentMarketStates,2);
  assert.equal(value.checkedAt,iso());
  const unexpected=await handleVetoPublicMcpRpc(rpc("tools/call",{name:"veto_public_market_state_health",arguments:{apikey:"bad"}}),async()=>sample(),NOW);
  assert.equal(unexpected?.error.code,-32602);
  const unavailable=await handleVetoPublicMcpRpc(rpc("tools/call",{name:"veto_public_market_state_health",arguments:{}}),
    async()=>{throw Error("database offline")},NOW);
  assert.equal(unavailable?.result.isError,true);
  const message=JSON.parse(unavailable?.result.content[0].text);
  assert.equal(message.status,"UNAVAILABLE");
  assert.equal(message.authorizesTrade,false);
});
