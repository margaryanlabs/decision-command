import test from "node:test";
import assert from "node:assert/strict";
import { publicPortfolioRiskPreview, publicScenarioStressPreview } from "../src/domain/veto-public-risk-desk.ts";
import { handleVetoPublicMcpRpc, VETO_PUBLIC_TOOLS } from "../src/domain/veto-public-mcp.ts";

const positions=[
  {symbol:"BTC",side:"LONG",entry:100,stop:95,positionUsd:1000,estimatedRoundTripCostPct:1},
  {symbol:"ETH",side:"SHORT",entry:200,stop:220,positionUsd:500,estimatedRoundTripCostPct:1},
];
const call=(name,args)=>handleVetoPublicMcpRpc({
  jsonrpc:"2.0",id:1,method:"tools/call",params:{name,arguments:args}
},async()=>{throw new Error("Risk tools must not call market loaders")});

test("read-only MCP catalog includes explicit portfolio and scenario tools",async()=>{
  const list=await handleVetoPublicMcpRpc({jsonrpc:"2.0",id:2,method:"tools/list"},async()=>null);
  const names=list.result.tools.map(t=>t.name);
  assert.equal(VETO_PUBLIC_TOOLS.length,10);
  assert.ok(names.includes("veto_portfolio_risk_preview"));
  assert.ok(names.includes("veto_scenario_stress_preview"));
  assert.ok(list.result.tools.every(t=>t.annotations.readOnlyHint));
  assert.ok(list.result.tools.every(t=>!/(execute|place_order)/i.test(t.name)));
});
test("portfolio shows gross vs net notional, combined stop risk, assumed costs and user limit",async()=>{
 const result=publicPortfolioRiskPreview({positions,accountEquityUsd:5000,maxAccountRiskPct:2.2});
 assert.equal(result.kind,"VETO_HYPOTHETICAL_PORTFOLIO_RISK");
 assert.equal(result.authorizesTrade,false);
 assert.equal(result.isLive,false);
 assert.equal(result.readsAccount,false);
 assert.equal(result.grossNotionalUsd,1500);
 assert.equal(result.signedDirectionalNotionalUsd,500);
 assert.equal(result.hypotheticalGrossSimultaneousStopLossUsd,100);
 assert.equal(result.hypotheticalSimultaneousStopLossWithCostsUsd,115);
 assert.equal(result.accountGrossStopRiskPct,2);
 assert.equal(result.accountStopRiskWithCostsPct,2.3);
 assert.equal(result.assessment,"USER_BUDGET_EXCEEDED");
 assert.equal(result.concentrationBySymbol[0].symbol,"BTC");
 assert.equal(result.concentrationBySymbol[0].shareOfGrossExposurePct,66.6667);
 assert.ok(result.warnings.includes("CORRELATIONS_LIQUIDITY_GAPS_FUNDING_LIQUIDATION_NOT_MODELED"));
});
test("absent costs stay unknown, never silently become cost-free result or pass",()=>{
 const result=publicPortfolioRiskPreview({
  positions:[positions[0],{...positions[1],estimatedRoundTripCostPct:undefined}],
  accountEquityUsd:5000,maxAccountRiskPct:5,
 });
 assert.equal(result.hypotheticalGrossSimultaneousStopLossUsd,100);
 assert.equal(result.hypotheticalSimultaneousStopLossWithCostsUsd,null);
 assert.equal(result.accountStopRiskWithCostsPct,null);
 assert.equal(result.allRoundTripCostsProvided,false);
 assert.equal(result.assessment,"REVIEW_REQUIRED");
 assert.ok(result.warnings.includes("BUDGET_CANNOT_BE_CERTIFIED_WITHOUT_COST_ESTIMATES"));
});
test("invalid or secret-bearing portfolio arguments fail closed",()=>{
 const base={positions,accountEquityUsd:5000};
 assert.equal(publicPortfolioRiskPreview({...base,apiKey:"no"}),null);
 assert.equal(publicPortfolioRiskPreview({positions:[]}),null);
 assert.equal(publicPortfolioRiskPreview({positions:Array(16).fill(positions[0])}),null);
 assert.equal(publicPortfolioRiskPreview({positions:[{...positions[0],stop:105}]}),null);
 assert.equal(publicPortfolioRiskPreview({positions:[{...positions[0],side:"BOGUS"}]}),null);
 assert.equal(publicPortfolioRiskPreview({positions:[{...positions[0],positionUsd:Infinity}]}),null);
 assert.equal(publicPortfolioRiskPreview({positions:[{...positions[0],estimatedRoundTripCostPct:-1}]}),null);
 assert.equal(publicPortfolioRiskPreview({positions:[{...positions[0],symbol:"bad symbol"}]}),null);
 assert.equal(publicPortfolioRiskPreview({positions:[{...positions[0],accessToken:"secret"}]}),null);
 assert.equal(publicPortfolioRiskPreview({positions,maxAccountRiskPct:1}),null);
 assert.equal(publicPortfolioRiskPreview({positions,accountEquityUsd:0}),null);
});
test("scenario table computes explicit SHORT shocks with cost and equity normalization",()=>{
 const result=publicScenarioStressPreview({
  side:"SHORT",entry:100,positionUsd:2000,shocksPct:[-10,0,10],
  accountEquityUsd:10000,estimatedRoundTripCostPct:0.5,
 });
 assert.equal(result.isPriceForecast,false);
 assert.equal(result.authorizesTrade,false);
 assert.deepEqual(result.scenarios.map(x=>x.scenarioPrice),[90,100,110]);
 assert.deepEqual(result.scenarios.map(x=>x.grossPnlUsd),[200,0,-200]);
 assert.deepEqual(result.scenarios.map(x=>x.netPnlWithAssumedCostsUsd),[190,-10,-210]);
 assert.deepEqual(result.scenarios.map(x=>x.grossPnlAsEquityPct),[2,0,-2]);
});
test("scenario unknown costs remain null; malformed shocks rejected",()=>{
 const trade={side:"LONG",entry:100,positionUsd:1000,shocksPct:[-50,0,50]};
 const result=publicScenarioStressPreview(trade);
 assert.deepEqual(result.scenarios.map(x=>x.grossPnlUsd),[-500,0,500]);
 assert.ok(result.scenarios.every(x=>x.netPnlWithAssumedCostsUsd===null));
 assert.equal(publicScenarioStressPreview({...trade,shocksPct:[-100]}),null);
 assert.equal(publicScenarioStressPreview({...trade,shocksPct:[0,0]}),null);
 assert.equal(publicScenarioStressPreview({...trade,shocksPct:[NaN]}),null);
 assert.equal(publicScenarioStressPreview({...trade,shocksPct:Array(13).fill(0)}),null);
 assert.equal(publicScenarioStressPreview({...trade,password:"not allowed"}),null);
 assert.equal(publicScenarioStressPreview({...trade,estimatedRoundTripCostPct:25}),null);
});
test("MCP JSON-RPC calls expose calculations, never an implicit market lookup",async()=>{
 const p=await call("veto_portfolio_risk_preview",{positions,accountEquityUsd:5000,maxAccountRiskPct:2.2});
 assert.equal(p.result.isError,false);
 const portfolio=JSON.parse(p.result.content[0].text);
 assert.equal(portfolio.hypotheticalSimultaneousStopLossWithCostsUsd,115);
 const s=await call("veto_scenario_stress_preview",{
  side:"LONG",entry:100,positionUsd:1000,shocksPct:[-5,5],estimatedRoundTripCostPct:1
 });
 assert.equal(s.result.isError,false);
 const scenario=JSON.parse(s.result.content[0].text);
 assert.deepEqual(scenario.scenarios.map(x=>x.netPnlWithAssumedCostsUsd),[-60,40]);
 const invalid=await call("veto_portfolio_risk_preview",{positions:[],accessToken:"oops"});
 assert.equal(invalid.error.code,-32602);
});
