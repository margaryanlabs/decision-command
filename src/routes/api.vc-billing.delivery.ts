/**
 * Read-only owner-bound receipt for HELIX paid delivery. This endpoint never
 * changes payments, membership, exchange keys or trading permissions.
 */
import {createFileRoute} from "@tanstack/react-router";
import {chartsHelixPaidDelivery,chartsServiceReady,verifyChartsOwner} from "@/lib/veto-charts-billing.server";
import {readChartsInvoiceId} from "@/domain/veto-charts-billing-availability";
import {billingJSON,billingFailure} from "@/lib/veto-charts-billing-http.server";

export const Route=createFileRoute("/api/vc-billing/delivery")({
 server:{handlers:{
  GET:async({request})=>{
   if(!chartsServiceReady())return billingJSON({ok:false,code:"MEMBERSHIP_NOT_CONFIGURED"},503);
   const owner=await verifyChartsOwner(request);
   if(!owner)return billingJSON({ok:false,code:"AUTH_REQUIRED"},401);
   const url=new URL(request.url);
   const orderId=readChartsInvoiceId(url.search);
   if(!orderId||!orderId.startsWith("vc_helix_monthly_"))
    return billingJSON({ok:false,code:"INVALID_ORDER_ID"},400);
   try{
    const delivery=await chartsHelixPaidDelivery(owner.id,orderId);
    if(!delivery)return billingJSON({ok:false,code:"ORDER_NOT_FOUND"},404);
    return billingJSON({ok:true,delivery},200);
   }catch(error){return billingFailure(error);}
  },
 }},
});
