/**
 * VETO Charts V176 — distributed job lease boundary, QA-only.
 *
 * Operational claim != a new market observation. Tokens are generated
 * by Postgres inside a single atomic claim RPC; never in browser JS.
 * A claim is NOT a substitute for HMAC validation on each owner anchor.
 */
export const V176_CLAIM_MAX=6 as const;
export const V176_CLAIM_TTL_MS=180_000 as const;
export type V176LeasedDue={
 owner_user_id:string;
 signed_anchor:unknown;
 lease_token:string;
 lease_expires_at_ms:number;
};
const uuid=(x:unknown):x is string=>typeof x==="string"&&
 /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
export function validateV176LeasedDue(
 raw:unknown,nowMs:number,
):V176LeasedDue|null{
 if(!raw||typeof raw!=="object"||Array.isArray(raw)||
   !Number.isSafeInteger(nowMs)||nowMs<=0)return null;
 const r=raw as Record<string,unknown>;
 if(!uuid(r["owner_user_id"])||!uuid(r["lease_token"])||
    !Number.isSafeInteger(r["lease_expires_at_ms"])||
    (r["lease_expires_at_ms"] as number)<=nowMs||
    (r["lease_expires_at_ms"] as number)>nowMs+V176_CLAIM_TTL_MS+5_000||
    !r["signed_anchor"]||typeof r["signed_anchor"]!=="object"||
    Array.isArray(r["signed_anchor"]))return null;
 return {
  owner_user_id:r["owner_user_id"],
  signed_anchor:r["signed_anchor"],
  lease_token:r["lease_token"],
  lease_expires_at_ms:r["lease_expires_at_ms"] as number,
 };
}
