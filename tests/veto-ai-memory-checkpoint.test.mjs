import test from "node:test";
import assert from "node:assert/strict";
import {decodeMemoryCheckpoint,memoryOutcomeCounts,memoryEntries,readAdaptiveReview} from "../src/domain/veto-ai-memory-checkpoint.ts";
const obs=1800000000000,step=3600000,id="a".repeat(64),asset="BTCUSDT";
function fixture(){return {state:"OBSERVED",context:{instrument:asset,venue:"binance_us",market_type:"spot",quote:"USDT",timeframe:"1h"},quality_claim:"NOT_ESTABLISHED",evidence_id:id,artifact_id:"b".repeat(64),observed_ms:obs,available_ms:obs+100,coverage_start_ms:obs,missing_hours:0,active_count:1,resolved_now:{CONFIRMED_CONDITION:0,INVALIDATED_CONDITION:0,EXPIRED_UNRESOLVED:0,INCONCLUSIVE_GAP:0,NO_DIRECTION:0},checkpoint:{version:"memory-checkpoint-view-v1",scope:"CHECKPOINT_ONLY",historical_origins_independently_replayed:false,evidence_id:id,observed_ms:obs,previous_evidence_id:null,active:[{id:"c".repeat(64),origin_evidence_id:id,origin_ms:obs,known_at_ms:obs+10,expires_ms:obs+24*step,direction:"UP",origin_close:100,confirmation:110,invalidation:90}],resolved:[]}};}
test("checkpoint displays one active hypothesis",()=>assert.equal(decodeMemoryCheckpoint(fixture(),asset)?.activeCount,1));
for(const fault of ["scope","future","duplicate","count","threshold","replay","identity"])test("reject "+fault,()=>{const p=fixture(),c=p.checkpoint;
if(fault==="scope")p.context.instrument="SOLUSDT";
if(fault==="future")c.active[0].origin_ms+=step;
if(fault==="duplicate"){c.active.push({...c.active[0]});p.active_count++;}
if(fault==="count")p.resolved_now.CONFIRMED_CONDITION=1;
if(fault==="threshold")c.active[0].confirmation=80;
if(fault==="replay")c.historical_origins_independently_replayed=true;
if(fault==="identity")c.evidence_id="d".repeat(64);
assert.equal(decodeMemoryCheckpoint(p,asset),null);});

function resolvedFixture(){
 const p=fixture(),c=p.checkpoint;
 p.coverage_start_ms=obs-step;
 c.previous_evidence_id="d".repeat(64);
 c.resolved=[{hypothesis_id:"e".repeat(64),origin_evidence_id:c.previous_evidence_id,origin_ms:obs-step,expires_ms:obs+23*step,direction:"UP",status:"INVALIDATED_CONDITION",evaluation_evidence_id:id,evaluated_ms:obs,observed_close:89,return_pct:-11}];
 p.resolved_now.INVALIDATED_CONDITION=1;
 return p;
}
function review(p,actions){return {version:"adaptive-review-v1",scope:"CHECKPOINT_ONLY",evidence_id:id,observed_ms:obs,missing_hours:p.missing_hours,counts:{...p.resolved_now},next_actions:actions,historical_origins_independently_replayed:false,predictive_skill:"NOT_ESTABLISHED",calibrated_probability:null,parameter_update:false,training_performed:false,decision:"WAIT",grants_execution_authority:false};}
test("outcome filters preserve all entries and distinguish invalidation from confirmation",()=>{
 const m=decodeMemoryCheckpoint(resolvedFixture(),asset);
 assert.ok(m);
 assert.deepEqual(memoryOutcomeCounts(m),{ALL:2,ACTIVE:1,CONFIRMED_CONDITION:0,INVALIDATED_CONDITION:1,EXPIRED_UNRESOLVED:0,INCONCLUSIVE_GAP:0,NO_DIRECTION:0});
 assert.equal(memoryEntries(m,"INVALIDATED_CONDITION")[0].returnPct,-11);
 assert.equal(memoryEntries(m,"CONFIRMED_CONDITION").length,0);
 assert.equal(memoryEntries(m,"ALL").length,2);
});
test("adaptive review matches checkpoint counts and ordered next steps",()=>{
 const p=resolvedFixture(),m=decodeMemoryCheckpoint(p,asset);
 const actions=["REVIEW_INVALIDATED_HYPOTHESES","AWAIT_NEXT_VERIFIED_CLOSE"];
 assert.deepEqual(readAdaptiveReview(review(p,actions),m),actions);
 const first=fixture();
 assert.deepEqual(readAdaptiveReview(review(first,["AWAIT_NEXT_VERIFIED_CLOSE"]),decodeMemoryCheckpoint(first,asset)),["AWAIT_NEXT_VERIFIED_CLOSE"]);
});
test("adaptive review rejects invented learning, probability, identity or reordered actions",()=>{
 const p=resolvedFixture(),m=decodeMemoryCheckpoint(p,asset);
 const r=review(p,["REVIEW_INVALIDATED_HYPOTHESES","AWAIT_NEXT_VERIFIED_CLOSE"]);
 for(const change of [{training_performed:true},{parameter_update:true},{calibrated_probability:.9},{grants_execution_authority:true},{evidence_id:"f".repeat(64)},{missing_hours:1},{counts:{...r.counts,INVALIDATED_CONDITION:0}},{next_actions:[...r.next_actions].reverse()}]){
  assert.equal(readAdaptiveReview({...r,...change},m),null);
 }
 assert.equal(readAdaptiveReview(undefined,m),null);
});
