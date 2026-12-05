/** UHI pack receipt admission. Pure contract, no checkout, wallet mutation,
 * entitlement, HTTP, or claim that a browser/IPN payload proves payment.
 * Only trusted server-owned order and independently fetched merchant receipt.
 */
import {chartsCryptoAmount,chartsProviderPaymentId,parseUsdCents} from "./veto-charts-payment-protocol.ts";

export const UHI_PACK_PRICE_CENTS = Object.freeze({1000:399,5000:1500,10000:2900,25000:6900} as const);
export type UhiPackCredits=keyof typeof UHI_PACK_PRICE_CENTS;
export const UHI_PACK_POLICY_REVISION="uhi-pack-20261204-v1";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const CURRENCIES=["usdttrc20","usdterc20","btc","eth"] as const;
const record=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const isSku=(v:unknown):v is UhiPackCredits=>typeof v==="number"&&Object.hasOwn(UHI_PACK_PRICE_CENTS,v);
export function packPriceCents(credits:unknown):number|null {
 return isSku(credits)?UHI_PACK_PRICE_CENTS[credits]:null;
}
export function packOrderId(credits:unknown,nonce:unknown):string|null {
 return isSku(credits)&&typeof nonce==="string"&&UUID.test(nonce)?`uhi_pack_${credits}_${nonce}`:null;
}
export type PackProof={
 owner:string;orderId:string;credits:UhiPackCredits;priceCents:number;
 policyRevision:typeof UHI_PACK_POLICY_REVISION;provider:"NOWPAYMENTS";
 providerPaymentId:string;state:"finished"|"refunded";
};
export type PackVerification={ok:true;proof:PackProof}|{ok:false;reason:string};
const deny=(reason:string):PackVerification=>({ok:false,reason});

/** The verifiedOwner and checks are server assertions, not public parameters.
 * This only projects a candidate; persisted uniqueness, signed notification
 * verification, authoritative settlement and atomic grant are separate gates.
 */
export function verifyUhiPackReceipt(verifiedOwner:unknown,stored:unknown,receipt:unknown,checks:unknown):PackVerification {
 if(!record(checks)||checks["ipnSignatureVerified"]!==true||checks["receiptFetchedServerSide"]!==true)
  return deny("UNVERIFIED_SOURCE");
 if(typeof verifiedOwner!=="string"||!UUID.test(verifiedOwner)||!record(stored)||stored["user_id"]!==verifiedOwner)
  return deny("OWNER_MISMATCH");
 if(!record(receipt)||!isSku(stored["credits"])||typeof stored["order_id"]!=="string"||
  stored["order_id"]!==packOrderId(stored["credits"],stored["order_id"].split("_").at(-1))||
  stored["policy_revision"]!==UHI_PACK_POLICY_REVISION||stored["provider"]!=="NOWPAYMENTS"||
  stored["price_currency"]!=="usd"||stored["price_usd_cents"]!==packPriceCents(stored["credits"])||
  typeof stored["pay_currency"]!=="string"||!(CURRENCIES as readonly string[]).includes(stored["pay_currency"]))
  return deny("INVALID_PACK_ORDER");
 const paymentId=chartsProviderPaymentId(stored["provider_payment_id"]);
 const quote=chartsCryptoAmount(stored["pay_amount"]);
 if(!paymentId||quote===null)return deny("INVALID_STORED_QUOTE");
 if(receipt["order_id"]!==stored["order_id"]||chartsProviderPaymentId(receipt["payment_id"])!==paymentId)
  return deny("PAYMENT_BINDING_MISMATCH");
 if(receipt["price_currency"]!=="usd"||parseUsdCents(receipt["price_amount"])!==stored["price_usd_cents"]||
  receipt["pay_currency"]!==stored["pay_currency"]||chartsCryptoAmount(receipt["pay_amount"])!==quote)
  return deny("RECEIPT_PRICE_MISMATCH");
 const state=receipt["payment_status"];
 if(state==="finished"){
  if(typeof stored["status"]!=="string"||!["waiting","confirming","confirmed","sending","partially_paid","finished"].includes(stored["status"]))
   return deny("STATE_TRANSITION");
  const paid=chartsCryptoAmount(receipt["actually_paid"]);
  if(paid===null||paid<quote)return deny("UNDERPAID");
 }else if(state==="refunded"){
  // Verified refund may arrive before local finished/grant. Persisting the
  // refund tombstone must not require an already granted lot.
  if(typeof stored["status"]!=="string"||!["created","waiting","confirming","confirmed","sending","partially_paid","finished","refunded"].includes(stored["status"]))
   return deny("STATE_TRANSITION");
 }else return deny("UNSETTLED_RECEIPT");
 return {ok:true,proof:{owner:verifiedOwner,orderId:stored["order_id"],credits:stored["credits"],
  priceCents:UHI_PACK_PRICE_CENTS[stored["credits"]],policyRevision:UHI_PACK_POLICY_REVISION,
  provider:"NOWPAYMENTS",providerPaymentId:paymentId,state}};
}
