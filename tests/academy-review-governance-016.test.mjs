import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {dirname,resolve} from "node:path";
import {
  REVIEW_REQUESTS_TABLE,REVIEW_RESPONSES_TABLE,REVIEW_DISPOSITIONS,
  makeReviewInvitation,makeReviewResponse,parseReviewInvitations,parseReviewResponses,
} from "../src/domain/education/review-governance-016.ts";
const a="11111111-1111-4111-8111-111111111111";
const b="22222222-2222-4222-8222-222222222222";
const c="33333333-3333-4333-8333-333333333333";
const sha="a".repeat(64),date="2026-10-10T12:00:00.000Z";
const receipt={
  id:c,owner_user_id:a,receipt_sha256:sha,
  review_status:"USER_SUBMITTED_MATH_REPRODUCED_UNVERIFIED",
  source_authenticated:false,trading_authorized:false,
};
const request={
  id:c,receipt_id:c,receipt_sha256:sha,owner_user_id:a,
  reviewer_user_id:b,created_at:date,scope:"RECEIPT_METADATA_ONLY",
  reviewer_identity_verified:false,scientific_validation:false,trading_authorized:false,
};
const response={
  id:c,request_id:c,reviewer_user_id:b,created_at:date,
  disposition:"METHOD_LIMITATIONS_NOTED",review_note:"The report is only local self-replay.",
  status:"ACCOUNT_SUBMITTED_OPINION_UNVERIFIED",
  independently_verified:false,source_authenticated:false,trading_authorized:false,
};
test("only owner may send metadata-only invite to another UUID, with no authority or raw data",()=>{
  assert.equal(REVIEW_REQUESTS_TABLE,"veto_frontier_review_requests");
  assert.equal(REVIEW_RESPONSES_TABLE,"veto_frontier_review_responses");
  const payload=makeReviewInvitation(receipt,b,a);
  assert.deepEqual(payload,{receipt_id:c,receipt_sha256:sha,reviewer_user_id:b});
  assert.equal("owner_user_id" in payload,false);
  assert.equal("created_at" in payload,false);
  for(const args of [
    [receipt,a,a],
    [receipt,"invalid",a],
    [receipt,b,b],
    [{...receipt,owner_user_id:b},b,a],
    [{...receipt,source_authenticated:true},b,a],
    [{...receipt,trading_authorized:true},b,a],
    [{...receipt,review_status:"PEER_REVIEWED"},b,a],
  ])assert.throws(()=>makeReviewInvitation(...args),Error);
});
test("recipient can append exactly one constrained noncertifying opinion, not owner",()=>{
 assert.deepEqual(REVIEW_DISPOSITIONS,[
  "DECLINED","INSUFFICIENT_EVIDENCE","METHOD_LIMITATIONS_NOTED","METADATA_READ_UNVERIFIED",
 ]);
 assert.deepEqual(makeReviewResponse(request,"METHOD_LIMITATIONS_NOTED","Check independent data.",b),{
  request_id:c,disposition:"METHOD_LIMITATIONS_NOTED",review_note:"Check independent data.",
 });
 assert.throws(()=>makeReviewResponse(request,"METADATA_READ_UNVERIFIED","",a),/not the invited/);
 assert.throws(()=>makeReviewResponse(request,"VALIDATED_ALPHA","",b),/No scientifically/);
 assert.throws(()=>makeReviewResponse(request,"INSUFFICIENT_EVIDENCE","x".repeat(1201),b),/1200/);
 assert.throws(()=>makeReviewResponse({...request,scientific_validation:true},"DECLINED","",b),/invited/);
});
test("read models reject fake authority, self-invitations, malformed identities",()=>{
 assert.deepEqual(parseReviewInvitations([request]),[request]);
 assert.deepEqual(parseReviewResponses([response]),[response]);
 assert.throws(()=>parseReviewInvitations([{...request,owner_user_id:b}]),/invalid contract/);
 assert.throws(()=>parseReviewInvitations([{...request,scientific_validation:true}]),/invalid contract/);
 assert.throws(()=>parseReviewInvitations([{...request,scope:"FULL_PRIVATE_DATA"}]),/invalid contract/);
 assert.throws(()=>parseReviewResponses([{...response,status:"VALIDATED"}]),/cannot assert/);
 assert.throws(()=>parseReviewResponses([{...response,source_authenticated:true}]),/cannot assert/);
 assert.throws(()=>parseReviewResponses([{...response,trading_authorized:true}]),/cannot assert/);
 assert.throws(()=>parseReviewResponses([{...response,review_note:"x".repeat(1201)}]),/cannot assert/);
});
test("Postgres schema uses explicit owner+recipient RLS, UUID FKs, append-only column INSERT, never trade approval",()=>{
 const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
 const sql=readFileSync(resolve(root,"supabase/migrations/20261010180000_frontier_governance_reviews_016.sql"),"utf8");
 for(const table of [REVIEW_REQUESTS_TABLE,REVIEW_RESPONSES_TABLE]){
  assert.match(sql,new RegExp("create table if not exists public\\."+table,"i"));
  assert.match(sql,new RegExp("alter table public\\."+table+" enable row level security","i"));
  assert.match(sql,new RegExp("alter table public\\."+table+" force row level security","i"));
  assert.match(sql,new RegExp("revoke all on public\\."+table+" from public, anon, authenticated","i"));
  assert.doesNotMatch(sql,new RegExp("grant (?:all|update|delete) on public\\."+table,"i"));
 }
 assert.match(sql,/references auth\.users\(id\) on delete cascade/);
 assert.match(sql,/check \(owner_user_id <> reviewer_user_id\)/);
 assert.match(sql,/unique\(receipt_id, reviewer_user_id\)/);
 assert.match(sql,/unique\(request_id, reviewer_user_id\)/);
 assert.match(sql,/for insert to authenticated/);
 assert.match(sql,/reviewer_user_id = \(select auth\.uid\(\)\)/);
 assert.match(sql,/scope = 'RECEIPT_METADATA_ONLY'/);
 assert.match(sql,/independently_verified = false/);
 assert.match(sql,/source_authenticated = false/);
 assert.match(sql,/trading_authorized = false/);
 assert.match(sql,/veto_frontier_review_requests\.receipt_sha256/);
 assert.match(sql,/veto_frontier_review_responses\.request_id/);
 assert.doesNotMatch(sql,/security definer|create policy.*to anon/);
 assert.doesNotMatch(sql,/\b(drop table|truncate table|alter table public\.veto_live_decision_history)\b/i);
});
