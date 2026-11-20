import {createFileRoute} from "@tanstack/react-router";
import {chartsPublicCheckoutPlans,
 chartsControlCheckoutConfigured,chartsControlCheckoutAvailable,verifyChartsOwner} from "@/lib/veto-charts-billing.server";
import {billingJSON} from "@/lib/veto-charts-billing-http.server";
import {chartsApprovedSaleCountries,readPublishedChartsSeller} from "@/lib/veto-charts-seller.server";
import {CHARTS_BILLING_POLICY_REVISION} from "@/domain/veto-charts-commerce";
function availability(plans:string[],controlCycle?:"monthly"|"annual"){
 const seller=readPublishedChartsSeller(process.env);
 const publicTerms=plans.length&&!controlCycle?{policyRevision:CHARTS_BILLING_POLICY_REVISION,buyerCountries:chartsApprovedSaleCountries(process.env)}:{};
 const response=billingJSON({ok:true,ready:plans.length>0,plans,recurring:false,...publicTerms,...(controlCycle?{controlCycle}:{}),...(seller?{seller}:{})});
 response.headers.set("Vary","Authorization");
 return response;
}
export const Route=createFileRoute("/api/vc-billing/availability")({
 server:{handlers:{
  GET:async({request})=>{
   const plans=await chartsPublicCheckoutPlans();
   if(plans.length)return availability(plans);
   if(request.headers.has("authorization")&&chartsControlCheckoutConfigured()){
    const owner=await verifyChartsOwner(request);
    const control=owner&&await chartsControlCheckoutAvailable(owner.id);
    if(control)return availability([control.plan],control.cycle);
   }
   return availability([]);
  },
 }},
});
