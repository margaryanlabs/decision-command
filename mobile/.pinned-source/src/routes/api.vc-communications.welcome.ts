import {createFileRoute} from "@tanstack/react-router";
import {permittedBillingWrite,billingJSON} from "@/lib/veto-charts-billing-http.server";
import {sendChartsWelcomeFromVerifiedSession} from "@/lib/veto-charts-welcome.server";
export const Route=createFileRoute("/api/vc-communications/welcome")({
 server:{handlers:{
  POST:async({request})=>{
   if(!permittedBillingWrite(request))return billingJSON({ok:false,code:"BAD_ORIGIN"},403);
   try{return billingJSON(await sendChartsWelcomeFromVerifiedSession(request));}
   catch{return billingJSON({ok:false,code:"WELCOME_DELIVERY_UNAVAILABLE"},503);}
  },
 }},
});
