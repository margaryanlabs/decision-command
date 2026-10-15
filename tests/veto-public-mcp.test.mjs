import test from "node:test";
import assert from "node:assert/strict";
import { handleVetoPublicMcpRpc, VETO_PUBLIC_TOOLS } from "../src/domain/veto-public-mcp.ts";
const loader=async target=>target==="wire"?{
  schemaVersion:1,generatedAt:"2026-10-11T11:54:11Z",
  entries:[{id:"x",asOf:"2026-10-11T11:54:11Z",topic:"DATA",status:"OBSERVED_SNAPSHOT",titleRu:"Срез",titleEn:"Snapshot",bodyRu:"Только исторический",bodyEn:"Historical only",sourceLabel:"VETO",sourcePath:"/data",token:"SECRET_NOT_ALLOWED"}]
}:{schemaVersion:1,capturedAt:"2026-10-11T11:24:00Z",rows:[{component_id:"clickhouse",implementation_state:"LIVE",truth:"100 active rows",updated_at:"2026-10-11T11:24:00Z",privateKey:"HIDDEN"}]};
const rpc=(method,params={},id=1)=>({jsonrpc:"2.0",id,method,params});

test("initialize and tool catalog are read-only and have no trading commands",async()=>{
 const init=await handleVetoPublicMcpRpc(rpc("initialize"),loader);
 assert.equal(init.result.serverInfo.name,"veto-public-intelligence");
 const list=await handleVetoPublicMcpRpc(rpc("tools/list"),loader);
 assert.equal(list.result.tools.length,12);
 assert.ok(VETO_PUBLIC_TOOLS.every(t=>t.annotations.readOnlyHint===true));
 assert.doesNotMatch(JSON.stringify(list),/place_order|trade_execution|private_wallet/i);
});
test("wire returns historical editorial content without untrusted extra fields",async()=>{
 const response=await handleVetoPublicMcpRpc(rpc("tools/call",{name:"veto_public_briefings",arguments:{limit:1}}),loader);
 const packet=JSON.parse(response.result.content[0].text);
 assert.equal(packet.isLive,false);
 assert.equal(packet.entries.length,1);
 assert.doesNotMatch(JSON.stringify(packet),/SECRET_NOT_ALLOWED/);
});
test("snapshot remains explicitly historical and omits private keys",async()=>{
 const response=await handleVetoPublicMcpRpc(rpc("tools/call",{name:"veto_historical_data_archive"}),loader);
 const packet=JSON.parse(response.result.content[0].text);
 assert.equal(packet.isLive,false);assert.equal(packet.provesTradingReturns,false);
 assert.doesNotMatch(JSON.stringify(packet),/HIDDEN/);
});
test("invalid calls are denied, notifications are not given an ID",async()=>{
 assert.equal(await handleVetoPublicMcpRpc({jsonrpc:"2.0",method:"notifications/initialized"},loader),null);
 const fail=await handleVetoPublicMcpRpc(rpc("tools/call",{name:"veto_trade"}),loader);
 assert.equal(fail.error.code,-32602);
 const param=await handleVetoPublicMcpRpc(rpc("tools/call",{name:"veto_public_briefings",arguments:{limit:100}}),loader);
 assert.equal(param.error.code,-32602);
});

test("catalog gives crypto coverage without making live claims",async()=>{
 const response=await handleVetoPublicMcpRpc(rpc("tools/call",{name:"veto_supported_crypto_assets",arguments:{}}),loader);
 const result=JSON.parse(response.result.content[0].text);
 assert.equal(result.isLive,false);
 assert.equal(result.isCurrentMarketData,false);
 assert.ok(result.assets.some(a=>a.symbol==="BTC"));
 assert.ok(result.assets.every(a=>!a.currentDecisionVerified));
});
test("trade preview validates stop direction and computes linear hypothetical risk only",async()=>{
 const input={side:"LONG",entry:100,stop:95,target:110,positionUsd:1000,accountEquityUsd:2000,leverage:5,maxAccountRiskPct:1};
 const output=await handleVetoPublicMcpRpc(rpc("tools/call",{name:"veto_trade_risk_preview",arguments:input}),loader);
 const p=JSON.parse(output.result.content[0].text);
 assert.equal(p.authorizesTrade,false);
 assert.equal(p.isLive,false);
 assert.equal(p.estimatedStopLossUsd,50);
 assert.equal(p.potentialTargetProfitUsd,100);
 assert.equal(p.riskRewardRatio,2);
 assert.equal(p.accountRiskPct,2.5);
 assert.equal(p.assessment,"REVIEW_RISK_LIMIT_OR_MARGIN");
 assert.ok(p.warnings.includes("STATED_ACCOUNT_RISK_LIMIT_EXCEEDED"));
 assert.equal(p.liquidationPrice,null);
 const invalid=await handleVetoPublicMcpRpc(rpc("tools/call",{name:"veto_trade_risk_preview",arguments:{...input,stop:105}}),loader);
 assert.equal(invalid.error.code,-32602);
 const extra=await handleVetoPublicMcpRpc(rpc("tools/call",{name:"veto_trade_risk_preview",arguments:{...input,secret:"value"}}),loader);
 assert.equal(extra.error.code,-32602);
});
test("short risk preview and no unasked limit or equity assumption",async()=>{
 const o=await handleVetoPublicMcpRpc(rpc("tools/call",{name:"veto_trade_risk_preview",arguments:{side:"SHORT",entry:100,stop:103,positionUsd:1000}}),loader);
 const p=JSON.parse(o.result.content[0].text);
 assert.equal(p.estimatedStopLossUsd,30);
 assert.equal(p.accountRiskPct,null);
 assert.equal(p.riskRewardRatio,null);
 assert.equal(p.assessment,"REVIEW_REQUIRED");
 assert.ok(p.warnings.includes("ACCOUNT_EQUITY_NOT_PROVIDED"));
});

test("risk budget ceiling comes only from supplied equity, stop and risk budget",async()=>{
 const reply=await handleVetoPublicMcpRpc(rpc("tools/call",{name:"veto_risk_budget_preview",arguments:{
  side:"LONG",entry:100,stop:95,accountEquityUsd:5000,riskBudgetPct:1,
 }}),loader);
 const o=JSON.parse(reply.result.content[0].text);
 assert.equal(o.authorizesTrade,false);
 assert.equal(o.requestedRiskBudgetUsd,50);
 assert.equal(o.hypotheticalNotionalCeilingUsd,1000);
 assert.equal(o.isLive,false);
 const capped=await handleVetoPublicMcpRpc(rpc("tools/call",{name:"veto_risk_budget_preview",arguments:{
  side:"SHORT",entry:100,stop:103,accountEquityUsd:5000,riskBudgetPct:1,maxNotionalUsd:200,
 }}),loader);
 const p=JSON.parse(capped.result.content[0].text);
 assert.equal(p.hypotheticalNotionalCeilingUsd,200);
 assert.equal(p.maxNotionalApplied,true);
 const bad=await handleVetoPublicMcpRpc(rpc("tools/call",{name:"veto_risk_budget_preview",arguments:{
  side:"LONG",entry:100,stop:105,accountEquityUsd:5000,riskBudgetPct:1,
 }}),loader);
 assert.equal(bad.error.code,-32602);
 const badKey=await handleVetoPublicMcpRpc(rpc("tools/call",{name:"veto_risk_budget_preview",arguments:{
  side:"LONG",entry:100,stop:95,accountEquityUsd:5000,riskBudgetPct:1,credential:"dont"},
 }),loader);
 assert.equal(badKey.error.code,-32602);
});


test("optional round-trip cost assumption changes loss, net reward and limit warning without fake venue quote",async()=>{
 const input={side:"LONG",entry:100,stop:95,target:110,positionUsd:1000,accountEquityUsd:2000,maxAccountRiskPct:2.7,estimatedRoundTripCostPct:0.5};
 const o=await handleVetoPublicMcpRpc(rpc("tools/call",{name:"veto_trade_risk_preview",arguments:input}),loader);
 const row=JSON.parse(o.result.content[0].text);
 assert.equal(row.estimatedStopLossUsd,50);
 assert.equal(row.estimatedRoundTripCostUsd,5);
 assert.equal(row.estimatedTotalLossUsd,55);
 assert.equal(row.accountRiskPct,2.5);
 assert.equal(row.accountRiskIncludingCostsPct,2.75);
 assert.equal(row.estimatedNetTargetProfitUsd,95);
 assert.equal(row.netRiskRewardRatio,1.727);
 assert.ok(row.warnings.includes("STATED_ACCOUNT_RISK_LIMIT_EXCEEDED"));
 assert.ok(row.warnings.includes("ROUND_TRIP_COST_IS_USER_ASSUMPTION_NOT_VENUE_QUOTE"));
 const noAssumption=await handleVetoPublicMcpRpc(rpc("tools/call",{name:"veto_trade_risk_preview",arguments:{...input,estimatedRoundTripCostPct:undefined}}),loader);
 const without=JSON.parse(noAssumption.result.content[0].text);
 assert.equal(without.estimatedTotalLossUsd,null);
 assert.equal(without.accountRiskIncludingCostsPct,null);
 assert.ok(without.warnings.includes("ROUND_TRIP_COST_ASSUMPTION_NOT_PROVIDED"));
});
test("reverse sizing correctly reduces ceiling for explicit round-trip costs",async()=>{
 const o=await handleVetoPublicMcpRpc(rpc("tools/call",{name:"veto_risk_budget_preview",arguments:{
  side:"LONG",entry:100,stop:95,accountEquityUsd:5000,riskBudgetPct:1,estimatedRoundTripCostPct:1,
 }}),loader);
 const value=JSON.parse(o.result.content[0].text);
 assert.equal(value.costsIncluded,true);
 assert.equal(value.hypotheticalNotionalCeilingUsd,833.33);
 const fail=await handleVetoPublicMcpRpc(rpc("tools/call",{name:"veto_risk_budget_preview",arguments:{
  side:"LONG",entry:100,stop:95,accountEquityUsd:5000,riskBudgetPct:1,estimatedRoundTripCostPct:21,
 }}),loader);
 assert.equal(fail.error.code,-32602);
});

test("MCP returns a RECENT model observation only after independent server-side source and expiry validation",async()=>{
 const NOW=Date.parse("2026-10-14T15:00:10Z");
 const iso=d=>new Date(NOW+d).toISOString();
 const fixed={
  kind:"VETO_PUBLIC_READOUT_V1",requestedSymbol:"BTC",
  source:"VETO_PUBLIC_READ_MODELS",checkedAt:iso(-1000),
  sourceVerified:true,authorizesTrade:false,
  liveExchangeQuoteVerified:false,verifiedLiveTradeDecisionAvailable:false,
  heartbeat:{verified:true,observedAt:iso(-3000)},
  marketState:{verified:true,asOf:iso(-2000),label:"READY",qualityScore:95},
  marketSafety:{verified:true,asOf:iso(-2000),verdict:"CLEAN",safetyScore:90},
  publishedModelAdmissions:[{
    direction:"long",publishedAction:"WAIT",asOf:iso(-2000),expiresAt:iso(5000),
    modelVersion:"empirical-1",confidenceOfModelPct:55,evidenceCoveragePct:91,
    reasonCodes:["NO_EDGE"]
  }],
  privateKey:"SHOULD_NOT_ESCAPE",
 };
 let observedSymbol="";
 const fetchReadout=async (target,symbol)=>{
   assert.equal(target,"readout");observedSymbol=symbol;return fixed;
 };
 const call=()=>handleVetoPublicMcpRpc(rpc("tools/call",{
   name:"veto_public_model_readout",arguments:{symbol:"BTC"}
 }),fetchReadout,NOW);
 const result=await call();
 assert.equal(observedSymbol,"BTC");
 const packet=JSON.parse(result.result.content[0].text);
 assert.equal(packet.admissionReadiness,"RECENT");
 assert.equal(packet.admissionValidUntil,iso(5000));
 assert.equal(packet.admissionObservationCount,1);
 assert.equal(packet.publishedModelAdmissions[0].publishedAction,"WAIT");
 assert.equal(result.result.structuredContent.authorizesTrade,false);
 assert.equal(packet.liveExchangeQuoteVerified,false);
 assert.equal(result.result.isError,false);
 assert.notEqual(packet.privateKey,"SHOULD_NOT_ESCAPE","Upstream extras must not leak into MCP");
 const invalid=await handleVetoPublicMcpRpc(rpc("tools/call",{name:"veto_public_model_readout",arguments:{symbol:"../../secrets"}}),fetchReadout,NOW);
 assert.equal(invalid.error.code,-32602);
 const extra=await handleVetoPublicMcpRpc(rpc("tools/call",{name:"veto_public_model_readout",arguments:{symbol:"BTC",apiKey:"secret"}}),fetchReadout,NOW);
 assert.equal(extra.error.code,-32602);
 const unavailable=await handleVetoPublicMcpRpc(rpc("tools/call",{name:"veto_public_model_readout",arguments:{symbol:"ETH"}}),
  async()=>{throw Error("network down")},NOW);
 assert.equal(unavailable.result.isError,true);
 const packetDown=JSON.parse(unavailable.result.content[0].text);
 assert.equal(packetDown.admissionReadiness,"UNAVAILABLE");
 assert.equal(packetDown.authorizesTrade,false);
 assert.deepEqual(packetDown.publishedModelAdmissions,[]);
});
test("MCP downgrades no admission, missing safety, and expired source and HIDES all directional labels",async()=>{
 const NOW=Date.parse("2026-10-14T15:00:10Z");
 const iso=d=>new Date(NOW+d).toISOString();
 const fixed={
  kind:"VETO_PUBLIC_READOUT_V1",requestedSymbol:"BTC",source:"VETO_PUBLIC_READ_MODELS",
  checkedAt:iso(-1000),sourceVerified:true,
  heartbeat:{verified:true,observedAt:iso(-3000)},
  marketState:{verified:true,asOf:iso(-2000)},
  marketSafety:{verified:true,asOf:iso(-2000)},
  authorizesTrade:false,liveExchangeQuoteVerified:false,verifiedLiveTradeDecisionAvailable:false,
  publishedModelAdmissions:[{direction:"long",publishedAction:"ENTER_LONG",asOf:iso(-2000),expiresAt:iso(-100),
   modelVersion:"v1",confidenceOfModelPct:99,evidenceCoveragePct:95}],
 };
 const scenarios=[
  {raw:{...fixed,publishedModelAdmissions:[]},status:"NO_ADMISSION"},
  {raw:{...fixed,marketSafety:{verified:false,asOf:iso(-2000)}},status:"INSUFFICIENT"},
  {raw:fixed,status:"EXPIRED"},
  {raw:{...fixed,checkedAt:iso(-90000)},status:"EXPIRED"}
 ];
 for(const {raw,status} of scenarios) {
  const r=await handleVetoPublicMcpRpc(rpc("tools/call",{
    name:"veto_public_model_readout",arguments:{symbol:"BTC"}
  }),async()=>raw,NOW);
  const value=JSON.parse(r.result.content[0].text);
  assert.equal(value.admissionReadiness,status);
  assert.equal(value.admissionObservationCount,0);
  assert.deepEqual(value.publishedModelAdmissions,[]);
  assert.equal(value.authorizesTrade,false);
  assert.equal(r.result.isError,false);
 }
});
