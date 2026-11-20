import {createFileRoute} from "@tanstack/react-router";
import {chartsBillingEnabled,chartsStorageReady,chartsHelixCheckoutEnabled,
 chartsControlCheckoutConfigured,chartsControlCheckoutAvailable,verifyChartsOwner} from "@/lib/veto-charts-billing.server";
import {billingJSON} from "@/lib/veto-charts-billing-http.server";
function availability(plans:string[]){
 const response=billingJSON({ok:true,ready:plans.length>0,plans,recurring:false});
 response.headers.set("Vary","Authorization");
 return response;
}
export const Route=createFileRoute("/api/vc-billing/availability")({
 server:{handlers:{
  GET:async({request})=>{
   if(request.headers.has("authorization")&&chartsControlCheckoutConfigured()){
    const owner=await verifyChartsOwner(request);
    if(owner&&await chartsControlCheckoutAvailable(owner.id))
     return availability(["HELIX"]);
   }
   const ready=chartsBillingEnabled()&&await chartsStorageReady();
   const helixReady=ready&&await chartsHelixCheckoutEnabled();
   return availability(ready?["PLUS","PRO",...(helixReady?["HELIX"]:[])]:[]);
  },
 }},
});
