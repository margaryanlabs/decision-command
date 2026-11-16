/**
 * HELIX Private premium access. This is an entitlement decision, not a
 * trading permission: no user-paid tier can bypass exchange/capital gates.
 * Call with an owner-scoped row obtained server-side from Charts Supabase.
 */
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type HelixPaidAccess="GRANTED"|"MEMBERSHIP_REQUIRED";
export function resolveHelixPrivateAccess(
 ownerId:string, membership:unknown, nowMs=Date.now(),
):HelixPaidAccess{
 if(!UUID.test(ownerId)||!Number.isSafeInteger(nowMs)||nowMs<=0||
    !membership||typeof membership!=="object"||Array.isArray(membership))
   return "MEMBERSHIP_REQUIRED";
 const row=membership as Record<string,unknown>;
 if(row["user_id"]!==ownerId||row["plan_code"]!=="HELIX"||
    (row["status"]!=="active"&&row["status"]!=="cancel_at_period_end")||
    typeof row["active_from"]!=="string"||typeof row["active_until"]!=="string")
   return "MEMBERSHIP_REQUIRED";
 const from=Date.parse(row["active_from"]),until=Date.parse(row["active_until"]);
 return Number.isFinite(from)&&Number.isFinite(until)&&
   from<=nowMs&&until>nowMs&&until>from?"GRANTED":"MEMBERSHIP_REQUIRED";
}
