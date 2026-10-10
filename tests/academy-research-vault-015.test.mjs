import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {dirname,resolve} from "node:path";
import {createPrivateVaultSubmission,selectPrivateVaultHistory,
 VAULT_STATUS,VAULT_TABLE} from "../src/domain/education/review-vault-015.ts";

const digest="a".repeat(64),original="b".repeat(64),replication="c".repeat(64);
function review(){
 return {
  protocol:"VETO-RESEARCH-REPRODUCTION-014-v1",
  status:"MATHEMATICALLY_REPRODUCED_UNVERIFIED",
  sourceType:"UNVERIFIED_UPLOADED",
  winner:"EWMA_FAST_035",originalRows:450,confirmationRows:275,
  baselineMAE:.5,candidateMAE:.4,improvementMAE:.1,
  outcome:"EXPLORATORY_IMPROVEMENT_UNVERIFIED",
  receiptHash:digest,discoveryFileSha256:original,replicationFileSha256:replication,
  passingMathChecks:7,omittedExternalClaims:4,
  countedAttemptsClaim:6,
  checks:[
   ...Array.from({length:7},(_,i)=>({id:String(i),status:"REPRODUCED"})),
   ...Array.from({length:4},(_,i)=>({id:String(i+7),status:"NOT_ATTESTED"})),
  ],
  sourceAuthenticated:false,blindHoldoutAuthenticated:false,
  statisticalValidation:false,independentReviewerVerified:false,
  tradingAuthorized:false,automaticPromotion:false,
  decision:"MANUAL_RESEARCH_REVIEW_ONLY",
  secretRawPrices:[[1680000000,1000]],secretApiKey:"NEVER_UPLOAD",
 };
}
test("private vault stores only 12 bounded science-metadata fields, no raw prices or auth/rights overrides",()=>{
 const payload=createPrivateVaultSubmission(review());
 assert.equal(VAULT_TABLE,"veto_frontier_review_receipts");
 assert.equal(VAULT_STATUS,"USER_SUBMITTED_MATH_REPRODUCED_UNVERIFIED");
 assert.deepEqual(Object.keys(payload).sort(),[
  "baseline_mae","claimed_data_category","confirmation_observations",
  "discovery_file_sha256","frozen_mae","frozen_model","known_attempts_claim",
  "mae_improvement","original_observations","outcome",
  "receipt_sha256","replication_file_sha256",
 ].sort());
 assert.equal(JSON.stringify(payload).includes("NEVER_UPLOAD"),false);
 assert.equal(JSON.stringify(payload).includes("1680000000"),false);
 assert.equal("owner_user_id" in payload,false);
 assert.equal("created_at" in payload,false);
 assert.equal("trading_authorized" in payload,false);
 assert.equal("source_authenticated" in payload,false);
 assert.equal(payload.receipt_sha256,digest);
 assert.equal(payload.original_observations,450);
});
test("review cannot be submitted after altered source trust, trading permissions or claims",()=>{
 for(const patch of [
  {sourceAuthenticated:true},{blindHoldoutAuthenticated:true},
  {statisticalValidation:true},{independentReviewerVerified:true},
  {tradingAuthorized:true},{automaticPromotion:true},
  {decision:"TRADE_APPROVED"},
  {status:"VALIDATED_ALPHA"},
  {passedMathChecks:6,passingMathChecks:6},
  {omittedExternalClaims:0},
  {receiptHash:"fake"},
  {sourceType:"SIGNED_EXCHANGE"},
  {winner:"BUY_SIGNAL"},
  {originalRows:100},
  {confirmationRows:8000},
  {baselineMAE:NaN},
  {improvementMAE:8},
  {countedAttemptsClaim:1},
  {outcome:"NO_IMPROVEMENT"},
 ]){
  assert.throws(()=>createPrivateVaultSubmission({...review(),...patch}),Error);
 }
});
test("private history requires all irreversible RESEARCH_ONLY server flags",()=>{
 const row={
  id:"12345678-1234-1234-1234-123456789abc",
  owner_user_id:"22222222-2222-2222-2222-222222222222",
  created_at:"2026-10-10T11:00:00Z",
  protocol:"VETO-RESEARCH-REPRODUCTION-014-v1",
  receipt_sha256:digest,discovery_file_sha256:original,replication_file_sha256:replication,
  review_status:VAULT_STATUS,
  source_authenticated:false,independently_peer_reviewed:false,
  trading_authorized:false,auto_promotion_allowed:false,
  frozen_model:"EWMA_FAST_035",
 };
 assert.equal(selectPrivateVaultHistory([row]).length,1);
 assert.throws(()=>selectPrivateVaultHistory([{...row,source_authenticated:true}]),/not a safely classified/);
 assert.throws(()=>selectPrivateVaultHistory([{...row,review_status:"PEER_REVIEWED"}]),/not a safely classified/);
 assert.throws(()=>selectPrivateVaultHistory([{...row,trading_authorized:true}]),/not a safely classified/);
});
test("migration enforces owner-only RLS, user-only INSERT, never modifies source market tables",()=>{
 const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
 const sql=readFileSync(resolve(root,"supabase/migrations/20261010150000_frontier_private_review_receipts.sql"),"utf8");
 assert.match(sql,/enable row level security/i);
 assert.match(sql,/force row level security/i);
 assert.match(sql,/for select to authenticated/i);
 assert.match(sql,/for insert to authenticated/i);
 assert.match(sql,/owner_user_id = \(select auth\.uid\(\)\)/i);
 assert.match(sql,/revoke all on table public\.veto_frontier_review_receipts from public, anon, authenticated/i);
 assert.match(sql,/grant insert \(/i);
 assert.doesNotMatch(sql,/grant (update|delete|all)\s+on\s+table\s+public\.veto_frontier_review_receipts/i);
 assert.doesNotMatch(sql,/security definer/i);
 assert.doesNotMatch(sql,/create policy.*to anon/i);
 assert.doesNotMatch(sql,/\b(drop table|truncate table|alter table public\.veto_live_decision_history)\b/i);
 assert.match(sql,/independently_peer_reviewed boolean not null default false check \(independently_peer_reviewed = false\)/);
});
