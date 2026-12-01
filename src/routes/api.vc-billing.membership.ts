import {mobileOrigin,mobilePreflight} from "@/lib/veto-mobile-preview-origin.server";
import {createFileRoute} from "@tanstack/react-router";
import {chartsAccountSnapshot,chartsOwnerCheckoutOffers,chartsServiceReady,setChartsRenewalPreference,verifyChartsOwner} from "@/lib/veto-charts-billing.server";
import {billingJSON,billingFailure,permittedBillingWrite,readSmallBody} from "@/lib/veto-charts-billing-http.server";
export const Route=createFileRoute("/api/vc-billing/membership")({
 server:{handlers:{
  OPTIONS:({request})=>mobilePreflight(request,"membership"),
  GET:({request})=>mobileOrigin(request,"membership",async(request)=>{
   // Merchant acceptance can be disabled without revoking an already verified paid term.
   // Do not manufacture FREE when owner-only billing storage remains available.
   if(!chartsServiceReady())return billingJSON({ok:true,ready:false,code:"MEMBERSHIP_NOT_CONFIGURED"});
   const owner=await verifyChartsOwner(request);
   if(!owner)return billingJSON({ok:false,code:"AUTH_REQUIRED"},401);
   try{
    const [snapshot,offers]=await Promise.all([chartsAccountSnapshot(owner.id),chartsOwnerCheckoutOffers(owner.id)]);
    return billingJSON({ok:true,ready:true,paymentsReady:offers.plans.length>0,
     checkoutPlans:offers.plans,inviteCheckout:offers.inviteOnly,...snapshot});
   }
   catch(e){return billingFailure(e);}
  }),
  POST:({request})=>mobileOrigin(request,"membership",async(request)=>{
   // Manual end-of-term preference is not a new payment; retain self-service
   // even if the gateway is offline or payment acceptance has been disabled.
   if(!chartsServiceReady())return billingJSON({ok:false,code:"MEMBERSHIP_NOT_CONFIGURED"},503);
   if(!permittedBillingWrite(request))return billingJSON({ok:false,code:"BAD_ORIGIN"},403);
   const owner=await verifyChartsOwner(request);
   if(!owner)return billingJSON({ok:false,code:"AUTH_REQUIRED"},401);
   const body=await readSmallBody(request);
   const action=body?.["action"];
   if(action!=="cancel_at_period_end"&&action!=="resume_manual_renewal")
    return billingJSON({ok:false,code:"UNKNOWN_ACTION"},400);
   try{
    const cancelled=await setChartsRenewalPreference(owner.id,action==="cancel_at_period_end");
    return billingJSON({...cancelled,recurring:false});
   }catch(e){return billingFailure(e);}
  }),
 }},
});
