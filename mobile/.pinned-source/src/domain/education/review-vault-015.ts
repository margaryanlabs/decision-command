/**
 * Research vault 015. This is an explicit, authenticated user's PRIVATE
 * submission of an already browser-replayed Evidence Review 014 receipt.
 *
 * Database row is a claim of local numerical reproducibility ONLY, and is
 * never scientific attestation or independent review. Do not persist raw
 * user prices or private details in this metadata table.
 */
import type {EvidenceReview014} from "./evidence-review-014.ts";

export const VAULT_TABLE="veto_frontier_review_receipts" as const;
export const VAULT_STATUS="USER_SUBMITTED_MATH_REPRODUCED_UNVERIFIED" as const;
export type ReviewVaultInsert={
  receipt_sha256:string;
  discovery_file_sha256:string;
  replication_file_sha256:string;
  claimed_data_category:"SYNTHETIC"|"CLAIMED_PUBLIC_MARKET"|"UNVERIFIED_UPLOADED";
  frozen_model:"EWMA_FAST_035"|"EWMA_SLOW_008"|"SMA30_ABS_RETURN";
  original_observations:number;
  confirmation_observations:number;
  baseline_mae:number;
  frozen_mae:number;
  mae_improvement:number;
  outcome:"NO_IMPROVEMENT"|"UNSTABLE_IMPROVEMENT"|"EXPLORATORY_IMPROVEMENT_UNVERIFIED";
  known_attempts_claim:number;
};
export type ReviewVaultRow=ReviewVaultInsert&{
  id:string;
  owner_user_id:string;
  created_at:string;
  protocol:"VETO-RESEARCH-REPRODUCTION-014-v1";
  local_calculation_checks:7;
  unverified_external_claims:4;
  review_status:typeof VAULT_STATUS;
  source_authenticated:false;
  independently_peer_reviewed:false;
  trading_authorized:false;
  auto_promotion_allowed:false;
};
const sha=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const validNumber=(n:unknown,min:number,max:number):n is number=>
 typeof n==="number"&&Number.isFinite(n)&&n>=min&&n<=max;
function numeric(value:number){
 return Number(value.toFixed(10));
}
export function createPrivateVaultSubmission(r:EvidenceReview014):ReviewVaultInsert{
 if(!r||r.protocol!=="VETO-RESEARCH-REPRODUCTION-014-v1"||
   r.status!=="MATHEMATICALLY_REPRODUCED_UNVERIFIED"||
   r.sourceAuthenticated!==false||r.blindHoldoutAuthenticated!==false||
   r.statisticalValidation!==false||r.independentReviewerVerified!==false||
   r.tradingAuthorized!==false||r.automaticPromotion!==false||
   r.decision!=="MANUAL_RESEARCH_REVIEW_ONLY"||
   r.passingMathChecks!==7||r.omittedExternalClaims!==4||
   !Array.isArray(r.checks)||r.checks.length!==11||
   r.checks.filter(c=>c.status==="REPRODUCED").length!==7||
   r.checks.filter(c=>c.status==="NOT_ATTESTED").length!==4)
  throw new Error("Review is not eligible for private UNVERIFIED archival");
 if(!sha(r.receiptHash)||!sha(r.discoveryFileSha256)||!sha(r.replicationFileSha256))
  throw new Error("Malformed review evidence fingerprint");
 if(!["SYNTHETIC","CLAIMED_PUBLIC_MARKET","UNVERIFIED_UPLOADED"].includes(r.sourceType))
  throw new Error("Invalid source evidence category");
 if(!["EWMA_FAST_035","EWMA_SLOW_008","SMA30_ABS_RETURN"].includes(r.winner))
  throw new Error("Invalid frozen research model");
 if(!Number.isInteger(r.originalRows)||r.originalRows<200||r.originalRows>5000||
    !Number.isInteger(r.confirmationRows)||r.confirmationRows<200||r.confirmationRows>5000)
  throw new Error("Invalid sample count");
 if(!validNumber(r.baselineMAE,0,100000)||
    !validNumber(r.candidateMAE,0,100000)||
    !validNumber(r.improvementMAE,-100000,100000)||
    Math.abs(r.baselineMAE-r.candidateMAE-r.improvementMAE)>1e-7)
  throw new Error("Invalid MAE evidence");
 if(!Number.isInteger(r.countedAttemptsClaim)||r.countedAttemptsClaim<3||r.countedAttemptsClaim>150)
  throw new Error("Attempt count must be 3–150");
 if(!["NO_IMPROVEMENT","UNSTABLE_IMPROVEMENT","EXPLORATORY_IMPROVEMENT_UNVERIFIED"].includes(r.outcome))
  throw new Error("Invalid research outcome");
 if((r.improvementMAE<=0)!==(r.outcome==="NO_IMPROVEMENT"))
  throw new Error("Outcome contradicts the MAE difference");
 // Do not send an owner ID, server timestamp, peer review flags, or a user's
 // raw candles. The database computes owner_user_id from a verified JWT.
 return {
   receipt_sha256:r.receiptHash,
   discovery_file_sha256:r.discoveryFileSha256,
   replication_file_sha256:r.replicationFileSha256,
   claimed_data_category:r.sourceType,
   frozen_model:r.winner as ReviewVaultInsert["frozen_model"],
   original_observations:r.originalRows,
   confirmation_observations:r.confirmationRows,
   baseline_mae:numeric(r.baselineMAE),
   frozen_mae:numeric(r.candidateMAE),
   mae_improvement:numeric(r.improvementMAE),
   outcome:r.outcome as ReviewVaultInsert["outcome"],
   known_attempts_claim:r.countedAttemptsClaim,
 };
}
export function selectPrivateVaultHistory(rows:unknown):ReviewVaultRow[]{
 if(!Array.isArray(rows)||rows.length>100)throw new Error("Invalid vault history");
 return rows.map(raw=>{
  if(raw===null||typeof raw!=="object")throw new Error("Invalid receipt");
  const v=raw as Record<string,unknown>;
  if(!sha(v["receipt_sha256"])||!sha(v["discovery_file_sha256"])||
    !sha(v["replication_file_sha256"])||
    typeof v["id"]!=="string"||!/^[0-9a-f-]{36}$/.test(v["id"])||
    typeof v["created_at"]!=="string"||
    !Number.isFinite(Date.parse(v["created_at"]))||
    v["protocol"]!=="VETO-RESEARCH-REPRODUCTION-014-v1"||
    v["review_status"]!==VAULT_STATUS||
    v["source_authenticated"]!==false||
    v["independently_peer_reviewed"]!==false||
    v["trading_authorized"]!==false||v["auto_promotion_allowed"]!==false)
   throw new Error("Vault record is not a safely classified local claim");
  return v as unknown as ReviewVaultRow;
 });
}
