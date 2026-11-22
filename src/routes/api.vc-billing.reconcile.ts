import {createFileRoute} from "@tanstack/react-router";
import {chartsReconciliationEnabled,manuallyReconcileCharts,verifyChartsOwner} from "@/lib/veto-charts-billing.server";
import {billingJSON,billingFailure,permittedBillingWrite,readSmallBody} from "@/lib/veto-charts-billing-http.server";
export const Route=createFileRoute("/api/vc-billing/reconcile")({
 server:{handlers:{
  POST:async({request})=>{
   if(!chartsReconciliationEnabled())return billingJSON({ok:false,code:"PAYMENTS_NOT_OPEN"},503);
   if(!permittedBillingWrite(request))return billingJSON({ok:false,code:"BAD_ORIGIN"},403);
   const owner=await verifyChartsOwner(request);
   if(!owner)return billingJSON({ok:false,code:"AUTH_REQUIRED"},401);
   const body=await readSmallBody(request);
   if(!body||typeof body["orderId"]!=="string")
    return billingJSON({ok:false,code:"INVALID_ORDER_ID"},400);
   try{return billingJSON({ok:true,verification:await manuallyReconcileCharts(owner.id,body["orderId"])});}
   catch(e){return billingFailure(e);}
  },
 }},
});
