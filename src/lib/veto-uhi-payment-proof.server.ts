import "@tanstack/react-start/server-only";
import {chartsServiceClient,chartsServiceReady,verifyChartsOwner} from "./veto-charts-billing.server";
import {resolveUhiCurrentPayment,type UhiPaymentProof} from "../domain/veto-uhi-payment-proof";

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
  const now=Date.now(), cutoff=new Date(now).toISOString();
  // Query current individual intervals, not the aggregate membership's newest
  // source order (which can already refer to a future renewal).
  const o=await db.from("vc_billing_orders")
   .select("user_id,order_id,plan_code,billing_cycle,status,price_currency,price_usd_cents,provider,pay_currency,pay_amount,provider_payment_id,completed_at,paid_period_from,paid_period_until")
   .eq("user_id",owner.id).eq("plan_code",m.data.plan_code).eq("billing_cycle","monthly")
   .eq("status","finished").lte("paid_period_from",cutoff).gt("paid_period_until",cutoff).limit(2);
  if(o.error)return {state:"UNAVAILABLE"};
  if(!o.data?.length)return {state:"NO_ELIGIBLE_PAYMENT"};
  if(o.data.length!==1)return {state:"UNAVAILABLE"};
  const order=o.data[0];
  if(!order)return {state:"UNAVAILABLE"};
  if(!order.provider_payment_id)return {state:"NO_ELIGIBLE_PAYMENT"};
  // Actual billing events are unique by order + payload hash, not state.
  // Arbitrarily many valid finished replays must not hide a refund or deny
  // a paid customer. Two bounded existence reads, never a truncated event list.
  const events=(state:"finished"|"refunded")=>db.from("vc_billing_events")
   .select("order_id,provider_payment_id,state,payload_sha256")
   .eq("order_id",order.order_id).eq("provider_payment_id",order.provider_payment_id)
   .eq("state",state).limit(1);
  const [finished,refunded]=await Promise.all([events("finished"),events("refunded")]);
  if(finished.error||refunded.error||!finished.data||!refunded.data)return {state:"UNAVAILABLE"};
  const proof=resolveUhiCurrentPayment(owner.id,m.data,o.data,[...finished.data,...refunded.data],now);
  return proof?{state:"VERIFIED_CANDIDATE",proof}:{state:"NO_ELIGIBLE_PAYMENT"};
 }catch{return {state:"UNAVAILABLE"};}
}
