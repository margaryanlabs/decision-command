import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {tradeRiskBudgetPreview} from "../src/domain/veto-trade-risk-preview.ts";
const read=(path)=>readFileSync(new URL(path,import.meta.url),"utf8");

test("V138 reverse risk sizing is deterministic and includes only assumed costs",()=>{
 const assumed=tradeRiskBudgetPreview({
   side:"LONG",entry:100,stop:95,accountEquityUsd:10000,
   riskBudgetPct:1,estimatedRoundTripCostPct:0.2,
 });
 assert.ok(assumed);
 assert.equal(assumed.authorizesTrade,false);
 assert.equal(assumed.isLive,false);
 assert.equal(assumed.requestedRiskBudgetUsd,100);
 assert.equal(assumed.costsIncluded,true);
 assert.ok(Math.abs(assumed.hypotheticalNotionalCeilingUsd-1923.08)<0.01);
 const withoutCosts=tradeRiskBudgetPreview({
   side:"LONG",entry:100,stop:95,accountEquityUsd:10000,riskBudgetPct:1,
 });
 assert.ok(withoutCosts);
 assert.equal(withoutCosts.costsIncluded,false);
 assert.equal(withoutCosts.hypotheticalNotionalCeilingUsd,2000);
 assert.ok(withoutCosts.hypotheticalNotionalCeilingUsd>assumed.hypotheticalNotionalCeilingUsd);
});
test("V138 rejects reversed or impossible conditional invalidations and unknown inputs",()=>{
 for(const invalid of [
   {side:"LONG",entry:100,stop:101,accountEquityUsd:10000,riskBudgetPct:1},
   {side:"SHORT",entry:100,stop:99,accountEquityUsd:10000,riskBudgetPct:1},
   {side:"LONG",entry:100,stop:95,accountEquityUsd:-5,riskBudgetPct:1},
   {side:"LONG",entry:100,stop:95,accountEquityUsd:10000,riskBudgetPct:0},
   {side:"LONG",entry:100,stop:95,accountEquityUsd:10000,riskBudgetPct:1,estimatedRoundTripCostPct:21},
   {side:"LONG",entry:100,stop:95,accountEquityUsd:10000,riskBudgetPct:1,service_role:"not-permitted"},
 ])assert.equal(tradeRiskBudgetPreview(invalid),null);
});
test("V138 chart risk UI has verified-source gates, real source-derived boundaries and no execution calls",()=>{
 const risk=read("../src/components/charts/veto-charts-v138-risk-budget.tsx");
 const hud=read("../src/components/charts/veto-charts-v137-chart-decision-hud.tsx");
 const domain=read("../src/domain/veto-charts-v125-decision-surface.ts");
 const css=read("../src/components/charts/veto-charts-v125-decision-surface.css");
 assert.match(risk,/sourceReady\?\(side==="ABOVE"\?above:side==="BELOW"&&!spot\?below:null\):null/);
 assert.match(risk,/estimate=inputsReady\?tradeRiskBudgetPreview/);
 assert.match(risk,/hasBounds&&validAmount\(capital\)&&validAmount\(riskPct\)/);
 assert.match(risk,/data-v138-risk-result/);
 assert.match(risk,/costsIncluded/);
 assert.match(risk,/sourceReady&&above/);
 assert.match(risk,/sourceReady&&below/);
 assert.match(risk,/data-v138-risk-capital/);
 assert.match(risk,/data-v138-risk-costs/);
 assert.match(hud,/buildV125DecisionSurface\(marketReady\?context:\{\.\.\.context,result:\{\.\.\.context.result,status:"STALE"\}\}\)/);
 assert.match(hud,/reviewableScenario\(s,key\)/);
 assert.match(risk,/reviewRiskNotionalCap\(spot,Number\(capital\)/);
 assert.match(risk,/sourceReady&&below&&!spot/);
 assert.match(hud,/VetoChartsV138RiskBudget key=\{context.symbol\+"\:"\+context.interval\}/);
 assert.match(hud,/sourceReady=\{valid\}/);
 assert.match(domain,/HISTORICAL_PAN/);
 assert.match(domain,/TWO_FUTURE_CONSECUTIVE_CLOSES/);
 assert.match(css,/\.v138-risk-budget/);
 assert.match(css,/@media\(max-width:380px\)/);
 assert.doesNotMatch(risk,/\.rpc\(|fetch\(|localStorage|submitOrder|placeOrder|service_role|exchangeOrder/);
});
