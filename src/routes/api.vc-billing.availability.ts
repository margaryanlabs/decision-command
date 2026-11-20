import {createFileRoute} from "@tanstack/react-router";
import {chartsBillingEnabled,chartsStorageReady,chartsHelixCheckoutEnabled,
 chartsControlCheckoutConfigured,chartsControlCheckoutAvailable,verifyChartsOwner} from "@/lib/veto-charts-billing.server";
import {billingJSON} from "@/lib/veto-charts-billing-http.server";
function availability(plans:string[],controlCycle?:"monthly"|"annual"){
 const response=billingJSON({ok:true,ready:plans.length>0,plans,recurring:false,...(controlCycle?{controlCycle}:{})});
 response.headers.set("Vary","Authorization");
 return response;
}
export const Route=createFileRoute("/api/vc-billing/availability")({
 server:{handlers:{
  GET:async({request})=>{
   if(request.headers.has("authorization")&&chartsControlCheckoutConfigured()){
    const owner=await verifyChartsOwner(request);
    const control=owner&&await chartsControlCheckoutAvailable(owner.id);
    if(control)return availability([control.plan],control.cycle);
   }
   const ready=chartsBillingEnabled()&&await chartsStorageReady();
   const helixReady=ready&&await chartsHelixCheckoutEnabled();
   return availability(ready?["PLUS","PRO",...(helixReady?["HELIX"]:[])]:[]);
  },
 }},
});
