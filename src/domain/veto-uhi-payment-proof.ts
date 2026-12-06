/** Server-side proof projection only. Charts payment is NOT an AI entitlement.
 * Only trusted database rows may enter this function; never browser payloads.
 * Current monthly PLUS/PRO only. Annual, Stars, Research, HELIX and legacy
 * require separate approved lifecycle bridges.
 */
import {chartsCryptoAmount,chartsFixedPriceCents,chartsProviderPaymentId} from "./veto-charts-payment-protocol.ts";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const object=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==="object"&&!Array.isArray(v);
function time(v:unknown):number|null {
 if(typeof v!=="string"||v.length>40||!/(Z|[+-][0-9]{2}:[0-9]{2})$/.test(v))return null;
 const n=Date.parse(v);return Number.isSafeInteger(n)?n:null;
}
export type UhiPaymentProof={owner:string;plan:"PLUS"|"PRO";orderId:string;periodFromMs:number;periodUntilMs:number};
export function projectUhiPaymentProof(owner:string, membership:unknown, order:unknown, event:unknown, now:number):UhiPaymentProof|null {
 if(!uuid.test(owner)||!Number.isSafeInteger(now)||now<=0||!object(membership)||!object(order)||!object(event))return null;
 const plan=membership["plan_code"],id=membership["source_order_id"];
 if((plan!=="PLUS"&&plan!=="PRO")||typeof id!=="string"||!id.startsWith("vc_"+plan.toLowerCase()+"_monthly_")
 ||!uuid.test(id.slice(("vc_"+plan.toLowerCase()+"_monthly_").length)))return null;
 if(membership["user_id"]!==owner||order["user_id"]!==owner||order["order_id"]!==id||order["plan_code"]!==plan
 ||membership["billing_cycle"]!=="monthly"||order["billing_cycle"]!=="monthly"
 ||(membership["status"]!=="active"&&membership["status"]!=="cancel_at_period_end")||order["status"]!=="finished"||order["provider"]!=="NOWPAYMENTS"
 ||order["price_currency"]!=="usd"||order["price_usd_cents"]!==chartsFixedPriceCents(plan,"monthly")
 ||!["usdttrc20","usdterc20","btc","eth"].includes(String(order["pay_currency"]))
 ||chartsCryptoAmount(order["pay_amount"])===null)return null;
 const providerId=chartsProviderPaymentId(order["provider_payment_id"]);
 if(!providerId||event["order_id"]!==id||chartsProviderPaymentId(event["provider_payment_id"])!==providerId||event["state"]!=="finished"
 ||typeof event["payload_sha256"]!=="string"||!/^[a-f0-9]{64}$/.test(event["payload_sha256"]))return null;
 const from=time(order["paid_period_from"]),until=time(order["paid_period_until"]),completed=time(order["completed_at"]);
 const activeFrom=time(membership["active_from"]),activeUntil=time(membership["active_until"]);
 if(from===null||until===null||completed===null||activeFrom===null||activeUntil===null
 ||completed>now||completed>from||activeFrom>now||activeUntil<=now||activeUntil<=activeFrom
 ||from>now||until<=now||until<=from||until-from>32*86400000||from<activeFrom||until>activeUntil)return null;
 return {owner,plan,orderId:id,periodFromMs:from,periodUntilMs:until};
}

/** Resolve current paid interval even if membership points to a prepaid future
 * renewal. Require a unique exact current finished order and matched event.
 * This remains a read-only candidate; never authorizes credit issuance itself.
 */
export function resolveUhiCurrentPayment(owner:string,membership:unknown,orders:unknown,events:unknown,now:number):UhiPaymentProof|null{
 if(!object(membership)||!Array.isArray(orders)||!Array.isArray(events)
 ||orders.length!==1||events.length>2)return null;
 const order=orders[0];
 if(!object(order)||typeof order["order_id"]!=="string")return null;
 const matched=events.filter(e=>object(e)&&e["order_id"]===order["order_id"]
 &&chartsProviderPaymentId(e["provider_payment_id"])===chartsProviderPaymentId(order["provider_payment_id"]));
 if(!matched.length||matched.some(e=>e.state==="refunded"))return null;
 const finished=matched.find(e=>e.state==="finished");
 if(!finished)return null;
 // Aggregate membership must itself remain current and exact-owner. The
 // individual paid interval is independently checked by the original proof.
 return projectUhiPaymentProof(owner,{...membership,source_order_id:order["order_id"]},order,finished,now);
}
