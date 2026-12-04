import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const proposal=readFileSync(new URL(
 "../docs/charts-release/sql-proposals/V175_RISK_HALTED_FORWARD_EXIT_STAGING_ONLY.sql",
 import.meta.url),"utf8");

// Independent arithmetic oracle for the modeled costs already used by the
// SQL worker. Does NOT execute SQL or claim any actual market fill.
const SLIPPAGE=0.0002;
const FEE=0.0007;
function modeledEntry(cash,exposure,marketPrice){
 const notional=cash*exposure;
 const modeledPrice=marketPrice*(1+SLIPPAGE);
 const fee=notional*FEE;
 const qty=notional/modeledPrice;
 const cashAfter=cash-notional-fee;
 return {qty,cashAfter,markEquity:cashAfter+qty*marketPrice,
  bookCostPerUnit:(notional+fee)/qty};
}
function projectedPostEntryEquity(cash,exposure){
 return cash-cash*exposure*(FEE+SLIPPAGE/(1+SLIPPAGE));
}
function modeledHaltedExit({cash,qty,basis,realized,accruedFees},nextObservedPrice){
 const modeledPrice=nextObservedPrice*(1-SLIPPAGE);
 const proceeds=qty*modeledPrice;
 const fee=proceeds*FEE;
 const pnl=proceeds-fee-qty*basis;
 return {cash:cash+proceeds-fee,qty:0,basis:0,
  realized:realized+pnl,accruedFees:accruedFees+fee,
  executionPrice:modeledPrice,fee,pnl,status:"RISK_HALTED"};
}
test("pre-entry risk equation equals exact modeled post-BUY equity",()=>{
 for(const exposure of [0.12,0.25,0.42]){
  for(const cash of [500,900.01,900.1,900.5,1000]){
   for(const price of [0.2,65_000,120_000]){
    const simulated=modeledEntry(cash,exposure,price);
    const projected=projectedPostEntryEquity(cash,exposure);
    assert.ok(Math.abs(simulated.markEquity-projected)<1e-8);
   }
  }
 }
});
test("entry just above drawdown floor but below post-fee floor is vetoed",()=>{
 const highWater=1000,cash=900.1,exposure=0.25;
 assert.ok(cash>highWater*0.90);
 assert.ok(projectedPostEntryEquity(cash,exposure)<highWater*0.90);
 assert.match(proposal,/ENTRY_VETO_DRAWDOWN_COST_FLOOR/);
});
test("healthy entry remains valid and guard is not always rejecting trades",()=>{
 assert.ok(projectedPostEntryEquity(900.5,0.25)>=900);
 assert.ok(projectedPostEntryEquity(1000,0.42)>=900);
});
test("pre-entry policy uses exact adverse execution cost constants in SQL",()=>{
 assert.match(proposal,
  /v_cash-v_cash\*v_exposure\*\(\.0007\+\.0002\/\(1\+\.0002\)\)/);
 assert.match(proposal,/v_price:=p_price\*\(1\+\.0002\)/);
 assert.match(proposal,/v_fee:=v_notional\*\.0007/);
});
test("halted position closes only at next observed price, costed both ways",()=>{
 const last={cash:674.940939,qty:0.00336216719371,
  basis:66977.73511845,realized:-99.868718,
  accruedFees:64.073553};
 const stop=modeledHaltedExit(last,65_824.50);
 assert.equal(stop.qty,0);
 assert.equal(stop.status,"RISK_HALTED");
 assert.ok(stop.executionPrice<65_824.50);
 assert.ok(stop.fee>0);
 assert.ok(stop.pnl<0);
 assert.equal(stop.realized,last.realized+stop.pnl);
 assert.ok(Math.abs(stop.cash-(last.cash+
  last.qty*stop.executionPrice-stop.fee))<1e-8);
});
test("script keeps exact-slot idempotency and refuses stale/future inputs",()=>{
 assert.match(proposal,/slot<=r\.last_slot/);
 assert.match(proposal,/p_at<v_now-interval '40 seconds'/);
 assert.match(proposal,/p_at>v_now\+interval '3 seconds'/);
 assert.match(proposal,/p_signal is null/);
});
test("legacy BUY remains a BUY on risk halt, future CLOSE remains CLOSE",()=>{
 assert.match(proposal,/if v_decision not in \('BUY','CLOSE'\) then v_decision:='HALT'; end if/);
 assert.match(proposal,/HALTED_OPEN_POSITION_EXIT/);
 assert.match(proposal,/v_status:=r\.status/);
 assert.match(proposal,/if r\.status='RISK_HALTED' then\s+v_signal:='SELL'/);
});
