import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  parseHistoricalEvent, cleanHistoricalCohort, studyHistoricalSnapshots,
  studyHistoricalTransitions, serializeHistoricalResearchReceipt,
  HISTORICAL_TRANSITION_LIMIT, HISTORICAL_SNAPSHOT_LIMIT,
} from "../src/domain/historical-decision-stability.ts";

const NOW=Date.parse("2026-10-10T12:00:00Z");
function event(slug,second,{kind="THESIS_UPDATED",decision="WAIT",previous=null,coverage=null,model=null,reason="EDGE_NOT_PROVEN"}={}){
  return {proof_slug:`btc-20261010-${slug}`,symbol:"BTC",observed_at:new Date(Date.parse("2026-10-10T11:00:00Z")+second*1000).toISOString(),
    event_kind:kind,decision,previous_decision:previous,evidence_coverage:coverage,model_version:model,summary_code:reason};
}
test("H016 parses only safe real asset/time/vocabulary and does not infer missing numeric coverage",()=>{
  const good=event("001",5,{coverage:"85.7",model:"admission-v0.3"});
  assert.equal(parseHistoricalEvent(good,"BTC",NOW).coverage,85.7);
  assert.equal(parseHistoricalEvent({...good,symbol:"ETH"},"BTC",NOW),null);
  assert.equal(parseHistoricalEvent({...good,proof_slug:"../fake"},"BTC",NOW),null);
  assert.equal(parseHistoricalEvent({...good,observed_at:"2028-01-01T00:00:00Z"},"BTC",NOW),null);
  assert.equal(parseHistoricalEvent({...good,event_kind:"BUY"},"BTC",NOW),null);
  assert.equal(parseHistoricalEvent({...good,decision:"ENTER_MOON"},"BTC",NOW),null);
  assert.equal(parseHistoricalEvent({...good,event_kind:"DECISION_CHANGED",previous_decision:"WAIT",decision:"WAIT"},"BTC",NOW),null);
  assert.equal(parseHistoricalEvent({...good,evidence_coverage:"250"},"BTC",NOW).coverage,null);
});
test("bounded sample is deduplicated, ordered and explicitly marks full cap",()=>{
  const x=event("001",2),y=event("002",1);
  const c=cleanHistoricalCohort([x,y,x,{...x,proof_slug:"../invalid"}],"BTC",HISTORICAL_SNAPSHOT_LIMIT,NOW);
  assert.equal(c.cohort.accepted,2);
  assert.equal(c.cohort.duplicate,1);
  assert.equal(c.cohort.invalid,1);
  assert.equal(c.events[0].slug,y.proof_slug);
  assert.equal(c.cohort.durationMinutes,1/60);
  const bulk=Array.from({length:HISTORICAL_SNAPSHOT_LIMIT+5},(_,i)=>event("bulk"+i,i));
  const capped=cleanHistoricalCohort(bulk,"BTC",HISTORICAL_SNAPSHOT_LIMIT,NOW);
  assert.equal(capped.cohort.accepted,HISTORICAL_SNAPSHOT_LIMIT);
  assert.equal(capped.cohort.limitReached,true);
});
test("snapshot study splits missingness by model attribution instead of calling it feed failure",()=>{
  const s=studyHistoricalSnapshots([
    event("003",60,{model:null,coverage:null,reason:"MARKET_STATE_OBSERVE"}),
    event("004",90,{model:"admission-v0.3",coverage:"71.4",reason:"WAIT_FOR_CONFIRMATION"}),
    event("005",120,{model:"admission-v0.3",coverage:null,reason:"WAIT_FOR_CONFIRMATION"}),
  ],"BTC",NOW);
  assert.equal(s.cohort.accepted,3);
  assert.equal(s.admissionRows,2);
  assert.equal(s.marketSafetyRows,1);
  assert.equal(s.admissionCoverageMissing,1);
  assert.equal(s.safetyCoverageMissing,1);
  assert.equal(s.reasons[0].code,"WAIT_FOR_CONFIRMATION");
  assert.equal(s.reasons[0].events,2);
});
test("H016 temporal pairs count observed reversals even at right-hand sample boundary",()=>{
  const changed=(slug,t,from,to)=>event(slug,t,{kind:"DECISION_CHANGED",decision:to,previous:from});
  const r=studyHistoricalTransitions([
    changed("end",240,"WAIT","VETO"),
    changed("reverse",70,"VETO","WAIT"),
    changed("start",30,"WAIT","VETO"),
  ],"BTC",NOW);
  assert.equal(r.waitToVeto,2);
  assert.equal(r.vetoToWait,1);
  assert.equal(r.shortVetoReversals,1);
  assert.equal(r.examinedVetoStarts,1);
  assert.equal(r.rightCensored,1);
  assert.equal(r.reversalSharePercent,100);
  assert.equal(r.medianReturnSeconds,40);
  assert.equal(r.cohort.limitReached,false);
});
test("no missing-follow-up is treated as failed or successful trading outcome",()=>{
  const start=event("sole",60,{kind:"DECISION_CHANGED",decision:"VETO",previous:"WAIT"});
  const r=studyHistoricalTransitions([start],"BTC",NOW);
  assert.equal(r.examinedVetoStarts,0);
  assert.equal(r.rightCensored,1);
  assert.equal(r.reversalSharePercent,null);
  assert.equal(r.medianReturnSeconds,null);
});
test("receipt is a bounded descriptive aggregate and never an alpha claim",()=>{
  const snapshots=studyHistoricalSnapshots([event("only",3)],"BTC",NOW);
  const transitions=studyHistoricalTransitions([],"BTC",NOW);
  const p=serializeHistoricalResearchReceipt({symbol:"BTC",snapshots,transitions,createdAt:"2026-10-10T12:00:00Z"});
  assert.equal(p.schema,"veto-decision-stability-016");
  assert.equal(p.symbol,"BTC");
  assert.match(p.method.warning,/No trade edge/);
  assert.equal(p.method.snapshotCap,HISTORICAL_SNAPSHOT_LIMIT);
  assert.equal(p.method.transitionCap,HISTORICAL_TRANSITION_LIMIT);
  assert.doesNotMatch(JSON.stringify(p),/"proof_slug"|"source_reference"|"price"\s*:/);
});
test("H016 routes are public and code is read-only, no private trades, API keys or gate mutations",()=>{
  const hook=readFileSync("src/data/intelligence/use-historical-decision-stability.ts","utf8");
  const route=readFileSync("src/routes/history-lab.tsx","utf8");
  const proof=readFileSync("src/routes/proof.tsx","utf8");
  const home=readFileSync("src/components/public/public-proof-teaser.tsx","utf8");
  assert.match(route,/createFileRoute\("\/history-lab"\)/);
  assert.match(proof,/to="\/history-lab"/);
  assert.match(home,/to="\/history-lab"/);
  assert.match(hook,/veto_live_decision_history/);
  assert.match(hook,/DECISION_CHANGED/);
  assert.doesNotMatch(hook,/veto_user_decision_memory|service_role|\.insert\(|\.update\(|\.delete\(/);
  assert.doesNotMatch(route,/service_role|submitOrder|executeTrade/);
});
