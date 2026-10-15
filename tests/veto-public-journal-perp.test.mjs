import test from "node:test";
import assert from "node:assert/strict";
import {publicTradeJournalPreview,publicPerpetualRiskPreview} from "../src/domain/veto-public-journal-perp.ts";
import {handleVetoPublicMcpRpc,VETO_PUBLIC_TOOLS} from "../src/domain/veto-public-mcp.ts";

const rpc=(name,arguments_)=>handleVetoPublicMcpRpc({
  jsonrpc:"2.0",id:77,method:"tools/call",params:{name,arguments:arguments_}
},async()=>{throw new Error("Caller-supplied math must not query an upstream data provider")});

test("public MCP has ten non-executing, read-only tools",()=>{
  assert.equal(VETO_PUBLIC_TOOLS.length,12);
  assert.ok(VETO_PUBLIC_TOOLS.every(t=>t.annotations.readOnlyHint===true));
  assert.ok(VETO_PUBLIC_TOOLS.some(t=>t.name==="veto_trade_journal_preview"));
  assert.ok(VETO_PUBLIC_TOOLS.some(t=>t.name==="veto_perpetual_risk_preview"));
});
test("closed-trade journal computes descriptive statistics and close-to-close drawdown",()=>{
 const pnl=[100,-50,0,150,-100];
 const value=publicTradeJournalPreview({
  initialEquityUsd:1000,
  trades:pnl.map(netPnlUsd=>({netPnlUsd,initialRiskUsd:100}))
 });
 assert.equal(value.kind,"VETO_USER_SUPPLIED_CLOSED_TRADE_JOURNAL");
 assert.equal(value.tradeCount,5);
 assert.equal(value.wins,2);
 assert.equal(value.losses,2);
 assert.equal(value.breakevens,1);
 assert.equal(value.winRatePct,40);
 assert.equal(value.grossProfitUsd,250);
 assert.equal(value.grossLossMagnitudeUsd,150);
 assert.equal(value.netPnlUsd,100);
 assert.equal(value.expectancyUsdPerTrade,20);
 assert.equal(value.profitFactor,1.6667);
 assert.equal(value.averageRMultiple,0.2);
 assert.equal(value.closeToCloseMaxDrawdownPct,8.3333);
 assert.equal(value.closeToCloseEndingEquityUsd,1100);
 assert.deepEqual(value.closeToCloseEquityPathUsd,[1100,1050,1050,1200,1100]);
 assert.equal(value.establishesTradingEdge,false);
 assert.equal(value.readsAccount,false);
 assert.ok(value.warnings.includes("DRAWDOWN_CLOSE_TO_CLOSE_ONLY_OMITS_INTRATRADE_AND_OPEN_EQUITY"));
});
test("missing risk, zero loss and absent equity are explicitly unknown",()=>{
 const value=publicTradeJournalPreview({trades:[{netPnlUsd:30},{netPnlUsd:0}]});
 assert.equal(value.profitFactor,null);
 assert.equal(value.closeToCloseMaxDrawdownPct,null);
 assert.equal(value.averageRMultiple,null);
 assert.equal(value.winRatePct,50);
 assert.ok(value.warnings.includes("PROFIT_FACTOR_UNDEFINED_WITH_ZERO_GROSS_LOSS"));
 assert.ok(value.warnings.includes("AVERAGE_R_UNAVAILABLE_WITH_MISSING_INITIAL_RISK"));
 assert.ok(value.warnings.includes("SMALL_SAMPLE_LOW_CONFIDENCE"));
});
test("overdrawn hypothetical journal cannot output trustworthy drawdown",()=>{
 const value=publicTradeJournalPreview({initialEquityUsd:100,trades:[{netPnlUsd:-120}]});
 assert.equal(value.closeToCloseMaxDrawdownPct,null);
 assert.equal(value.closeToCloseEquityPathUsd,null);
 assert.ok(value.warnings.includes("DRAWDOWN_UNAVAILABLE_AFTER_NEGATIVE_MODELED_EQUITY"));
});
test("journal rejects malformed input, unauthorized identifiers, nonfinite, excessive arrays",()=>{
 for(const bad of [
  {trades:[]},
  {trades:Array(101).fill({netPnlUsd:1})},
  {trades:[{netPnlUsd:NaN}]},
  {trades:[{netPnlUsd:Infinity}]},
  {trades:[{netPnlUsd:42,apiKey:"secret"}]},
  {trades:[{netPnlUsd:1,initialRiskUsd:0}]},
  {trades:[{netPnlUsd:"100"}]},
  {trades:[{netPnlUsd:100}],accountId:"private"},
  {trades:[{netPnlUsd:100}],initialEquityUsd:-1},
 ]) assert.equal(publicTradeJournalPreview(bad),null);
});
test("linear perpetual models indicative margin, negative funding for a long and unknown liquidation",()=>{
 const p=publicPerpetualRiskPreview({
  side:"LONG",entry:100,stop:95,positionUsd:1000,leverage:10,
  marginMode:"ISOLATED",accountEquityUsd:5000,
  estimatedRoundTripCostPct:0.2,assumedFundingRatePctPerInterval:0.01,fundingIntervals:3,
 });
 assert.equal(p.kind,"VETO_HYPOTHETICAL_LINEAR_PERPETUAL_RISK");
 assert.equal(p.indicativeInitialMarginUsd,100);
 assert.equal(p.hypotheticalGrossStopLossUsd,50);
 assert.equal(p.grossStopLossAsMarginPct,50);
 assert.equal(p.hypotheticalGrossStopLossAsEquityPct,1);
 assert.equal(p.estimatedRoundTripCostUsd,2);
 assert.equal(p.estimatedFundingPnlUsd,-0.3);
 assert.equal(p.modeledStopPnlAfterAllAssumedCostsUsd,-52.3);
 assert.equal(p.liquidationPrice,null);
 assert.equal(p.authorizesTrade,false);
 assert.equal(p.execution,"DISABLED");
});
test("funding sign convention for short, stop margin caution and missing assumptions",()=>{
 const p=publicPerpetualRiskPreview({
  side:"SHORT",entry:100,stop:110,positionUsd:2000,leverage:20,
  marginMode:"CROSS",assumedFundingRatePctPerInterval:-0.02,fundingIntervals:2
 });
 assert.equal(p.estimatedFundingPnlUsd,-0.8);
 assert.equal(p.indicativeInitialMarginUsd,100);
 assert.equal(p.hypotheticalGrossStopLossUsd,200);
 assert.equal(p.modeledStopPnlAfterAllAssumedCostsUsd,null);
 assert.ok(p.warnings.includes("CROSS_MARGIN_CAN_USE_COLLATERAL_FROM_OTHER_POSITIONS"));
 assert.ok(p.warnings.includes("MODELED_STOP_LOSS_AT_OR_ABOVE_INDICATIVE_INITIAL_MARGIN"));
 assert.ok(p.warnings.includes("ROUND_TRIP_COST_UNKNOWN"));
});
test("perpetual preview rejects secrets, stop direction, leverage and partial funding inputs",()=>{
 const base={side:"LONG",entry:100,stop:95,positionUsd:1000,leverage:5};
 for(const bad of [
  {...base,stop:101},
  {...base,leverage:0},
  {...base,leverage:126},
  {...base,positionUsd:Infinity},
  {...base,assumedFundingRatePctPerInterval:0.01},
  {...base,fundingIntervals:3},
  {...base,estimatedRoundTripCostPct:25},
  {...base,marginMode:"SPECIAL"},
  {...base,secret:"forbidden"},
 ]) assert.equal(publicPerpetualRiskPreview(bad),null);
});
test("MCP calls match domain math; invalid request denied before any loader call",async()=>{
 const journal=await rpc("veto_trade_journal_preview",{trades:[{netPnlUsd:100},{netPnlUsd:-50}],initialEquityUsd:1000});
 assert.equal(journal.result.isError,false);
 assert.equal(JSON.parse(journal.result.content[0].text).expectancyUsdPerTrade,25);
 const perp=await rpc("veto_perpetual_risk_preview",{side:"SHORT",entry:100,stop:110,positionUsd:1000,leverage:2});
 assert.equal(perp.result.isError,false);
 assert.equal(JSON.parse(perp.result.content[0].text).liquidationPrice,null);
 const invalid=await rpc("veto_trade_journal_preview",{trades:[{netPnlUsd:1,accessKey:"x"}]});
 assert.equal(invalid.error.code,-32602);
});
