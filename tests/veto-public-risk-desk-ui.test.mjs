import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {publicPortfolioRiskPreview,publicScenarioStressPreview} from "../src/domain/veto-public-risk-desk.ts";
import {publicTradeJournalPreview} from "../src/domain/veto-public-journal-perp.ts";

const route=readFileSync(new URL("../src/routes/risk-check.tsx",import.meta.url),"utf8");
const panel=readFileSync(new URL("../src/components/public/veto-risk-desk-extras.tsx",import.meta.url),"utf8");
const plugin=readFileSync(new URL("../src/routes/plugin.tsx",import.meta.url),"utf8");

test("the existing public risk-check route includes all three local analytical panels",()=>{
 assert.match(route,/VetoRiskDeskExtras/);
 assert.match(route,/<VetoRiskDeskExtras\s*\/>/);
 assert.match(route,/href="#decision-desk"/);
 assert.match(plugin,/Open free Decision Desk/);
 assert.match(panel,/ScenarioPanel\/>/);
 assert.match(panel,/PortfolioPanel\/>/);
 assert.match(panel,/JournalPanel\/>/);
 assert.match(panel,/role="tablist"/);
 assert.match(panel,/role="tabpanel"/);
});
test("interactive risk desk uses the exact public MCP deterministic computation modules",()=>{
 assert.match(panel,/from "@\/domain\/veto-public-risk-desk"/);
 assert.match(panel,/from "@\/domain\/veto-public-journal-perp"/);
 assert.doesNotMatch(panel,/\bfetch\s*\(|\blocalStorage\b|\bsessionStorage\b|\bsetInterval\s*\(/);
 assert.doesNotMatch(panel,/placeOrder|executeTrade|submitOrder|privateKey|apiKey/);
});
test("fictional visual input scenarios map to deterministic engine metrics",()=>{
 const example=publicScenarioStressPreview({
  side:"LONG",entry:70000,positionUsd:1000,
  shocksPct:[-20,-10,-5,0,5,10,20],accountEquityUsd:5000,
  estimatedRoundTripCostPct:0.2
 });
 assert.ok(example);
 assert.equal(example.scenarios.length,7);
 assert.equal(example.scenarios[3].grossPnlUsd,0);
 assert.equal(example.scenarios[3].netPnlWithAssumedCostsUsd,-2);
 assert.equal(example.scenarios[0].netPnlWithAssumedCostsUsd,-202);
 assert.equal(example.isPriceForecast,false);

 const portfolio=publicPortfolioRiskPreview({
  positions:[
   {symbol:"BTC",side:"LONG",entry:70000,stop:68000,positionUsd:1000,estimatedRoundTripCostPct:0.2},
   {symbol:"ETH",side:"LONG",entry:3000,stop:2850,positionUsd:800,estimatedRoundTripCostPct:0.2}
  ],accountEquityUsd:5000,maxAccountRiskPct:2
 });
 assert.ok(portfolio);
 assert.equal(portfolio.grossNotionalUsd,1800);
 assert.equal(portfolio.hypotheticalSimultaneousStopLossWithCostsUsd,72.17);
 assert.equal(portfolio.assessment,"REVIEW_REQUIRED");
 assert.equal(portfolio.isLive,false);

 const journal=publicTradeJournalPreview({
  trades:[100,-50,0,150,-100].map(netPnlUsd=>({netPnlUsd})),initialEquityUsd:5000
 });
 assert.ok(journal);
 assert.equal(journal.netPnlUsd,100);
 assert.equal(journal.winRatePct,40);
 assert.equal(journal.profitFactor,1.6667);
 assert.equal(journal.establishesTradingEdge,false);
});
