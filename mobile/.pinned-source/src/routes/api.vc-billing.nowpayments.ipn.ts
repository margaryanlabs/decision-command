import {createFileRoute} from "@tanstack/react-router";
import {chartsReconciliationEnabled,verifiedChartsIpn} from "@/lib/veto-charts-billing.server";
import {billingJSON,billingFailure,readSmallBody} from "@/lib/veto-charts-billing-http.server";
export const Route=createFileRoute("/api/vc-billing/nowpayments/ipn")({
 server:{handlers:{
  POST:async({request})=>{
   if(!chartsReconciliationEnabled())return billingJSON({ok:false,code:"PAYMENTS_NOT_OPEN"},503);
   const signature=request.headers.get("x-nowpayments-sig");
   const body=await readSmallBody(request,100_000);
   if(!body)return billingJSON({ok:false,code:"INVALID_IPN_BODY"},400);
   try{
    const result=await verifiedChartsIpn(body,signature);
    return billingJSON({ok:true,status:result.status});
   }catch(error){
    // Return 5xx for provider retry on unavailable storage/provisioning.
    // Never log raw payloads, wallets, access tokens or secrets.
    return billingFailure(error);
   }
  },
 }},
});
