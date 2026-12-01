import {createFileRoute} from "@tanstack/react-router";
import {chartsServiceReady,verifyChartsOwner,chartsOwnerOrder} from "@/lib/veto-charts-billing.server";
import {billingJSON,billingFailure} from "@/lib/veto-charts-billing-http.server";
export const Route=createFileRoute("/api/vc-billing/status")({
 server:{handlers:{
  GET:async({request})=>{
   // Existing owner-bound invoices remain readable even when new payment acceptance is OFF.
   // This GET cannot create, reconcile, or activate a payment.
   if(!chartsServiceReady())return billingJSON({ok:false,code:"MEMBERSHIP_NOT_CONFIGURED"},503);
   const owner=await verifyChartsOwner(request);
   if(!owner)return billingJSON({ok:false,code:"AUTH_REQUIRED"},401);
   const ids=new URL(request.url).searchParams.getAll("orderId");
   if(ids.length!==1||!/^vc_(plus|pro|research|helix)_(monthly|annual)_[0-9a-f-]{36}$/i.test(ids[0]??""))
    return billingJSON({ok:false,code:"INVALID_ORDER_ID"},400);
   try{
    const order=await chartsOwnerOrder(owner.id,ids[0]!);
    return order?billingJSON({ok:true,order}):billingJSON({ok:false,code:"ORDER_NOT_FOUND"},404);
   }catch(e){return billingFailure(e);}
  },
 }},
});
