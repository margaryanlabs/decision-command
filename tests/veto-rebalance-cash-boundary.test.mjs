import assert from "node:assert/strict";
import test from "node:test";
import {portfolioRebalance} from "../src/domain/veto-portfolio-what-if.ts";

const row=(instrumentId,baseUsd,proposedUsd)=>({instrumentId,baseUsd,proposedUsd,shockPct:0});
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-10,`${actual} != ${expected}`);

test("material capital differences are not self-financing rebalances even below half a cent",()=>{
 for(const delta of [0.004,-0.004,0.006])assert.equal(portfolioRebalance([row("A",100,100+delta)],0),null);
});
test("accepted floating-point net purchase residual requires cash even with zero fees",()=>{
 const delta=Number.EPSILON*64;
 const r=portfolioRebalance([row("A",100,100+delta)],0);
 assert.ok(r);assert.ok(r.additionalCashRequiredUsd>0);
 assert.equal(r.additionalCashRequiredUsd,r.buys-r.sells);
});
test("accepted net sale residual offsets fees before additional cash is required",()=>{
 const r=portfolioRebalance([row("A",60,59),row("B",40,41-1e-13)],10);
 assert.ok(r);assert.ok(r.feeUsd>0);
 near(r.additionalCashRequiredUsd,Math.max(0,r.buys-r.sells+r.feeUsd));
 assert.ok(r.additionalCashRequiredUsd<r.feeUsd);
});
test("accepted net purchase residual and fees both contribute to required cash",()=>{
 const r=portfolioRebalance([row("A",60,59),row("B",40,41+1e-13)],10);
 assert.ok(r);assert.ok(r.additionalCashRequiredUsd>r.feeUsd);
 near(r.additionalCashRequiredUsd,r.buys-r.sells+r.feeUsd);
});
