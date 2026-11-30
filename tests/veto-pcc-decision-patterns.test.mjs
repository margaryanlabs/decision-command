import test from "node:test";
import assert from "node:assert/strict";
import {summarizeDecisionPatterns} from "../src/domain/veto-pcc-decision-patterns.ts";
const now=Date.parse("2026-11-30T00:00:00Z");
const iso=t=>new Date(t).toISOString();
function row(n,result,symbol="BTC",direction="bullish"){
 const id="11111111-1111-4111-8111-"+String(n).padStart(12,"0");
 const close=now-86400000-n*3600000;
 return {receipt_id:id,receipt_sha256:"a".repeat(64),symbol,timeframe:"1h",recorded_at:iso(close+1000),observed_close_at:iso(close),observed_price:100,hypotheses:[{direction}],outcomes:result?[{receipt_id:id,direction,result,evaluated_through:iso(close+43200000),recorded_at:iso(close+43201000)}]:[]};
}
test("same group repeats only with at least three assessed receipts",()=>{
 const rows=[row(1,"INVALIDATED_BEFORE_TRIGGER"),row(2,"INVALIDATED_BEFORE_TRIGGER"),row(3,"TRIGGERED")];
 const r=summarizeDecisionPatterns(rows,now);
 assert.equal(r.repeated.length,1);assert.equal(r.groups[0].invalidatedFirst,2);assert.equal(r.groups[0].triggerObserved,1);assert.equal(r.behaviorScore,null);assert.equal(r.userActionsMeasured,false);
 assert.equal(summarizeDecisionPatterns(rows.slice(0,2),now).repeated.length,0);
});
test("do not pool distinct assets or directions, pending or censored",()=>{
 const rows=[row(1,"NOT_TRIGGERED"),row(2,"NOT_TRIGGERED","ETH"),row(3,"NOT_TRIGGERED","BTC","bearish"),row(4,null),row(5,"CENSORED")];
 const r=summarizeDecisionPatterns(rows,now);assert.equal(r.groups.length,3);assert.equal(r.repeated.length,0);assert.equal(r.groups.reduce((a,b)=>a+b.assessed,0),3);
 assert.equal(r.groups.reduce((a,b)=>a+b.censored,0),1);
});
test("future or invalid records withheld, empty archive not evidence of discipline",()=>{
 assert.equal(summarizeDecisionPatterns([row(1,"TRIGGERED")],now-100000000),null);
 assert.equal(summarizeDecisionPatterns([row(1,null),row(1,null)],now),null);
 const e=summarizeDecisionPatterns([],now);assert.equal(e.receipts,0);assert.equal(e.behaviorScore,null);
});
