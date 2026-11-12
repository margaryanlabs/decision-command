/**
 * VETO Charts only. This module MUST NOT reuse institutional NOWPayments
 * credentials or institutional Supabase. Not wired to a live payment endpoint.
 */
import {createHmac,timingSafeEqual} from "node:crypto";
import {CHARTS_COMMERCE} from "../domain/veto-charts-commerce.ts";
import {VETO_CHARTS_PUBLIC_ORIGIN} from "../domain/veto-charts-public-origin.ts";

function sortDeep(value:unknown):unknown{
  if(Array.isArray(value))return value.map(sortDeep);
  if(value===null||typeof value!=="object")return value;
  const out:Record<string,unknown>=Object.create(null);
  for(const key of Object.keys(value as Record<string,unknown>).sort()){
    out[key]=sortDeep((value as Record<string,unknown>)[key]);
  }
  return out;
}

/** The merchant secret is NEVER accepted from the request body or a browser. */
export function verifyChartsIpnSignature(
  payload:unknown,signature:string|null,merchantIpnSecret:string,
):boolean{
  if(!merchantIpnSecret||merchantIpnSecret.length<16||!signature||
     !/^[a-fA-F0-9]{128}$/.test(signature))return false;
  let canonical:string;
  try{
    canonical=JSON.stringify(sortDeep(payload));
    if(!canonical||canonical.length>100_000)return false;
  }catch{return false;}
  const expected=createHmac("sha512",merchantIpnSecret).update(canonical).digest();
  const received=Buffer.from(signature,"hex");
  return received.length===expected.length&&timingSafeEqual(expected,received);
}

export function chartsPaymentsConfigured(env:Record<string,string|undefined>):boolean{
  // Two explicit switches. The product switch is code-controlled, remaining
  // false until successful production checkout, refund and security rehearsals.
  if(!CHARTS_COMMERCE.paymentsLive||env["VETO_CHARTS_PAYMENTS_ENABLED"]!=="true")return false;
  if(env["VETO_CHARTS_SUPABASE_URL"]!==VETO_CHARTS_PUBLIC_ORIGIN)return false;
  for(const key of [
    "VETO_CHARTS_SUPABASE_SECRET_KEY",
    "VETO_CHARTS_NOWPAYMENTS_API_KEY",
    "VETO_CHARTS_NOWPAYMENTS_IPN_SECRET",
  ] as const){
    if(!env[key]||env[key]!.trim().length<16)return false;
  }
  return true;
}

export function chartsIpnCallbackUrl(origin:string):string|null{
  if(origin!=="https://vetointelligence.com"&&origin!=="https://www.vetointelligence.com")
    return null;
  return origin+"/api/vc-billing/nowpayments/ipn";
}
