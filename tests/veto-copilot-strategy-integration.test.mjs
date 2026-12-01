import {test} from "node:test";
import assert from "node:assert/strict";
import {validateStrategies,VALIDATION_COST_PRESETS} from "../src/domain/veto-charts-v113-validation.ts";
import {buildVetoProofDesk} from "../src/domain/veto-proof-desk.ts";
import {projectStrategyReview} from "../src/domain/veto-copilot-strategy-review.mjs";

test("COP-023A existing Strategy Lab and Proof Desk integration",()=>{
 const step=3600000,start=Math.floor(1800000000000/step)*step;
 const candles=Array.from({length:400},(_,i)=>{
  const open=100+i/10+Math.sin(i/5)*3,close=open+0.2;
  return {openTime:start+i*step,closeTime:start+(i+1)*step-1,open,close,high:Math.max(open,close)+1,low:Math.min(open,close)-1,volume:100+i,trades:10};
 });
 const asOf=candles.at(-1).closeTime+1;
 for(const costs of Object.values(VALIDATION_COST_PRESETS)){
  const report=validateStrategies(candles,{symbol:"BTC",interval:"1h",costs,asOf});
  assert.equal(report.status,"RESEARCH_ONLY");
  const proof=buildVetoProofDesk(report);
  const review=projectStrategyReview(report,proof);
  assert.equal(review.status,"HISTORICAL_REVIEW");
  assert.equal(review.entries.length,3);
  assert.equal(review.tradeAuthorized,false);
  assert.equal(review.decision,"WAIT");
  assert.deepEqual(review.entries.map(e=>e.status),proof.entries.map(e=>e.status));
 }
});
