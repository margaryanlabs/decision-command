import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {reviewProspectiveDecisionMemory} from "../src/domain/veto-decision-memory-review.ts";

const id=(n)=>"11111111-1111-4111-8111-"+String(n).padStart(12,"0");
const observed="2026-11-01T12:00:00Z";
const issued="2026-11-01T12:00:10Z";
const assessed="2026-11-01T13:00:00Z";
const recorded="2026-11-01T13:01:00Z";
const hyp=(direction)=>({direction,trigger:direction==="neutral"?null:105,
 invalidation:direction==="neutral"?null:95,lower:90,upper:110});
const result=(n,direction,outcome)=>({
 receipt_id:id(n),direction,result:outcome,recorded_at:recorded,evaluated_through:assessed,
});
const receipt=(n,directions,entries=[])=>({
 receipt_id:id(n),symbol:"BTC",timeframe:"5m",observed_price:100,
 recorded_at:issued,observed_close_at:observed,receipt_sha256:"b".repeat(64),
 hypotheses:directions.map(hyp),outcomes:entries.map(([direction,outcome])=>result(n,direction,outcome)),
});
test("V120 only reviews bounded prospective server records; never proves trading returns",()=>{
 const records=[
  receipt(1,["bullish","neutral"],[["bullish","TRIGGERED"],["neutral","RANGE_HELD"]]),
  receipt(2,["bearish"]),
  receipt(3,["bullish"],[["bullish","CENSORED"]]),
 ];
 const r=reviewProspectiveDecisionMemory(records);
 assert.equal(r.state,"DESCRIPTIVE");
 assert.equal(r.scope,"LATEST_20_OWNER_RECEIPTS");
 assert.equal(r.receiptCount,3);
 assert.equal(r.hypothesisCount,4);
 assert.equal(r.assessedCount,2);
 assert.equal(r.pendingCount,1);
 assert.equal(r.censoredCount,1);
 assert.equal(r.conditionalTriggerCount,1);
 assert.equal(r.rangeHeldCount,1);
 assert.equal(r.byDirection.bearish.pending,1);
 assert.equal(r.fullHistory,false);
 assert.equal(r.independentProof,false);
 assert.equal(r.calibratedAccuracy,false);
 assert.equal(r.tradingReturnsMeasured,false);
 assert.equal(r.eligibleForLive,false);
 assert.equal(Object.hasOwn(r,"winRate"),false);
});
test("V120 neither treats invalidation nor missing trigger as winning trade",()=>{
 const r=reviewProspectiveDecisionMemory([
  receipt(4,["bullish"],[["bullish","TRIGGERED_THEN_INVALIDATED"]]),
  receipt(5,["bearish"],[["bearish","INVALIDATED_BEFORE_TRIGGER"]]),
  receipt(6,["bullish"],[["bullish","NOT_TRIGGERED"]]),
  receipt(7,["neutral"],[["neutral","RANGE_BROKEN"]]),
 ]);
 assert.equal(r.state,"DESCRIPTIVE");
 assert.equal(r.assessedCount,4);
 assert.equal(r.conditionalTriggerCount,1);
 assert.equal(r.invalidatedCount,2);
 assert.equal(r.notTriggeredCount,1);
 assert.equal(r.rangeBrokenCount,1);
 assert.equal(r.tradingReturnsMeasured,false);
});
test("V120 fail-closed on invalid, duplicate, cross-receipt and partial outcomes",()=>{
 const ok=receipt(1,["bullish"]);
 const cases=[
  "untrusted",[...Array(21).keys()].map(i=>receipt(i+1,["bullish"])),
  [ok,ok],
  [receipt(1,["bullish"],[["neutral","RANGE_HELD"]])],
  [receipt(1,["bullish"],[["bullish","RANGE_HELD"]])],
  [{...ok,receipt_sha256:"bad"}],
  [{...ok,observed_price:NaN}],
  [{...ok,timeframe:"constructor"}],
  [{...ok,timeframe:"__proto__"}],
  [{...ok,recorded_at:observed}],
  [{...ok,hypotheses:[hyp("bullish"),hyp("bullish")]}],
  [{...ok,outcomes:[{...result(2,"bullish","TRIGGERED")}]}],
  [{...ok,outcomes:[{...result(1,"bullish","TRIGGERED"),evaluated_through:issued}]}],
 ];
 for(const sample of cases)
  assert.equal(reviewProspectiveDecisionMemory(sample).state,"WITHHELD");
 const partial=reviewProspectiveDecisionMemory([
  receipt(1,["bullish","neutral"],[["bullish","TRIGGERED"]]),
 ]);
 assert.equal(partial.state,"WITHHELD");
 assert.equal(partial.reason,"PARTIAL_OUTCOME_SET");
 assert.equal(partial.assessedCount,0);
});
test("V120 pending-only memory never advertises assessed evidence",()=>{
 const waiting=reviewProspectiveDecisionMemory([receipt(1,["bullish","neutral"])]);
 assert.equal(waiting.state,"PENDING");
 assert.equal(waiting.reason,"AWAITING_ASSESSMENT");
 assert.equal(waiting.assessedCount,0);
 assert.equal(waiting.pendingCount,2);
 assert.equal(waiting.calibratedAccuracy,false);
});
test("V120 empty archive has no evidence, and CENSORED is not assessed",()=>{
 const empty=reviewProspectiveDecisionMemory([]);
 assert.equal(empty.state,"EMPTY");
 assert.equal(empty.receiptCount,0);
 assert.equal(empty.tradingReturnsMeasured,false);
 const censored=reviewProspectiveDecisionMemory([
  receipt(1,["bullish"],[["bullish","CENSORED"]]),
 ]);
 assert.equal(censored.state,"DESCRIPTIVE");
 assert.equal(censored.assessedCount,0);
 assert.equal(censored.censoredCount,1);
});
test("V120 API and UI preserve owner authentication and do not expose a new write route",()=>{
 const route=readFileSync(new URL("../src/routes/api.charts-memory.ts",import.meta.url),"utf8");
 const ui=readFileSync(new URL("../src/components/charts/veto-charts-prospective-memory.tsx",import.meta.url),"utf8");
 assert.match(route,/verifyVetoChartsUser\(request\)/);
 assert.match(route,/reviewProspectiveDecisionMemory\(result\.receipts\)/);
 assert.match(route,/MEMORY_REVIEW_INTEGRITY_FAILED/);
 assert.match(ui,/data-v120-memory-review/);
 assert.match(ui,/JSON\.stringify\(derived\)!==JSON\.stringify\(payload\.review\)/);
 assert.doesNotMatch(ui,/SUPABASE_SERVICE_ROLE_KEY|createOrder|sendOrder/);
});
