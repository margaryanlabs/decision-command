import {safeChartsOrigin} from "./veto-charts-billing.server.ts";
export function billingJSON(body:unknown,status=200){
 return Response.json(body,{status,headers:{
  "cache-control":"private, no-store, max-age=0",
  "x-content-type-options":"nosniff",
 }});
}
export function billingFailure(error:unknown){
 const code=error instanceof Error?error.message:"BILLING_UNAVAILABLE";
 const bad=new Set(["INVALID_PLAN_SELECTION","INVALID_PLAN_PRICE","INVALID_CHARTS_ORDER_ID",
  "BILLING_POLICY_ACCEPTANCE_REQUIRED","BUYER_COUNTRY_NOT_AVAILABLE"]);
 const conflict=new Set(["CHECKOUT_ALREADY_IN_PROGRESS","CHANGE_PLAN_AFTER_EXPIRY",
  "RENEWAL_NOT_DUE","RENEWAL_PREFERENCE_PAUSED","EXISTING_PRO_ACCESS","RESEARCH_NOT_LAUNCHED","HELIX_NOT_LAUNCHED","HELIX_COHORT_FULL",
  "RECONCILIATION_TOO_SOON","ORDER_NOT_BOUND","STARS_MEMBERSHIP_ACTIVE"]);
 if(bad.has(code))return billingJSON({ok:false,code},400);
 if(code==="ORDER_NOT_FOUND")return billingJSON({ok:false,code},404);
 if(code==="HELIX_DELIVERY_UNVERIFIED")return billingJSON({ok:false,code:"ACCESS_ACTIVATION_PENDING"},503);
 if(conflict.has(code))return billingJSON({ok:false,code},409);
 if(code==="CHARTS_BILLING_DISABLED")return billingJSON({ok:false,code:"PAYMENTS_NOT_OPEN"},503);
 if(code==="INVALID_IPN_SIGNATURE")return billingJSON({ok:false,code},401);
 if(["PROVIDER_VERIFICATION_PROVIDER_AMOUNT_NOT_PAID","PROVIDER_VERIFICATION_PROVIDER_QUOTE_MISMATCH",
     "PROVIDER_VERIFICATION_WRONG_ASSET_REVIEW"].includes(code))
  return billingJSON({ok:false,code:"PAYMENT_REVIEW_REQUIRED"},409);
 if(code.startsWith("PROVIDER_"))return billingJSON({ok:false,code:"PAYMENT_PROVIDER_UNAVAILABLE"},502);
 return billingJSON({ok:false,code:"BILLING_TEMPORARILY_UNAVAILABLE"},503);
}
export function permittedBillingWrite(request:Request):boolean{
 if(!safeChartsOrigin(request))return false;
 const url=new URL(request.url);
 if(url.protocol==="https:")return true;
 // Render redirects public HTTP to HTTPS and terminates TLS at its edge.
 // On the pinned service, match the browser's HTTPS Origin to the request host.
 if(url.protocol!=="http:"||process.env["RENDER_SERVICE_ID"]!=="srv-dbqctpl6e07s73eri20g")return false;
 const forwardedProto=request.headers.get("x-forwarded-proto");
 return request.headers.get("origin")===`https://${url.host}`&&
   (forwardedProto===null||forwardedProto==="https");
}
// Share the strict byte-bounded body reader across checkout and webhook routes.
export {readSmallBody} from "./veto-charts-request-body.ts";
