/**
 * Financial Frontier / Governance 016.
 *
 * Two distinct VETO Auth accounts can exchange *metadata-only* reviewer
 * invitations and append a single bounded opinion. This is NOT academic
 * peer review, scientific validation, identity attestation, or trading
 * admission. The Postgres RLS policies are the true enforcement boundary.
 */
import type {ReviewVaultRow} from "./review-vault-015.ts";

export const REVIEW_REQUESTS_TABLE="veto_frontier_review_requests" as const;
export const REVIEW_RESPONSES_TABLE="veto_frontier_review_responses" as const;
export const REVIEW_SCOPE="RECEIPT_METADATA_ONLY" as const;
export const REVIEW_STATUS="ACCOUNT_SUBMITTED_OPINION_UNVERIFIED" as const;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const sha=/^[a-f0-9]{64}$/;
export const REVIEW_DISPOSITIONS=[
  "DECLINED",
  "INSUFFICIENT_EVIDENCE",
  "METHOD_LIMITATIONS_NOTED",
  "METADATA_READ_UNVERIFIED",
] as const;
export type ReviewDisposition=(typeof REVIEW_DISPOSITIONS)[number];
export type ReviewRequest={
  id:string;
  owner_user_id:string;
  reviewer_user_id:string;
  receipt_id:string;
  receipt_sha256:string;
  created_at:string;
  scope:typeof REVIEW_SCOPE;
  reviewer_identity_verified:false;
  scientific_validation:false;
  trading_authorized:false;
};
export type ReviewResponse={
  id:string;
  request_id:string;
  reviewer_user_id:string;
  created_at:string;
  disposition:ReviewDisposition;
  review_note:string;
  status:typeof REVIEW_STATUS;
  independently_verified:false;
  source_authenticated:false;
  trading_authorized:false;
};
export type ReviewInvitationInsert={
  receipt_id:string;receipt_sha256:string;reviewer_user_id:string;
};
export type ReviewResponseInsert={
  request_id:string;disposition:ReviewDisposition;review_note:string;
};
function fail(error:string):never{throw new Error(error);}
export function makeReviewInvitation(
  receipt:ReviewVaultRow,reviewerUserId:string,ownUserId:string
):ReviewInvitationInsert{
  if(!uuid.test(ownUserId)||!uuid.test(reviewerUserId))fail("Invalid VETO member ID");
  if(reviewerUserId.toLowerCase()===ownUserId.toLowerCase())
    fail("Owner cannot review their own receipt");
  if(!receipt||!uuid.test(receipt.id)||receipt.owner_user_id.toLowerCase()!==ownUserId.toLowerCase()||
    !sha.test(receipt.receipt_sha256)||receipt.review_status!=="USER_SUBMITTED_MATH_REPRODUCED_UNVERIFIED"||
    receipt.source_authenticated!==false||receipt.trading_authorized!==false)
    fail("Only your own unverified private receipt can be shared for metadata review");
  return {receipt_id:receipt.id,receipt_sha256:receipt.receipt_sha256,reviewer_user_id:reviewerUserId};
}
export function makeReviewResponse(
  invitation:ReviewRequest,disposition:ReviewDisposition,
  note:string,currentUserId:string
):ReviewResponseInsert{
  if(!invitation||!uuid.test(currentUserId)||
    !uuid.test(invitation.id)||invitation.reviewer_user_id.toLowerCase()!==currentUserId.toLowerCase()||
    invitation.owner_user_id.toLowerCase()===currentUserId.toLowerCase()||
    invitation.scope!==REVIEW_SCOPE||
    invitation.reviewer_identity_verified!==false||
    invitation.scientific_validation!==false||
    invitation.trading_authorized!==false)
    fail("This member is not the invited metadata reviewer");
  if(!REVIEW_DISPOSITIONS.includes(disposition))fail("No scientifically validated approval disposition exists");
  if(typeof note!=="string"||note.length>1200)fail("Review note must contain at most 1200 characters");
  return {request_id:invitation.id,disposition,review_note:note};
}
export function parseReviewInvitations(value:unknown):ReviewRequest[]{
  if(!Array.isArray(value)||value.length>60)fail("Review request set is invalid");
  return value.map(row=>{
    if(!row||typeof row!=="object")fail("Invalid review invitation");
    const v=row as Record<string,unknown>;
    if(!uuid.test(String(v["id"]))||!uuid.test(String(v["owner_user_id"]))||
      !uuid.test(String(v["reviewer_user_id"]))||!uuid.test(String(v["receipt_id"]))||
      !sha.test(String(v["receipt_sha256"]))||!Number.isFinite(Date.parse(String(v["created_at"])))||
      v["scope"]!==REVIEW_SCOPE||v["reviewer_identity_verified"]!==false||
      v["scientific_validation"]!==false||v["trading_authorized"]!==false||
      v["owner_user_id"]===v["reviewer_user_id"])
      fail("Unverified invitation has invalid contract");
    return row as ReviewRequest;
  });
}
export function parseReviewResponses(value:unknown):ReviewResponse[]{
  if(!Array.isArray(value)||value.length>60)fail("Review response set is invalid");
  return value.map(row=>{
    if(!row||typeof row!=="object")fail("Invalid review response");
    const v=row as Record<string,unknown>;
    if(!uuid.test(String(v["id"]))||!uuid.test(String(v["reviewer_user_id"]))||
      !uuid.test(String(v["request_id"]))||!Number.isFinite(Date.parse(String(v["created_at"])))||
      !REVIEW_DISPOSITIONS.includes(v["disposition"] as ReviewDisposition)||
      typeof v["review_note"]!=="string"||v["review_note"].length>1200||
      v["status"]!==REVIEW_STATUS||v["independently_verified"]!==false||
      v["source_authenticated"]!==false||v["trading_authorized"]!==false)
      fail("A user-submitted opinion cannot assert externally verified science");
    return row as ReviewResponse;
  });
}
