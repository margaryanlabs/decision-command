import {createFileRoute} from "@tanstack/react-router";
import {chartsOwnerCheckoutOffers,chartsPublicCheckoutPlans,
 chartsControlCheckoutConfigured,chartsControlCheckoutAvailable,verifyChartsOwner} from "@/lib/veto-charts-billing.server";
import {billingJSON} from "@/lib/veto-charts-billing-http.server";
import {chartsApprovedSaleCountries,readPublishedChartsSeller} from "@/lib/veto-charts-seller.server";
import {CHARTS_BILLING_POLICY_REVISION} from "@/domain/veto-charts-commerce";
function availability(plans:string[],controlCycle?:"monthly"|"annual",inviteOnly=false){
 const seller=readPublishedChartsSeller(process.env);
 const publicTerms=plans.length&&(!controlCycle||inviteOnly)?{policyRevision:CHARTS_BILLING_POLICY_REVISION,buyerCountries:chartsApprovedSaleCountries(process.env)}:{};
 const response=billingJSON({ok:true,ready:plans.length>0,plans,recurring:false,...publicTerms,...(controlCycle?{controlCycle}:{}),...(inviteOnly?{inviteOnly}:{}),...(seller?{seller}:{})});
 response.headers.set("Vary","Authorization");
 return response;
}
export const Route=createFileRoute("/api/vc-billing/availability")({
 server:{handlers:{
  GET:async({request})=>{
   if(request.headers.has("authorization")&&(chartsControlCheckoutConfigured()||process.env["VETO_CHARTS_CHECKOUT_INVITES"])){
    const owner=await verifyChartsOwner(request);
    if(owner){
     const control=await chartsControlCheckoutAvailable(owner.id);
     if(control)return availability([control.plan],control.cycle);
     const offer=await chartsOwnerCheckoutOffers(owner.id);
     return availability(offer.plans,offer.inviteOnly?"monthly":undefined,offer.inviteOnly);
    }
   }
   return availability(await chartsPublicCheckoutPlans());
  },
 }},
});
