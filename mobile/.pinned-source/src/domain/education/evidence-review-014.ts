/**
 * Frontier Evidence Review 014 — independent *calculation replay* of a pair of
 * manually supplied 011 + 013 JSON exports. Deliberately NOT an independently
 * attested scientific peer review, source signature or proof of unseen holdout.
 *
 * This verifier cannot prove that the user supplied honest raw market data or
 * did not perform additional attempts outside the two provided files.
 */
import {replayDiscoveryCapsule} from "./discovery-capsule.ts";
import {freezeDiscoveryForReplication,evaluateReplication,REPLICATION_PROTOCOL,
  type FrozenReplicationPlan,type ReplicationEvidence} from "./replication-gate.ts";
import {DISCOVERY_PROTOCOL} from "./discovery-bench.ts";
import type {CsvSeries} from "./research-lab.ts";

export const REVIEW_PROTOCOL="VETO-RESEARCH-REPRODUCTION-014-v1" as const;
export const MAX_DISCOVERY_BYTES=700_000;
export const MAX_REPLICATION_BYTES=900_000;

export type ReviewCheck={
  id:"DISCOVERY_DIGEST"|"DISCOVERY_REPLAY"|"FROZEN_SELECTION"|
    "SOURCE_BOUNDARY"|"FUTURE_DATA_CADENCE"|"CONFIRMATION_REPLAY"|
    "RESEARCH_GOVERNANCE"|"EXTERNAL_PROVENANCE"|"COMPLETE_ATTEMPT_HISTORY"|
    "STATISTICAL_INFERENCE"|"TRADE_EXECUTION";
  status:"REPRODUCED"|"NOT_ATTESTED";
  note:string;
};

export type EvidenceReview014={
  protocol:typeof REVIEW_PROTOCOL;
  status:"MATHEMATICALLY_REPRODUCED_UNVERIFIED";
  discoverySha256:string;
  discoveryFileSha256:string;
  replicationFileSha256:string;
  completedAt:string;
  sourceType:"SYNTHETIC"|"CLAIMED_PUBLIC_MARKET"|"UNVERIFIED_UPLOADED";
  winner:string;
  originalRows:number;
  confirmationRows:number;
  confirmationFirstUtc:string;
  originalLastUtc:string;
  improvementMAE:number;
  candidateMAE:number;
  baselineMAE:number;
  outcome:string;
  countedAttemptsClaim:number;
  checks:ReviewCheck[];
  passingMathChecks:number;
  omittedExternalClaims:number;
  sourceAuthenticated:false;
  blindHoldoutAuthenticated:false;
  statisticalValidation:false;
  independentReviewerVerified:false;
  tradingAuthorized:false;
  automaticPromotion:false;
  decision:"MANUAL_RESEARCH_REVIEW_ONLY";
  receiptHash:string;
};

function must(condition:unknown,explanation:string):asserts condition{
  if(!condition)throw new Error("Evidence rejected: "+explanation);
}
function object(value:unknown,explanation:string):Record<string,unknown>{
  must(value!==null&&typeof value==="object"&&!Array.isArray(value),explanation);
  return value as Record<string,unknown>;
}
async function digestString(text:string){
  must(!!globalThis.crypto?.subtle,"local SHA-256 unavailable");
  const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("");
}
function decode(text:string,max:number,label:string):Record<string,unknown>{
  must(typeof text==="string"&&new TextEncoder().encode(text).byteLength<=max,
    label+" file exceeds limit");
  let parsed:unknown;
  try{parsed=JSON.parse(text);}catch{throw new Error("Evidence rejected: "+label+" is not valid JSON");}
  return object(parsed,label+" must be a JSON object");
}
function copyRows(value:unknown){
  must(Array.isArray(value)&&value.length>=200&&value.length<=5000,
    "confirmation requires 200–5000 price rows");
  return value.map((item,i)=>{
    must(Array.isArray(item)&&item.length===2,"invalid confirmation tuple at "+i);
    const [time,close]=item;
    must(Number.isSafeInteger(time)&&time>=0&&Number.isFinite(close)&&close>0,
      "invalid confirmation price or UTC at "+i);
    return {time:time as number,close:close as number};
  });
}
function same(a:unknown,b:unknown,reason:string){
  must(JSON.stringify(a)===JSON.stringify(b),reason);
}
function identity(plan:FrozenReplicationPlan){
  return {
    version:plan.version,protocol:plan.protocol,discoveryProtocol:plan.discoveryProtocol,
    frozenModel:plan.frozenModel,baseline:plan.baseline,
    sourceLastUtc:plan.sourceLastUtc,sourceFirstUtc:plan.sourceFirstUtc,
    sourceIntervalMs:plan.sourceIntervalMs,sourceRows:plan.sourceRows,
    selectionTrainingBoundary:plan.selectionTrainingBoundary,selectionTrainMae:plan.selectionTrainMae,
    sourceAuthentication:plan.sourceAuthentication,approval:plan.approval,
  };
}
function contentWithoutPairs(result:ReplicationEvidence,originalKind:CsvSeries["kind"]){
  // Files written by Replication Gate 013 explicitly omit all per-bar pairs
  // but contain a complete raw confirmation series. Reconstruct paired losses
  // anew and inspect the exact exported summary.
  return {...result,confirmationKind:originalKind,pairs:undefined};
}
export async function reviewEvidence014(
  originalCapsuleText:string,replicationExportText:string,
  completedAt=new Date().toISOString(),
):Promise<EvidenceReview014>{
  must(/^\d{4}-\d\d-\d\dT/.test(completedAt)&&Number.isFinite(Date.parse(completedAt)),
    "invalid local review clock");
  const capsuleDoc=decode(originalCapsuleText,MAX_DISCOVERY_BYTES,"discovery capsule");
  const replication=decode(replicationExportText,MAX_REPLICATION_BYTES,"replication report");
  const replay=await replayDiscoveryCapsule(originalCapsuleText);
  const originalSource=object(object(capsuleDoc["payload"],"discovery payload")["source"],"discovery source");
  const originalKind=originalSource["originalCategory"];
  must(["synthetic","uploaded","venue"].includes(String(originalKind)),
    "discovery original source category cannot be reconstructed");
  must(replication["protocol"]===REPLICATION_PROTOCOL.id,
    "unexpected replication protocol version");
  const claim=object(replication["sourceClaim"],"replication provenance claims");
  must(claim["authenticity"]==="NOT_VERIFIED",
    "replication cannot assert trusted source authentication");
  must(claim["original"]===originalSource["originalLabel"],
    "discovery and replication report refer to different source labels");
  must(typeof claim["confirmation"]==="string"&&claim["confirmation"].length<=110,
    "invalid confirmation source label");
  const plan=object(replication["plan"],"missing frozen model plan") as unknown as FrozenReplicationPlan;
  must(plan.sourceKind===originalKind,
    "replication plan source category contradicts discovery capsule");
  must(plan.approval==="RESEARCH_ONLY_NO_TRADING"&&
    plan.sourceAuthentication==="NOT_INDEPENDENTLY_VERIFIED",
    "unsafe plan governance claims");
  const originalPlan=freezeDiscoveryForReplication(replay.series);
  // Market venue/instrument metadata were NEVER in Capsule 011. They are
  // merely claims in Plan 013 and CANNOT be independently compared.
  same(identity(plan),identity(originalPlan),"frozen model or original-source boundary changed");
  must(plan.sourceKind!=="venue"||(
    typeof plan.sourceVenue==="string"&&plan.sourceVenue.length>0&&
    typeof plan.sourceInstrument==="string"&&plan.sourceInstrument.length>0&&
    typeof plan.sourceContract==="string"&&plan.sourceContract.length>0),
    "missing self-declared venue identity fields");
  must(plan.sourceKind==="venue"||
    (plan.sourceVenue===null&&plan.sourceInstrument===null&&plan.sourceContract===null),
    "non-venue source must not claim exchange credentials");
  const originalOutcome=object(replication["outcome"],"replication outcome");
  must(originalOutcome["protocol"]===REPLICATION_PROTOCOL.id,
    "reported outcome uses different protocol");
  must(originalOutcome["tradingAuthorized"]===false&&
    originalOutcome["autoPromotion"]===false&&
    originalOutcome["sourceAuthenticity"]==="UNVERIFIED"&&
    originalOutcome["control"]==="NOT_INDEPENDENTLY_VALIDATED",
    "unsafe or falsely certified evidence outcome");
  must(!Object.prototype.hasOwnProperty.call(originalOutcome,"pairs"),
    "review schema requires raw confirmation rows, not unexplained pair overrides");
  const claimedKind=originalOutcome["confirmationKind"];
  must(["synthetic","uploaded","venue"].includes(String(claimedKind)),
    "invalid claimed confirmation source kind");
  // The report format lacks signed confirmation-venue identity; use uploaded
  // for replay even when original file claims a venue, so the verifier NEVER
  // creates a counterfeit exchange authenticity assertion.
  const confirmation:CsvSeries={
    kind:"uploaded",label:claim["confirmation"] as string,
    rows:copyRows(replication["confirmationRows"]),
  };
  const family=originalOutcome["testsCounted"];
  must(Number.isSafeInteger(family)&&typeof family==="number"&&family>=3&&family<=150,
    "invalid claimed research attempt family");
  const recomputed=evaluateReplication(plan,confirmation,family);
  const expected=contentWithoutPairs(recomputed,claimedKind as CsvSeries["kind"]);
  same(originalOutcome,expected,"numerical replication summary did not reproduce");
  same(originalOutcome["plan"],plan,"embedded frozen plan contradicts report header");
  // Only local self-consistency can be proved. A forged data file can be
  // rewritten with a valid checksum and a matching model result.
  const checks:ReviewCheck[]=[
    {id:"DISCOVERY_DIGEST",status:"REPRODUCED",
      note:"Discovery capsule content matches its SHA-256 corruption checksum; this is not an issuer signature."},
    {id:"DISCOVERY_REPLAY",status:"REPRODUCED",
      note:"Discovery 011 candidate selection and OOS metrics recomputed from supplied closes."},
    {id:"FROZEN_SELECTION",status:"REPRODUCED",
      note:"Frozen candidate, training MAE and original time boundaries match the Discovery 011 file."},
    {id:"SOURCE_BOUNDARY",status:"REPRODUCED",
      note:"Confirmation starts strictly after all original supplied observations."},
    {id:"FUTURE_DATA_CADENCE",status:"REPRODUCED",
      note:"Confirmation bars are positive and uniform with exactly the original interval."},
    {id:"CONFIRMATION_REPLAY",status:"REPRODUCED",
      note:"Paired next-bar forecasts, MAE, block-sign illustration and attempt multiplier recomputed."},
    {id:"RESEARCH_GOVERNANCE",status:"REPRODUCED",
      note:"Both supplied contracts forbid trading, automatic promotion and independent validation claims."},
    {id:"EXTERNAL_PROVENANCE",status:"NOT_ATTESTED",
      note:"Neither file proves real exchange origin, matching venue contracts or source authenticity."},
    {id:"COMPLETE_ATTEMPT_HISTORY",status:"NOT_ATTESTED",
      note:"Previous attempts and claimed test-family size are self-declared, not independently audited."},
    {id:"STATISTICAL_INFERENCE",status:"NOT_ATTESTED",
      note:"The block-sign assumptions, dependence and unseen-holdout status are unverified."},
    {id:"TRADE_EXECUTION",status:"NOT_ATTESTED",
      note:"No direction, execution price, transaction costs or trading authorization established."},
  ];
  const basic={
    protocol:REVIEW_PROTOCOL,
    status:"MATHEMATICALLY_REPRODUCED_UNVERIFIED" as const,
    discoverySha256:replay.sha256,
    discoveryFileSha256:await digestString(originalCapsuleText),
    replicationFileSha256:await digestString(replicationExportText),
    completedAt,
    sourceType:(originalKind==="synthetic"||claimedKind==="synthetic"
      ?"SYNTHETIC":originalKind==="venue"||claimedKind==="venue"
        ?"CLAIMED_PUBLIC_MARKET":"UNVERIFIED_UPLOADED") as EvidenceReview014["sourceType"],
    winner:plan.frozenModel,originalRows:replay.series.rows.length,
    confirmationRows:confirmation.rows.length,
    confirmationFirstUtc:new Date(confirmation.rows[0]!.time).toISOString(),
    originalLastUtc:new Date(plan.sourceLastUtc).toISOString(),
    improvementMAE:recomputed.improvementMAE,
    candidateMAE:recomputed.frozenMAE,baselineMAE:recomputed.baselineMAE,
    outcome:recomputed.verdict,countedAttemptsClaim:family,
    checks,passingMathChecks:checks.filter(c=>c.status==="REPRODUCED").length,
    omittedExternalClaims:checks.filter(c=>c.status==="NOT_ATTESTED").length,
    sourceAuthenticated:false as const,blindHoldoutAuthenticated:false as const,
    statisticalValidation:false as const,independentReviewerVerified:false as const,
    tradingAuthorized:false as const,automaticPromotion:false as const,
    decision:"MANUAL_RESEARCH_REVIEW_ONLY" as const,
  };
  return {...basic,receiptHash:await digestString(JSON.stringify(basic))};
}
