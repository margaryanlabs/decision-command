import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { portfolioWhatIf, PORTFOLIO_SCENARIO_SYMBOLS, isPortfolioScenarioSymbol } from "../src/domain/veto-portfolio-what-if.ts";

const equity = { instrumentId: "equity:XNAS:AAPL", baseUsd: 7500, proposedUsd: 3000, shockPct: -20 };
const fund = { instrumentId: "etf:XNAS:TLT", baseUsd: 2500, proposedUsd: 7000, shockPct: 5 };

test("weight and stress reconcile to position contributions and post-shock values", () => {
  const result = portfolioWhatIf([equity, fund]);
  assert.deepEqual(result.base.weights, [75, 25]);
  assert.equal(result.base.pnl, -1375);
  assert.equal(result.base.stressedTotal, 8625);
  assert.deepEqual(result.proposed.weights, [30, 70]);
  assert.equal(result.proposed.pnl, -250);
  assert.equal(result.proposed.returnPct, -2.5);
});

test("duplicate IDs and invalid long-only accounting are rejected", () => {
  assert.equal(portfolioWhatIf([equity, {...equity,shockPct:10}]), null);
  assert.equal(portfolioWhatIf([{...equity,baseUsd:-42}]), null);
  assert.equal(portfolioWhatIf([{...equity,shockPct:-101}]), null);
  assert.equal(portfolioWhatIf([{...equity,shockPct:Infinity}]), null);
});

test("missing capital stays unavailable and a complete loss goes to zero", () => {
  const result = portfolioWhatIf([{...equity,baseUsd:0,shockPct:-100}]);
  assert.equal(result.base, null);
  assert.equal(result.proposed.stressedTotal, 0);
  assert.equal(result.proposed.returnPct, -100);
});

import {portfolioRebalance} from "../src/domain/veto-portfolio-what-if.ts";
const rows=[{instrumentId:"A",baseUsd:800,proposedUsd:500,shockPct:0},{instrumentId:"B",baseUsd:200,proposedUsd:500,shockPct:0}];
test("equal NAV reallocation separates both sides and fees",()=>{
  const r=portfolioRebalance(rows,10);
  assert.ok(r);assert.equal(r.buys,300);assert.equal(r.sells,300);assert.equal(r.grossTradedUsd,600);assert.equal(r.oneWayTurnoverPct,30);assert.equal(r.feeUsd,.6);assert.equal(r.netCapitalUsd,999.4);assert.equal(r.additionalCashRequiredUsd,.6);
  assert.deepEqual(r.changes.map(x=>x.driftPctPoints),[-30,30]);
});
test("capital flows and invalid fees are not rebalances",()=>{
  assert.equal(portfolioRebalance([{...rows[0],proposedUsd:600},rows[1]],10),null);
  assert.equal(portfolioRebalance(rows,-1),null);assert.equal(portfolioRebalance(rows,NaN),null);assert.equal(portfolioRebalance([rows[0],rows[0]],10),null);
});
test("unchanged allocation incurs no cost",()=>{
  const r=portfolioRebalance(rows.map(x=>({...x,proposedUsd:x.baseUsd})),25);
  assert.ok(r);assert.equal(r.grossTradedUsd,0);assert.equal(r.feeUsd,0);
});


test("shared scenario navigation admits only the existing public instrument universe",()=>{
 assert.deepEqual(PORTFOLIO_SCENARIO_SYMBOLS,["AAPL","MSFT","NVDA","SPY","IWM","TLT","GLD"]);
 for(const symbol of PORTFOLIO_SCENARIO_SYMBOLS) assert.equal(isPortfolioScenarioSymbol(symbol),true);
 for(const value of [null,undefined,42,{},["AAPL"],"aapl","BTC","NVDA&quantity=10","AAPL?cost=100"," SPY","GLD\n"]) assert.equal(isPortfolioScenarioSymbol(value),false);
});
test("ledger and Invest handoff carries only a public symbol and starts a blank scenario",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 const ledger=read("src/components/portfolio/portfolio-ledger.tsx");
 const invest=read("src/routes/_shell.invest.tsx");
 const scenarios=read("src/routes/_shell.portfolio-scenarios.tsx");
 assert.ok(ledger.includes('isPortfolioScenarioSymbol(listing.symbol) && <Link to="/portfolio-scenarios" search={{symbol:listing.symbol}}'));
 assert.ok(invest.includes("isPortfolioScenarioSymbol(symbol)")&&invest.includes('to="/portfolio-scenarios" search={{symbol}}'));
 assert.ok(scenarios.includes("PORTFOLIO_SCENARIO_SYMBOLS.flatMap")&&scenarios.includes('isPortfolioScenarioSymbol(params["symbol"]) && lookup.has(params["symbol"])'));
 assert.ok(scenarios.includes('{ symbol, baseUsd: "", proposedUsd: "", shockPct: "" }'));
});

test("Self-financing rebalances reject material tiny-account flows and avoid fee overflow",()=>{
 const tiny=[{instrumentId:"A",baseUsd:.0001,proposedUsd:.004,shockPct:0}];
 assert.equal(portfolioRebalance(tiny,0),null);
 assert.equal(portfolioRebalance([{instrumentId:"A",baseUsd:1000,proposedUsd:1000.004,shockPct:0}],0),null);
 const decimal=portfolioRebalance([{instrumentId:"A",baseUsd:.1,proposedUsd:.3,shockPct:0},{instrumentId:"B",baseUsd:.2,proposedUsd:0,shockPct:0}],10);
 assert.ok(decimal);
 assert.ok(Math.abs(decimal.feeUsd-.0004)<1e-16);
 const huge=portfolioRebalance([{instrumentId:"A",baseUsd:5e307,proposedUsd:0,shockPct:0},{instrumentId:"B",baseUsd:0,proposedUsd:5e307,shockPct:0}],1000);
 assert.ok(huge);
 assert.equal(huge.grossTradedUsd,1e308);
 assert.ok(Math.abs(huge.feeUsd/1e307-1)<1e-14);
 assert.ok(Number.isFinite(huge.netCapitalUsd));
 assert.equal(huge.oneWayTurnoverPct,100);
});

test("Native runtime guards and Global conservation rules remain compatible",()=>{
 const row={instrumentId:"A",baseUsd:1000,proposedUsd:1000,shockPct:0};
 for(const malformed of [null,undefined,{},42,"A",[],[null],[undefined],[{}],[{...row,instrumentId:1}],[{...row,instrumentId:[]}],[{...row,instrumentId:""}]]){
  assert.equal(portfolioWhatIf(malformed),null);
  assert.equal(portfolioRebalance(malformed,0),null);
 }
 assert.equal(portfolioRebalance([{...row,proposedUsd:1000.004}],0),null);
 assert.equal(portfolioRebalance([{...row,baseUsd:.0001,proposedUsd:.000100005}],0),null);
 assert.equal(portfolioRebalance([row],0).netCapitalUsd,1000);
});
