import test from "node:test";
import assert from "node:assert/strict";
import {HELIX_Q002,archivedHelixComparison} from "../src/domain/veto-helix-backtest-archive.ts";

test("Q-002 final comparison retains exact market-specific reported means",()=>{
 const btc=archivedHelixComparison("BTCUSDT",20);
 const eth=archivedHelixComparison("ETHUSDT",50);
 assert.deepEqual(btc.map(r=>r.finalBps),[-34.09,-49.17,-63.42,-40.19]);
 assert.deepEqual(eth.map(r=>r.finalBps),[-72.48,-118.65,-125.75,-60.30]);
 assert.equal(eth[1].validation20,93.04);
 assert.equal(eth[1].deltaToBaselineBps,-46.17);
 assert.equal(eth[3].deltaToBaselineBps,12.18);
});
test("cost scenarios stay within final diagnostic and same benchmark",()=>{
 for(const symbol of ["BTCUSDT","ETHUSDT"]){
  const a=archivedHelixComparison(symbol,20),b=archivedHelixComparison(symbol,50);
  assert.equal(a[0].deltaToBaselineBps,0);
  for(let i=0;i<a.length;i++){
   assert.equal(a[i].research20,b[i].research20);
   assert.equal(a[i].validation20,b[i].validation20);
   assert.ok(Math.abs(a[i].finalBps-b[i].finalBps-30)<1e-8);
   assert.equal(a[i].finalWindow,"2025-10-01/2026-01-01");
  }
 }
});
test("unsupported assets and costs rejected rather than extrapolated",()=>{
 for(const [s,c] of [["SOLUSDT",20],["BTCUSDT",0],["BTCUSDT","20"],[null,50]])assert.equal(archivedHelixComparison(s,c),null);
});
test("archival provenance and no execution or fabricated performance",()=>{
 assert.equal(HELIX_Q002.verifiedNow,false);
 for(const k of ["paperAuthorized","liveAuthorized","validatedProfitability"])assert.equal(HELIX_Q002[k],false);
 for(const k of ["equityCurve","drawdown","sharpe","walkForward"])assert.equal(HELIX_Q002[k],null);
 for(const h of Object.values(HELIX_Q002.hashes))for(const hash of Object.values(h))assert.match(hash,/^[a-f0-9]{64}$/);
 assert.ok(Object.isFrozen(archivedHelixComparison("BTCUSDT",20)[0]));
});
