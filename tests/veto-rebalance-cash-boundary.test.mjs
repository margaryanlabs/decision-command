import assert from "node:assert/strict";
import test from "node:test";
import {portfolioRebalance} from "../src/domain/veto-portfolio-what-if.ts";

const row=(instrumentId,baseUsd,proposedUsd)=>({instrumentId,baseUsd,proposedUsd,shockPct:0});
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-10,`${actual} != ${expected}`);

test("accepted net purchase residual requires cash even with zero fees",()=>{
  const r=portfolioRebalance([row("A",100,100.004)],0);
  assert.ok(r);
  near(r.additionalCashRequiredUsd,0.004);
});
test("net sales offset fees before additional cash is required",()=>{
  const r=portfolioRebalance([row("A",60,59),row("B",40,40.996)],10);
  assert.ok(r);
  near(r.additionalCashRequiredUsd,0);
  assert.ok(r.feeUsd>0);
});
test("net purchases and fees both contribute to required cash",()=>{
  const r=portfolioRebalance([row("A",60,59),row("B",40,41.004)],10);
  assert.ok(r);
  near(r.additionalCashRequiredUsd,r.feeUsd+0.004);
});
test("capital flow above existing tolerance remains rejected",()=>{
  assert.equal(portfolioRebalance([row("A",100,100.006)],0),null);
});
