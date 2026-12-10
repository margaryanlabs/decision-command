import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {evaluatePaperProofGate} from "../src/domain/veto-paper-proof-gate.ts";

const evidence=()=>({
 id:"11111111-1111-4111-8111-111111111111",
 public_observer:true,mode:"FORWARD_PAPER_EVIDENCE",schema_version:1,
 feed_fresh:true,forward_sample_minimums_met:true,observed_days:33.5,
 full_closed_count:130,minute_coverage_pct:97.25,
 last_observed_at:"2026-11-10T14:00:00Z",
 eligible_for_real_trading:false,independent_performance_proof:false,
});
const audit=()=>({
 run_id:"11111111-1111-4111-8111-111111111111",
 public_observer:true,mode:"PAPER_AUDIT_CHAIN_V117",schema_version:1,
 recorded_events:300,invalid_chain_links:0,source_payload_mismatches:0,
 tagged_events:300,unversioned_events:0,chain_head_sha256:"a".repeat(64),
 local_integrity:"IN_DATABASE_CHAIN_MATCHES",
 external_immutable_archive_verified:false,eligible_for_real_trading:false,
});
const selected=(result,id)=>result.gates.find(g=>g.id===id)?.state;
test("V119 only emits descriptive results, never capital or independent proof",()=>{
 const r=evaluatePaperProofGate(evidence(),audit());
 assert.equal(r.state,"DESCRIPTIVE_ONLY");
 assert.equal(r.eligible_for_real_trading,false);
 assert.equal(r.independent_proof,false);
 assert.equal(r.trial_registered,false);
 assert.equal(selected(r,"IDENTITY"),"PASS");
 assert.equal(selected(r,"LOCAL_CHAIN_INTEGRITY"),"PASS");
 assert.equal(selected(r,"EXTERNAL_ATTESTATION"),"PENDING");
 assert.equal(selected(r,"REAL_EXECUTION"),"PENDING");
});
test("V119 withholds both missing and mixed-identity evidence",()=>{
 assert.equal(evaluatePaperProofGate(null,audit()).state,"EVIDENCE_MISSING");
 assert.equal(evaluatePaperProofGate(evidence(),null).state,"EVIDENCE_MISSING");
 assert.equal(evaluatePaperProofGate(evidence(),{...audit(),run_id:"other"}).state,"INTEGRITY_BLOCKED");
 assert.equal(evaluatePaperProofGate(evidence(),{...audit(),public_observer:false}).state,"INTEGRITY_BLOCKED");
});
test("V119 blocks tampering even when profit sample is large",()=>{
 const bad={...audit(),local_integrity:"MISMATCH_DETECTED",invalid_chain_links:1};
 const r=evaluatePaperProofGate(evidence(),bad);
 assert.equal(r.state,"INTEGRITY_BLOCKED");
 assert.equal(selected(r,"LOCAL_CHAIN_INTEGRITY"),"FAIL");
 assert.equal(evaluatePaperProofGate(evidence(),{...audit(),chain_head_sha256:"garbage"}).state,"INTEGRITY_BLOCKED");
 assert.equal(evaluatePaperProofGate(evidence(),{...audit(),tagged_events:400}).state,"INTEGRITY_BLOCKED");
});
test("V119 distinguishes time, trade count, coverage, freshness and version gaps",()=>{
 const cases=[
  [{...evidence(),observed_days:29},"EARLY_SAMPLE","WINDOW_30_DAYS"],
  [{...evidence(),full_closed_count:99},"EARLY_SAMPLE","SAMPLE_100_CLOSES"],
  [{...evidence(),minute_coverage_pct:94.99},"EARLY_SAMPLE","MINUTE_COVERAGE_95"],
  [{...evidence(),minute_coverage_pct:null},"EARLY_SAMPLE","MINUTE_COVERAGE_95"],
  [{...evidence(),feed_fresh:false,forward_sample_minimums_met:false},"SOURCE_DEGRADED","SOURCE_FRESHNESS"],
 ];
 for(const [source,state,name] of cases){
  const r=evaluatePaperProofGate(source,audit());
  assert.equal(r.state,state);
  assert.notEqual(selected(r,name),"PASS");
  assert.equal(r.eligible_for_real_trading,false);
 }
 assert.equal(evaluatePaperProofGate({...evidence(),forward_sample_minimums_met:false},audit()).state,"EARLY_SAMPLE");
 assert.equal(evaluatePaperProofGate(evidence(),{...audit(),unversioned_events:1,tagged_events:299}).state,"EVIDENCE_MISSING");
 assert.equal(evaluatePaperProofGate(evidence(),{...audit(),local_integrity:"NO_V117_EVENTS",recorded_events:0,tagged_events:0,chain_head_sha256:null}).state,"EVIDENCE_MISSING");
});
test("V119 wired to owner/public Paper evidence and existing audit RPC; no new order routes",()=>{
 const auditUI=readFileSync(new URL("../src/components/charts/veto-charts-v117-audit.tsx",import.meta.url),"utf8");
 const evidenceUI=readFileSync(new URL("../src/components/charts/veto-charts-v115-evidence.tsx",import.meta.url),"utf8");
 assert.match(auditUI,/data-v119-paper-proof-gate/);
 assert.match(auditUI,/evaluatePaperProofGate\(evidenceSummary,status\)/);
 assert.match(auditUI,/veto_chart_paper_audit_status/);
 assert.match(evidenceUI,/evidenceSummary=\{data\}/);
 assert.match(evidenceUI,/veto_chart_paper_evidence/);
 assert.doesNotMatch(auditUI,/sendOrder|createOrder|privateKey|service_role/);
});


test("V119 never passes incomplete event accounting or contradictory empty-chain receipts",()=>{
 for(const patch of [
  {tagged_events:1},
  {tagged_events:299,unversioned_events:0},
  {tagged_events:299,unversioned_events:2},
  {local_integrity:"NO_V117_EVENTS"},
  {local_integrity:"NO_V117_EVENTS",recorded_events:0,tagged_events:0},
 ]){
  const r=evaluatePaperProofGate(evidence(),{...audit(),...patch});
  assert.equal(r.state,"INTEGRITY_BLOCKED");
  assert.equal(r.eligible_for_real_trading,false);
  assert.equal(r.independent_proof,false);
 }
 assert.equal(evaluatePaperProofGate(evidence(),{...audit(),tagged_events:299,unversioned_events:1}).state,"EVIDENCE_MISSING");
});
