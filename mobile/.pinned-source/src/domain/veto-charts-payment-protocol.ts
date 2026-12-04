/**
 * Pure, side-effect-free payment protocol for the standalone Charts product.
 *
 * NOTE: a "finished" value from an arbitrary browser/IPN is NOT sufficient
 * to grant access. Call verifyChartsProviderReceipt ONLY on data retrieved
 * from the merchant's server-side NOWPayments API AFTER signed IPN validation.
 *
 * All plans remain commercially disabled until audited launch.
 */
import {CHARTS_PLANS, type ChartsBillingCycle, type ChartsPlanId}
  from "./veto-charts-commerce.ts";

export type PaidChartsPlan=Exclude<ChartsPlanId,"FREE">;

export const CHARTS_PAYMENT_STATES=[
  "created","waiting","confirming","confirmed","sending",
  "partially_paid","finished","failed","expired","refunded",
] as const;
export type ChartsPaymentState=typeof CHARTS_PAYMENT_STATES[number];

const NEXT_STATES:Record<ChartsPaymentState,readonly ChartsPaymentState[]>={
  created:["waiting","confirming","failed","expired"],
  waiting:["confirming","confirmed","sending","partially_paid","finished","failed","expired"],
  confirming:["confirmed","sending","partially_paid","finished","failed","expired"],
  confirmed:["sending","partially_paid","finished","failed","refunded"],
  sending:["partially_paid","finished","failed","refunded"],
  partially_paid:["confirming","confirmed","sending","finished","expired","failed","refunded"],
  finished:["refunded"],
  failed:[],
  expired:[],
  refunded:[],
};

export function isChartsPaymentState(value:unknown):value is ChartsPaymentState{
  return typeof value==="string" &&
    (CHARTS_PAYMENT_STATES as readonly string[]).includes(value);
}

export function validChartsPaymentTransition(
  previous:ChartsPaymentState,next:ChartsPaymentState,
):boolean{
  return previous===next || NEXT_STATES[previous].includes(next);
}

/** Exact fixed-price USD cents; no floating-point tolerance or fuzzy underpay. */
export function parseUsdCents(value:unknown):number|null{
  if(typeof value!=="string"&&typeof value!=="number")return null;
  if(typeof value==="number"&&!Number.isFinite(value))return null;
  const match=/^(0|[1-9][0-9]{0,6})(?:\.([0-9]{1,8}))?$/.exec(String(value));
  if(!match)return null;
  const fractional=(match[2]??"").padEnd(8,"0");
  if(!/^0*$/.test(fractional.slice(2)))return null;
  return Number(match[1])*100+Number(fractional.slice(0,2));
}

/** Price is derived on the server, NEVER from a client-provided amount. */
export function chartsFixedPriceCents(
  plan:PaidChartsPlan,cycle:ChartsBillingCycle,
):number|null{
  const details=CHARTS_PLANS[plan];
  const amount=cycle==="monthly"?details.monthlyUsd:details.annualUsd;
  return amount===null?null:parseUsdCents(amount);
}

export function chartsProviderPaymentId(value:unknown):string|null{
 if(typeof value==="number"&&(!Number.isSafeInteger(value)||value<=0))return null;
 if(typeof value!=="string"&&typeof value!=="number")return null;
 const id=String(value);
 return /^[1-9][0-9]{0,31}$/.test(id)&&id.trim()===id?id:null;
}

export function chartsCryptoAmount(value:unknown):bigint|null{
 if(typeof value!=="string"&&typeof value!=="number")return null;
 const raw=String(value);
 if(raw.trim()!==raw)return null;
 const decimal=/^(0|[1-9][0-9]{0,31})(?:\.([0-9]{1,18}))?$/.exec(raw);
 if(!decimal)return null;
 const units=BigInt(decimal[1]!+(decimal[2]??"").padEnd(18,"0"));
 return units>0n?units:null;
}

export type StoredChartsOrderIdentity={
  orderId:string;
  providerPaymentId:string;
  plan:PaidChartsPlan;
  cycle:ChartsBillingCycle;
  priceUsdCents:number;
  priceCurrency:"usd";
  payCurrency:string;
  payAmount:unknown;
  state:ChartsPaymentState;
};

/** Only compares a provider-fetched receipt against persisted server facts. */
export function verifyChartsProviderReceipt(
  stored:StoredChartsOrderIdentity,
  receipt:unknown,
):{ok:true;state:ChartsPaymentState}|{ok:false;reason:string}{
  if(!receipt||typeof receipt!=="object"||Array.isArray(receipt))
    return {ok:false,reason:"INVALID_PROVIDER_RECEIPT"};
  const body=receipt as Record<string,unknown>;
  if(!/^vc_(plus|pro|research|helix)_(monthly|annual)_[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(stored.orderId))
    return {ok:false,reason:"INVALID_STORED_CHARTS_ORDER"};
  if(!stored.orderId.startsWith(`vc_${stored.plan.toLowerCase()}_${stored.cycle}_`))
    return {ok:false,reason:"INVALID_STORED_CHARTS_ORDER"};
  if(!chartsProviderPaymentId(stored.providerPaymentId))
    return {ok:false,reason:"INVALID_STORED_PROVIDER_ID"};
  if(!["usdttrc20","usdterc20","btc","eth"].includes(stored.payCurrency))
    return {ok:false,reason:"INVALID_STORED_PAY_CURRENCY"};
  if(typeof body["order_id"]!=="string"||body["order_id"]!==stored.orderId)
    return {ok:false,reason:"ORDER_ID_MISMATCH"};
  if(chartsProviderPaymentId(body["payment_id"])!==stored.providerPaymentId)
    return {ok:false,reason:"PROVIDER_PAYMENT_ID_MISMATCH"};
  if(body["price_currency"]!=="usd"||stored.priceCurrency!=="usd")
    return {ok:false,reason:"PRICE_CURRENCY_MISMATCH"};
  if(body["payment_status"]==="wrong_asset_confirmed")return {ok:false,reason:"WRONG_ASSET_REVIEW"};
  if(body["pay_currency"]!==stored.payCurrency)
    return {ok:false,reason:"PAY_CURRENCY_MISMATCH"};
  if(!Number.isSafeInteger(stored.priceUsdCents)||stored.priceUsdCents<=0 ||
     stored.priceUsdCents!==chartsFixedPriceCents(stored.plan,stored.cycle))
    return {ok:false,reason:"SERVER_PRICE_MISMATCH"};
  const actualCents=parseUsdCents(body["price_amount"]);
  if(actualCents===null||actualCents!==stored.priceUsdCents)
    return {ok:false,reason:"PROVIDER_PRICE_MISMATCH"};
  if(!isChartsPaymentState(body["payment_status"]))
    return {ok:false,reason:"INVALID_PROVIDER_STATE"};
  if(!validChartsPaymentTransition(stored.state,body["payment_status"]))
    return {ok:false,reason:"UNSAFE_STATE_TRANSITION"};
  if(body["payment_status"]==="finished"){
    const expected=chartsCryptoAmount(stored.payAmount);
    const quoted=chartsCryptoAmount(body["pay_amount"]);
    const paid=chartsCryptoAmount(body["actually_paid"]);
    if(expected===null||quoted!==expected)return {ok:false,reason:"PROVIDER_QUOTE_MISMATCH"};
    if(paid===null||paid<expected)return {ok:false,reason:"PROVIDER_AMOUNT_NOT_PAID"};
  }
  return {ok:true,state:body["payment_status"]};
}

export function maySettleChartsPayment(
  verification:ReturnType<typeof verifyChartsProviderReceipt>,
  checks:{ipnSignatureVerified:boolean;receiptFetchedServerSide:boolean},
):boolean{
  // Even when this is true, the caller must use an atomic DB transaction
  // that consumes the order only once. Never set entitlement from the browser.
  return checks.ipnSignatureVerified && checks.receiptFetchedServerSide
    && verification.ok && verification.state==="finished";
}

/** Calendar periods with last-day clamping; immutable expiry requires DB tx. */
export function nextChartsPaidThrough(
  timestamp:string,cycle:ChartsBillingCycle,
):string|null{
  const start=new Date(timestamp);
  if(!Number.isFinite(start.getTime()))return null;
  const months=cycle==="annual"?12:1;
  const next=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+months,1,
    start.getUTCHours(),start.getUTCMinutes(),start.getUTCSeconds(),start.getUTCMilliseconds()));
  const lastDay=new Date(Date.UTC(next.getUTCFullYear(),next.getUTCMonth()+1,0)).getUTCDate();
  next.setUTCDate(Math.min(start.getUTCDate(),lastDay));
  return next.toISOString();
}
