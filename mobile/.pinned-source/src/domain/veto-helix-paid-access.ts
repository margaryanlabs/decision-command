/**
 * HELIX Private premium access. This is an entitlement decision, not a
 * trading permission: no user-paid tier can bypass exchange/capital gates.
 * Call with an owner-scoped row obtained server-side from Charts Supabase.
 */
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type HelixPaidAccess="GRANTED"|"MEMBERSHIP_REQUIRED";

/** A specifically named operator-owned HELIX trial can be granted without
 * a self-payment. This is NOT a market release, verified exchange connection,
 * payment receipt, or a trading-risk override. Both flags must be server-side. */
export function exactOwnerHelixPilotAccess(
 ownerId:string,env:Readonly<Record<string,string|undefined>>,
):boolean{
 return UUID.test(ownerId)&&
  env["VETO_CHARTS_HELIX_OWNER_PILOT_APPROVED"]==="true"&&
  env["VETO_CHARTS_HELIX_OWNER_PILOT_OWNER_ID"]===ownerId;
}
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
