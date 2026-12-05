import assert from "node:assert/strict";
import test from "node:test";
import { portfolioWhatIf, portfolioRebalance } from "../src/domain/veto-portfolio-what-if.ts";
const row=(baseUsd,proposedUsd,shockPct=0)=>({instrumentId:"A",baseUsd,proposedUsd,shockPct});

test("malformed runtime positions fail closed without throwing",()=>{
  for(const positions of [null,{},[null],[row(1,1),undefined],[{...row(1,1),instrumentId:123}]])
    assert.equal(portfolioWhatIf(positions),null);
});

test("small portfolios cannot disguise external flows as rebalances",()=>{
  assert.equal(portfolioRebalance([row(.0001,.004)],0),null);
  assert.equal(portfolioRebalance([row(100,100.004)],0)?.capital,100);
  assert.equal(portfolioRebalance([row(.01,.01)],0)?.capital,.01);
});

test("fee calculation avoids avoidable intermediate overflow",()=>{
  const a=row(1e307,0),b={...row(0,1e307),instrumentId:"B"};
  const result=portfolioRebalance([a,b],1000);
  assert.ok(result);
  assert.equal(result.feeUsd,2e306);
  assert.equal(result.oneWayTurnoverPct,100);
});
