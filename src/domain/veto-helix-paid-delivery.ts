/**
 * A pure, testable receipt-to-access contract for HELIX Private.
 * Neither a signed-in user, a provider status string nor the PRO mirror
 * is enough. This is only called on owner-bound data read on the server.
 */
import {resolveHelixPrivateAccess} from "./veto-helix-paid-access.ts";
import {chartsFixedPriceCents,chartsProviderPaymentId} from "./veto-charts-payment-protocol.ts";

export type HelixPaidDelivery={
 paid:boolean;
 paidTermActive:boolean;
 accessGranted:boolean;
 integrityOk:boolean;
};
const pending:HelixPaidDelivery={paid:false,paidTermActive:false,accessGranted:false,integrityOk:true};
const invalid:HelixPaidDelivery={paid:false,paidTermActive:false,accessGranted:false,integrityOk:false};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function resolveHelixPaidDelivery(
 ownerId:string,order:unknown,membership:unknown,nowMs=Date.now(),
):HelixPaidDelivery{
 if(!UUID.test(ownerId)||!Number.isSafeInteger(nowMs)||nowMs<=0||
    !order||typeof order!=="object"||Array.isArray(order))return invalid;
 const row=order as Record<string,unknown>;
 if(row["user_id"]!==ownerId||row["plan_code"]!=="HELIX"||
    row["billing_cycle"]!=="monthly"||
    row["price_usd_cents"]!==chartsFixedPriceCents("HELIX","monthly")||
    typeof row["order_id"]!=="string"||
    !row["order_id"].startsWith("vc_helix_monthly_")||
    !UUID.test(row["order_id"].slice("vc_helix_monthly_".length)))return invalid;
 if(row["status"]!=="finished")return pending;
 if(!chartsProviderPaymentId(row["provider_payment_id"])||
    typeof row["completed_at"]!=="string"||
    !Number.isFinite(Date.parse(row["completed_at"])))return invalid;
 const from=typeof row["paid_period_from"]==="string"?Date.parse(row["paid_period_from"]):NaN;
 const until=typeof row["paid_period_until"]==="string"?Date.parse(row["paid_period_until"]):NaN;
 if(!Number.isFinite(from)||!Number.isFinite(until)||until<=from)return invalid;
 // A prepaid renewal may begin later, but the owner must already have a
 // current active HELIX membership if this is to count as delivered.
 const paidTermActive=until>nowMs;
 const granted=paidTermActive&&resolveHelixPrivateAccess(ownerId,membership,nowMs)==="GRANTED";
 return {paid:true,paidTermActive,accessGranted:granted,integrityOk:true};
}
