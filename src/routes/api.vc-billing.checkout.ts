import {createFileRoute} from "@tanstack/react-router";
import {beginChartsPayment,chartsBillingEnabled,chartsControlCheckoutConfigured,verifyChartsOwner,PAY_CURRENCIES,
 type ChartsBillablePlan,type ChartsPayCurrency} from "@/lib/veto-charts-billing.server";
import {billingJSON,billingFailure,permittedBillingWrite,readSmallBody} from "@/lib/veto-charts-billing-http.server";
import type {ChartsBillingCycle} from "@/domain/veto-charts-commerce";

export const Route=createFileRoute("/api/vc-billing/checkout")({
 server:{handlers:{
  POST:async({request})=>{
   if(!chartsBillingEnabled()&&!chartsControlCheckoutConfigured())
    return billingJSON({ok:false,code:"PAYMENTS_NOT_OPEN"},503);
   if(!permittedBillingWrite(request))return billingJSON({ok:false,code:"BAD_ORIGIN"},403);
   const owner=await verifyChartsOwner(request);
   if(!owner)return billingJSON({ok:false,code:"EMAIL_VERIFICATION_REQUIRED"},401);
   const body=await readSmallBody(request);
   if(!body)return billingJSON({ok:false,code:"INVALID_JSON"},400);
   const plan=body["plan"];
   const cycle=body["cycle"];
   const currency=body["payCurrency"];
   if((plan!=="PLUS"&&plan!=="PRO"&&plan!=="RESEARCH"&&plan!=="HELIX")||
      (cycle!=="monthly"&&cycle!=="annual")||
      typeof currency!=="string"||!PAY_CURRENCIES.includes(currency as ChartsPayCurrency))
    return billingJSON({ok:false,code:"INVALID_PLAN_SELECTION"},400);
   try{
    const order=await beginChartsPayment({userId:owner.id,
      plan:plan as ChartsBillablePlan,cycle:cycle as ChartsBillingCycle,
      payCurrency:currency as ChartsPayCurrency,policyRevision:body["policyRevision"],buyerCountry:body["buyerCountry"]});
    return billingJSON({ok:true,order},200);
   }catch(error){return billingFailure(error);}
  },
 }},
});
