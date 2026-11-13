import {createFileRoute} from "@tanstack/react-router";
import {chartsBillingEnabled,chartsStorageReady} from "@/lib/veto-charts-billing.server";
import {billingJSON} from "@/lib/veto-charts-billing-http.server";
export const Route=createFileRoute("/api/vc-billing/availability")({
 server:{handlers:{
  GET:async()=>{
   const ready=chartsBillingEnabled()&&await chartsStorageReady();
   return billingJSON({ok:true,ready,plans:ready?["PLUS","PRO"]:[],recurring:false});
  },
 }},
});
