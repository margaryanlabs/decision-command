import {createFileRoute} from "@tanstack/react-router";
import {chartsAccountSnapshot,chartsBillingEnabled,cancelChartsRenewal,verifyChartsOwner} from "@/lib/veto-charts-billing.server";
import {billingJSON,billingFailure,permittedBillingWrite,readSmallBody} from "@/lib/veto-charts-billing-http.server";
export const Route=createFileRoute("/api/vc-billing/membership")({
 server:{handlers:{
  GET:async({request})=>{
   if(!chartsBillingEnabled())return billingJSON({ok:true,ready:false,tier:"FREE",active:false});
   const owner=await verifyChartsOwner(request);
   if(!owner)return billingJSON({ok:false,code:"AUTH_REQUIRED"},401);
   try{return billingJSON({ok:true,ready:true,...await chartsAccountSnapshot(owner.id)});}
   catch(e){return billingFailure(e);}
  },
  POST:async({request})=>{
   if(!chartsBillingEnabled())return billingJSON({ok:false,code:"PAYMENTS_NOT_OPEN"},503);
   if(!permittedBillingWrite(request))return billingJSON({ok:false,code:"BAD_ORIGIN"},403);
   const owner=await verifyChartsOwner(request);
   if(!owner)return billingJSON({ok:false,code:"AUTH_REQUIRED"},401);
   const body=await readSmallBody(request);
   if(!body||body["action"]!=="cancel_at_period_end")
    return billingJSON({ok:false,code:"UNKNOWN_ACTION"},400);
   try{
    const cancelled=await cancelChartsRenewal(owner.id);
    return billingJSON({ok:cancelled.ok,...cancelled,recurring:false});
   }catch(e){return billingFailure(e);}
  },
 }},
});
