import assert from "node:assert/strict";
import test from "node:test";
import {validateStrategies,VALIDATION_COST_PRESETS} from "../src/domain/veto-charts-v113-validation.ts";
import {buildVetoProofDesk} from "../src/domain/veto-proof-desk.ts";
import {buildVetoDecisionTwin} from "../src/domain/veto-decision-twin.ts";

const SPAN=14_400_000,BASE=Date.UTC(2026,0,1);
function candles(n=480){
 return Array.from({length:n},(_,i)=>{
   const open=100*(1+i*.0003),close=open*(1+.0001);
   return {openTime:BASE+i*SPAN,closeTime:BASE+(i+1)*SPAN-1,
     open,close,high:close*1.002,low:open*.998,volume:30+i,trades:15+i};
 });
}
function report(){
 const rows=candles();
 return validateStrategies(rows,{symbol:"BTC",interval:"4h",
   asOf:rows.at(-1).closeTime+1,costs:VALIDATION_COST_PRESETS.base});
}
test("proof desk uses matched full fold control and never authorizes trading",()=>{
 const readout=buildVetoProofDesk(report());
 assert.equal(readout.state,"HISTORICAL_DESCRIPTIVE");
 assert.equal(readout.entries.length,3);
 assert.equal(readout.eligibleForLive,false);
 assert.equal(readout.independentProof,false);
 const testReport=report(),control=testReport.results.find(x=>x.strategy==="BUY_HOLD");
 for(const row of readout.entries){
  const other=testReport.results.find(x=>x.strategy===row.strategy);
  const expected=other.folds.reduce((sum,fold,i)=>
    sum+(fold.returnPct-control.folds[i].returnPct),0)/3;
  assert.ok(Math.abs(row.meanDeltaVsControlPp-expected)<1e-12);
  assert.equal(row.matchedFolds,3);
  assert.equal(row.eligibleForLive,false);
 }
});
test("proof desk rejects missing controls, unmatched slices and invalid source",()=>{
 const original=report();
 assert.equal(buildVetoProofDesk({...original,status:"INVALID_SOURCE"}).state,"WITHHELD");
 assert.equal(buildVetoProofDesk({...original,
   results:original.results.filter(x=>x.strategy!=="BUY_HOLD")}).reason,"CONTROL_MISSING");
 const altered={...original,results:original.results.map(x=>x.strategy==="MOMENTUM_PROXY"?
   {...x,folds:x.folds.map((fold,i)=>i===1?{...fold,startAt:fold.startAt+SPAN}:fold)}:x)};
 assert.equal(buildVetoProofDesk(altered).reason,"INVALID_COMPARISON");
 assert.equal(buildVetoProofDesk({...original,independentProof:true}).state,"WITHHELD");
});
test("small paper samples cannot become a trading-ready or an alpha-certified rank",()=>{
 const proof=buildVetoProofDesk(report());
 assert.ok(proof.entries.every(x=>x.closedTrades<30?
  x.status==="INSUFFICIENT_SAMPLE":x.status!=="INSUFFICIENT_SAMPLE"));
 assert.ok(proof.entries.every(x=>!Object.hasOwn(x,"canTrade")&&!Object.hasOwn(x,"approved")));
});
const recorded=(marketDirection)=>({
 id:"BTC:4h:test",source:"USER_CAPTURED_LIVE_CHART",version:"veto-charts-decision-research/1.0",
 symbol:"BTC",interval:"4h",observedAt:BASE+SPAN*10,anchorCloseTime:BASE+SPAN*9-1,
 anchorClosePrice:100,anchorFingerprint:"source",marketDirection,tradeAuthorized:false,
});
test("decision twin compares frozen direction only after independent future-bar resolution",()=>{
 const outcome={state:"MEASURED",movePct:-2,reason:"FOUR_FUTURE_CLOSED_BARS",settledAt:BASE+SPAN*14};
 const up=buildVetoDecisionTwin(recorded("UP"),outcome);
 const down=buildVetoDecisionTwin(recorded("DOWN"),outcome);
 assert.equal(up.frozenContextMovePct,-2);
 assert.equal(down.frozenContextMovePct,2);
 assert.equal(down.oppositeContextMovePct,-2);
 assert.equal(down.noExposureReferencePct,0);
 assert.equal(down.tradePnlUsd,null);
 assert.equal(down.canTrade,false);
});
test("decision twin withholds outcomes for unavailable/gapped history and unknown direction",()=>{
 const pending=buildVetoDecisionTwin(recorded("UP"),{state:"PENDING",movePct:null,
 reason:"WAIT_FOR_FOUR_CLOSED_BARS"});
 assert.equal(pending.frozenContextMovePct,null);
 const bad=buildVetoDecisionTwin(recorded("UP"),{state:"INVALIDATED",movePct:null,
 reason:"GAPPED_OR_CORRECTED_HISTORY"});
 assert.equal(bad.state,"INVALIDATED");
 const neutral=buildVetoDecisionTwin(recorded("RANGE"),{state:"MEASURED",movePct:3,
 reason:"FOUR_FUTURE_CLOSED_BARS",settledAt:BASE+SPAN*14});
 assert.equal(neutral.state,"NOT_DIRECTIONAL");
 assert.equal(neutral.frozenContextMovePct,null);
 assert.equal(neutral.observedMarketMovePct,3);
});
