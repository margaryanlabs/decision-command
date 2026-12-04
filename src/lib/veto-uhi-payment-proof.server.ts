import "@tanstack/react-start/server-only";
import {chartsServiceClient,chartsServiceReady,verifyChartsOwner} from "./veto-charts-billing.server";
import {projectUhiPaymentProof,type UhiPaymentProof} from "../domain/veto-uhi-payment-proof";

export type UhiProofResult={state:"VERIFIED_CANDIDATE";proof:UhiPaymentProof}
 | {state:"DISABLED"|"AUTH_REQUIRED"|"NO_ELIGIBLE_PAYMENT"|"UNAVAILABLE"};

/** Read-only proof candidate. Not a public route, not a grant, not an
 * entitlement and not a wallet mutation. Recheck in an atomic lifecycle
 * transaction before any eventual activation. No merchant API call.
 */
export async function readUhiPaymentProof(request:Request,verifiedActor:string):Promise<UhiProofResult>{
 if(process.env["VETO_UHI_PAYMENT_PROOF_ENABLED"]!=="true")return {state:"DISABLED"};
 if(!chartsServiceReady())return {state:"UNAVAILABLE"};
 try{
  const owner=await verifyChartsOwner(request);
  if(!owner||owner.id!==verifiedActor)return {state:"AUTH_REQUIRED"};
  const db=chartsServiceClient();
  const m=await db.from("vc_billing_memberships")
   .select("user_id,plan_code,billing_cycle,status,active_from,active_until,source_order_id")
   .eq("user_id",owner.id).maybeSingle();
  if(m.error)return {state:"UNAVAILABLE"};
  if(!m.data||typeof m.data.source_order_id!=="string"
   ||!["PLUS","PRO"].includes(m.data.plan_code)||m.data.billing_cycle!=="monthly")
   return {state:"NO_ELIGIBLE_PAYMENT"};
  const o=await db.from("vc_billing_orders")
   .select("user_id,order_id,plan_code,billing_cycle,status,price_currency,price_usd_cents,pay_currency,pay_amount,provider_payment_id,completed_at,paid_period_from,paid_period_until")
   .eq("user_id",owner.id).eq("order_id",m.data.source_order_id).maybeSingle();
  if(o.error)return {state:"UNAVAILABLE"};
  if(!o.data||o.data.status!=="finished"||!o.data.provider_payment_id)return {state:"NO_ELIGIBLE_PAYMENT"};
  const e=await db.from("vc_billing_events").select("order_id,provider_payment_id,state")
   .eq("order_id",o.data.order_id).eq("provider_payment_id",o.data.provider_payment_id)
   .eq("state","finished").limit(1);
  if(e.error)return {state:"UNAVAILABLE"};
  const proof=projectUhiPaymentProof(owner.id,m.data,o.data,e.data?.[0],Date.now());
  return proof?{state:"VERIFIED_CANDIDATE",proof}:{state:"NO_ELIGIBLE_PAYMENT"};
 }catch{return {state:"UNAVAILABLE"};}
}
