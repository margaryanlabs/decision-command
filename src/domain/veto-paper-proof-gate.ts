/**
 * VETO V119 / Paper Proof Gate.
 *
 * Cross-checks two existing, independently fetched server observations:
 * V115 paper performance evidence and V117 same-database hash-chain status.
 * This read-only descriptive screen NEVER registers a trial, certifies alpha,
 * verifies external immutability, or grants real order/model authority.
 */
export const PAPER_PROOF_GATE_VERSION="veto-paper-proof-gate/1.0" as const;
export type ProofGateState="PASS"|"FAIL"|"PENDING";
export type PaperGateName=
  "IDENTITY"|"SOURCE_FRESHNESS"|"WINDOW_30_DAYS"|"SAMPLE_100_CLOSES"|
  "MINUTE_COVERAGE_95"|"SERVER_SAMPLE_POLICY"|"LOCAL_CHAIN_INTEGRITY"|
  "EVALUATOR_VERSION"|"EXTERNAL_ATTESTATION"|"REAL_EXECUTION";
export type PaperGateItem={id:PaperGateName;state:ProofGateState;detail:string};
export type PaperProofSummary={
  id:string;public_observer:boolean;mode:string;schema_version:number;
  feed_fresh:boolean;forward_sample_minimums_met:boolean;
  observed_days:number;full_closed_count:number;minute_coverage_pct:number|null;
  last_observed_at:string|null;eligible_for_real_trading:false;
  independent_performance_proof:false;
};
export type PaperAuditSummary={
  run_id:string;public_observer:boolean;schema_version:1;mode:"PAPER_AUDIT_CHAIN_V117";
  recorded_events:number;invalid_chain_links:number;source_payload_mismatches:number;
  tagged_events:number;unversioned_events:number;chain_head_sha256:string|null;
  local_integrity:"NO_V117_EVENTS"|"MISMATCH_DETECTED"|"IN_DATABASE_CHAIN_MATCHES";
  external_immutable_archive_verified:false;eligible_for_real_trading:false;
};
export type PaperProofGate={
  version:typeof PAPER_PROOF_GATE_VERSION;
  state:"EVIDENCE_MISSING"|"INTEGRITY_BLOCKED"|"EARLY_SAMPLE"|"SOURCE_DEGRADED"|"DESCRIPTIVE_ONLY";
  gates:PaperGateItem[];reason:string;
  eligible_for_real_trading:false;independent_proof:false;
  trial_registered:false;
};
const number=(x:unknown):x is number=>typeof x==="number"&&Number.isFinite(x);
const nat=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0;
const hex=(x:unknown)=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const result=(state:PaperProofGate["state"],reason:string,gates:PaperGateItem[]):PaperProofGate=>
 ({version:PAPER_PROOF_GATE_VERSION,state,reason,gates,
  eligible_for_real_trading:false,independent_proof:false,trial_registered:false});
const gate=(id:PaperGateName,state:ProofGateState,detail:string):PaperGateItem=>({id,state,detail});

/** Same-run proof only. Never accept server-reported "READY" as real authority. */
export function evaluatePaperProofGate(
 evidence:PaperProofSummary|null,audit:PaperAuditSummary|null,
):PaperProofGate{
 if(!evidence||!audit)return result("EVIDENCE_MISSING","SERVER_EVIDENCE_OR_AUDIT_UNAVAILABLE",[
  gate("IDENTITY","PENDING","Both independent server receipts are required"),
  gate("EXTERNAL_ATTESTATION","PENDING","Independent timestamp and archive are not available"),
  gate("REAL_EXECUTION","PENDING","Paper fills do not attest real execution"),
 ]);
 const identity=!!evidence.id&&evidence.id===audit.run_id&&
  evidence.public_observer===audit.public_observer&&
  evidence.mode==="FORWARD_PAPER_EVIDENCE"&&evidence.schema_version===1&&
  audit.mode==="PAPER_AUDIT_CHAIN_V117"&&audit.schema_version===1&&
  evidence.eligible_for_real_trading===false&&
  evidence.independent_performance_proof===false&&
  audit.eligible_for_real_trading===false&&
  audit.external_immutable_archive_verified===false;
 const validNumbers=number(evidence.observed_days)&&evidence.observed_days>=0&&
  nat(evidence.full_closed_count)&&
  (evidence.minute_coverage_pct===null||
   number(evidence.minute_coverage_pct)&&
   evidence.minute_coverage_pct>=0&&evidence.minute_coverage_pct<=100)&&
  nat(audit.recorded_events)&&nat(audit.invalid_chain_links)&&
  nat(audit.source_payload_mismatches)&&nat(audit.tagged_events)&&
  nat(audit.unversioned_events)&&
  audit.tagged_events+audit.unversioned_events===audit.recorded_events&&
  (audit.chain_head_sha256===null||hex(audit.chain_head_sha256))&&
  typeof evidence.feed_fresh==="boolean"&&
  typeof evidence.forward_sample_minimums_met==="boolean"&&
  (evidence.last_observed_at===null||
   typeof evidence.last_observed_at==="string"&&
   Number.isFinite(Date.parse(evidence.last_observed_at)));
 if(!identity||!validNumbers)return result("INTEGRITY_BLOCKED","SOURCE_IDENTITY_OR_SCHEMA_CONFLICT",[
  gate("IDENTITY","FAIL","Source schema, run ownership, or sample numbers mismatch"),
  gate("EXTERNAL_ATTESTATION","PENDING","Independent archive not supplied"),
  gate("REAL_EXECUTION","PENDING","No real executions"),
 ]);
 const thirty=evidence.observed_days>=30,oneHundred=evidence.full_closed_count>=100;
 const cover=evidence.minute_coverage_pct!==null&&evidence.minute_coverage_pct>=95;
 const fresh=evidence.feed_fresh===true&&evidence.last_observed_at!==null;
 const chain=audit.local_integrity==="IN_DATABASE_CHAIN_MATCHES"&&
  audit.recorded_events>0&&audit.chain_head_sha256!==null&&
  audit.invalid_chain_links===0&&audit.source_payload_mismatches===0;
 const tampered=audit.local_integrity==="MISMATCH_DETECTED"||
  audit.invalid_chain_links>0||audit.source_payload_mismatches>0||
  (audit.local_integrity==="IN_DATABASE_CHAIN_MATCHES"&&!chain)||
  (audit.local_integrity==="NO_V117_EVENTS"&&(audit.recorded_events!==0||audit.chain_head_sha256!==null));
 const allSample=thirty&&oneHundred&&cover&&fresh;
 const sampleServer=evidence.forward_sample_minimums_met&&allSample;
 const versioned=chain&&audit.unversioned_events===0&&audit.tagged_events===audit.recorded_events;
 const gates:PaperGateItem[]=[
  gate("IDENTITY","PASS","Matched run ID, scope and read-only evidence schema"),
  gate("SOURCE_FRESHNESS",fresh?"PASS":"PENDING","Requires current, timestamped market observation"),
  gate("WINDOW_30_DAYS",thirty?"PASS":"PENDING","Observed days: "+evidence.observed_days.toFixed(2)+" / 30"),
  gate("SAMPLE_100_CLOSES",oneHundred?"PASS":"PENDING","Closed paper trades: "+evidence.full_closed_count+" / 100"),
  gate("MINUTE_COVERAGE_95",cover?"PASS":"PENDING",
    "Observed minute coverage: "+(evidence.minute_coverage_pct?.toFixed(2)??"—")+"% / 95%"),
  gate("SERVER_SAMPLE_POLICY",sampleServer?"PASS":"PENDING","Server eligibility remains research-only"),
  gate("LOCAL_CHAIN_INTEGRITY",chain?"PASS":tampered?"FAIL":"PENDING",
    "Prospective in-database audit, not independently immutable"),
  gate("EVALUATOR_VERSION",versioned?"PASS":"PENDING",
    "Unversioned audit events: "+audit.unversioned_events),
  gate("EXTERNAL_ATTESTATION","PENDING","No externally immutable or independently time-stamped trial proof"),
  gate("REAL_EXECUTION","PENDING","No real fills, funding/queue/capacity proof"),
 ];
 if(tampered)return result("INTEGRITY_BLOCKED","AUDIT_MISMATCH_OR_INVALID_LINK",gates);
 if(!thirty||!oneHundred||!cover)return result("EARLY_SAMPLE","MINIMUM_FORWARD_EVIDENCE_NOT_MET",gates);
 if(!fresh)return result("SOURCE_DEGRADED","MARKET_SOURCE_NOT_CURRENT",gates);
 if(!sampleServer)return result("EARLY_SAMPLE","SERVER_RESEARCH_POLICY_NOT_MET",gates);
 if(!chain||!versioned)return result("EVIDENCE_MISSING","NO_COMPLETE_VERSIONED_LOCAL_AUDIT",gates);
 return result("DESCRIPTIVE_ONLY","NO_INDEPENDENT_PROOF_OR_REAL_EXECUTION",gates);
}
