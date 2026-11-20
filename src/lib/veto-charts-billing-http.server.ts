import {safeChartsOrigin} from "./veto-charts-billing.server.ts";
export function billingJSON(body:unknown,status=200){
 return Response.json(body,{status,headers:{
  "cache-control":"private, no-store, max-age=0",
  "x-content-type-options":"nosniff",
 }});
}
export function billingFailure(error:unknown){
 const code=error instanceof Error?error.message:"BILLING_UNAVAILABLE";
 const bad=new Set(["INVALID_PLAN_SELECTION","INVALID_PLAN_PRICE","INVALID_CHARTS_ORDER_ID"]);
 const conflict=new Set(["CHECKOUT_ALREADY_IN_PROGRESS","CHANGE_PLAN_AFTER_EXPIRY",
  "RENEWAL_NOT_DUE","EXISTING_PRO_ACCESS","RESEARCH_NOT_LAUNCHED","HELIX_COHORT_FULL",
  "RECONCILIATION_TOO_SOON","ORDER_NOT_BOUND"]);
 if(bad.has(code))return billingJSON({ok:false,code},400);
 if(code==="ORDER_NOT_FOUND")return billingJSON({ok:false,code},404);
 if(conflict.has(code))return billingJSON({ok:false,code},409);
 if(code==="CHARTS_BILLING_DISABLED")return billingJSON({ok:false,code:"PAYMENTS_NOT_OPEN"},503);
 if(code==="INVALID_IPN_SIGNATURE")return billingJSON({ok:false,code},401);
 if(code.startsWith("PROVIDER_"))return billingJSON({ok:false,code:"PAYMENT_PROVIDER_UNAVAILABLE"},502);
 return billingJSON({ok:false,code:"BILLING_TEMPORARILY_UNAVAILABLE"},503);
}
export function permittedBillingWrite(request:Request):boolean{
 return safeChartsOrigin(request)&&
   !["http:","file:"].includes(new URL(request.url).protocol);
}
// Share the strict byte-bounded body reader across checkout and webhook routes.
export {readSmallBody} from "./veto-charts-request-body.ts";
