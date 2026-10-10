import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  classifyStart,classifyRestore,studyHistoricalAttribution,attributionReceipt,ATTRIBUTION_LIMIT,
} from "../src/domain/historical-transition-attribution.ts";
const NOW=Date.parse("2026-10-10T12:30:00Z");
function row(n,s,previous,decision,reason,marketState,safetyVerdict){
  return {
    proof_slug:`btc-20261010-${String(n).padStart(5,"0")}`,symbol:s,
    observed_at:new Date(Date.parse("2026-10-10T11:00:00Z")+n*1000).toISOString(),
    event_kind:"DECISION_CHANGED",previous_decision:previous,decision,summary_code:reason,
    model_version:reason==="MARKET_SAFETY_BLOCK"?"safety-v0.2":null,
    market_state:marketState,safety_verdict:safetyVerdict,evidence_coverage:null,
  };
}
test("H017 attributes the public ledger's reason, not a guessed market outcome",()=>{
  assert.equal(classifyStart("MARKET_SAFETY_BLOCK"),"SAFETY_BLOCK");
  assert.equal(classifyStart("MARKET_STATE_NO_DATA"),"MISSING_MARKET_DATA");
  assert.equal(classifyStart("MARKET_STATE_VETO"),"STATE_VETO");
  assert.equal(classifyStart("EDGE_DOES_NOT_CLEAR_COST_AND_RISK_HURDLE"),"ADMISSION_OR_OTHER");
  assert.equal(classifyRestore("MARKET_STATE_WAIT","WAIT"),"WAIT_MARKET");
  assert.equal(classifyRestore("MARKET_STATE_OBSERVE","OBSERVE"),"OBSERVE_MARKET");
  assert.equal(classifyRestore("INCOMPLETE_INDEPENDENT_EVIDENCE","READY"),"READY_ADMISSION");
});
test("paired WAIT/VETO episodes preserve chronology, context, censoring and 120-sec test",()=>{
  const a=row(2,"BTC","WAIT","VETO","MARKET_SAFETY_BLOCK","WAIT","VETO");
  const b=row(42,"BTC","VETO","WAIT","MARKET_STATE_WAIT","WAIT","VETO");
  const c=row(55,"BTC","WAIT","VETO","MARKET_STATE_NO_DATA","NO_DATA","VETO");
  const d=row(190,"BTC","VETO","WAIT","MARKET_STATE_OBSERVE","OBSERVE","CAUTION");
  const e=row(195,"BTC","WAIT","VETO","MARKET_STATE_VETO","VETO","VETO");
  const s=studyHistoricalAttribution([e,d,c,b,a],"BTC",NOW);
  assert.equal(s.vetoStarts,3);assert.equal(s.waitsFromVeto,2);
  assert.equal(s.pairs,2);assert.equal(s.unpairedStarts,1);
  assert.equal(s.shortPairs,1);
  assert.equal(s.policyDerivedWaits,1);
  assert.equal(s.policyDerivedWaitsAmongRestores,1);
  assert.equal(s.categories.find(x=>x.code==="SAFETY_BLOCK").count,1);
  assert.equal(s.categories.find(x=>x.code==="MISSING_MARKET_DATA").count,1);
  assert.equal(s.restoreCategories.find(x=>x.code==="WAIT_MARKET").count,1);
  assert.equal(s.restoreCategories.find(x=>x.code==="OBSERVE_MARKET").count,1);
  assert.equal(s.recentPairs[0].durationSec,135);
  assert.equal(s.recentPairs[1].durationSec,40);
});
test("missing and out-of-order transitions never get invented as safe completed pairs",()=>{
  const first=row(10,"BTC","WAIT","VETO","MARKET_SAFETY_BLOCK","WAIT","VETO");
  const second=row(25,"BTC","WAIT","VETO","MARKET_SAFETY_BLOCK","WAIT","VETO");
  const third=row(50,"BTC","VETO","WAIT","MARKET_STATE_WAIT","WAIT","VETO");
  const fourth={...third,proof_slug:"../unsafe"};
  const wrong=row(75,"SOL","WAIT","VETO","MARKET_SAFETY_BLOCK","WAIT","VETO");
  const s=studyHistoricalAttribution([third,second,first,fourth,wrong],"BTC",NOW);
  assert.equal(s.pairs,1);
  assert.equal(s.unpairedStarts,1);
  assert.equal(s.sample.accepted,3);
  assert.equal(s.sample.invalid,2);
  assert.equal(s.policyDerivedWaits,1);
});
test("source projection cannot promote a derived effective veto to raw venue safety evidence",()=>{
  const a=row(3,"BTC","VETO","WAIT","MARKET_STATE_WAIT","WAIT","VETO");
  const s=studyHistoricalAttribution([a],"BTC",NOW);
  assert.equal(s.policyDerivedWaits,1);
  assert.equal(s.categories.reduce((v,x)=>v+x.count,0),0);
  const receipt=attributionReceipt(s,"BTC","2026-10-10T12:00:00Z");
  assert.match(receipt.method.reportedSafety,/effective policy verdict/);
  assert.doesNotMatch(JSON.stringify(receipt),/profit_factor|realized_pnl|api_key|source_reference|proof_slug/);
});
test("capped samples and safety checks stay read-only",()=>{
  const sample=Array.from({length:ATTRIBUTION_LIMIT+5},(_,i)=>row(i,"BTC","WAIT","VETO","MARKET_STATE_VETO","VETO","VETO"));
  const s=studyHistoricalAttribution(sample,"BTC",NOW);
  assert.equal(s.sample.accepted,ATTRIBUTION_LIMIT);
  assert.equal(s.sample.truncated,true);
  const hook=readFileSync("src/data/intelligence/use-historical-transition-attribution.ts","utf8");
  const screen=readFileSync("src/routes/history-lab.tsx","utf8");
  const panel=readFileSync("src/components/public/historical-root-cause-panel.tsx","utf8");
  assert.match(hook,/veto_live_decision_history/);
  assert.match(hook,/DECISION_CHANGED/);
  assert.match(hook,/limit=\$\{ATTRIBUTION_LIMIT\}/);
  assert.match(screen,/<HistoricalTransitionAttributionPanel\s+symbol=\{asset\}/);
  assert.match(panel,/safety_verdict = VETO/);
  assert.doesNotMatch(hook,/user_decision|service_role|\.insert\(|\.update\(|\.delete\(/);
  assert.doesNotMatch(panel,/submitOrder|executeTrade|service_role/);
});
