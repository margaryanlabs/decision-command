/**
 * VETO Charts / once-only founder welcome email through verified Resend domain.
 * Does nothing without an explicit sender switch, a verified reply-to inbox,
 * and a private Resend API key. No marketing triggers here.
 */
import {composeChartsFounderWelcome} from "../domain/veto-charts-founder-email.ts";
import {chartsServiceClient,chartsServiceReady,verifyChartsOwner} from "./veto-charts-billing.server.ts";

function e(key:string){return process.env[key]??"";}
function senderAddress(v:string):boolean{
 return /^(founder|hello|support|notifications)@vetointelligence\.com$/i.test(v);
}
export function chartsWelcomeMailConfigured(){
 return chartsServiceReady()&&e("VETO_CHARTS_EMAIL_SENDING_ENABLED")==="true"&&
  e("VETO_CHARTS_RESEND_API_KEY").startsWith("re_")&&
  e("VETO_CHARTS_RESEND_API_KEY").length>=14&&
  senderAddress(e("VETO_CHARTS_EMAIL_FROM"))&&
  senderAddress(e("VETO_CHARTS_EMAIL_REPLY_TO"))&&
  e("VETO_CHARTS_REPLY_INBOX_VERIFIED")==="true";
}
export async function sendChartsWelcomeFromVerifiedSession(request:Request){
 if(!chartsWelcomeMailConfigured())return {ok:true,enabled:false,sent:false};
 const user=await verifyChartsOwner(request);
 if(!user||!user.email||!user.createdAt)throw Error("VERIFIED_CHARTS_EMAIL_REQUIRED");
 if(Date.now()-Date.parse(user.createdAt)>21*86400_000||
    Date.parse(user.createdAt)>Date.now())return {ok:true,enabled:true,sent:false,reason:"OUTSIDE_WELCOME_WINDOW"};
 const client=chartsServiceClient();
 const claim=await client.rpc("vc_claim_founder_welcome",{p_user_id:user.id});
 if(claim.error)throw Error("WELCOME_DELIVERY_LEDGER_UNAVAILABLE");
 if(claim.data!==true)return {ok:true,enabled:true,sent:false,reason:"ALREADY_CLAIMED"};
 const profile=await client.from("vc_profiles")
  .select("display_name,locale").eq("user_id",user.id).maybeSingle();
 const locale=profile.data?.locale==="en"?"en":"ru";
 const welcome=composeChartsFounderWelcome({locale,displayName:profile.data?.display_name??null});
 let result:"sent"|"uncertain"="uncertain";
 let providerId:string|null=null;
 try{
  const response=await fetch("https://api.resend.com/emails",{
   method:"POST",redirect:"error",cache:"no-store",
   headers:{
    Authorization:"Bearer "+e("VETO_CHARTS_RESEND_API_KEY"),
    "Content-Type":"application/json",
    "Idempotency-Key":"veto-charts-founder-welcome-"+user.id,
   },
   body:JSON.stringify({
    from:welcome.fromName+" <"+e("VETO_CHARTS_EMAIL_FROM")+">",
    to:[user.email],
    reply_to:e("VETO_CHARTS_EMAIL_REPLY_TO"),
    subject:welcome.subject,html:welcome.html,text:welcome.text,
   }),
   signal:AbortSignal.timeout(9000),
  });
  const body=await response.text();
  if(!response.ok||body.length>6000)throw Error("SENDER_REJECTED");
  const parsed=JSON.parse(body) as {id?:unknown};
  if(typeof parsed.id!=="string"||!parsed.id)throw Error("SENDER_INVALID_RESPONSE");
  result="sent";providerId=parsed.id;
 }catch{
  // A network failure after acceptance is ambiguous. NEVER send again
  // automatically; the unique delivery record stays claimed/uncertain.
 }
 const updated=await client.from("vc_mail_deliveries")
  .update({status:result,provider_message_id:providerId,updated_at:new Date().toISOString()})
  .eq("user_id",user.id).eq("kind","founder_welcome");
 if(updated.error)throw Error("WELCOME_STATUS_NOT_STORED");
 return {ok:true,enabled:true,sent:result==="sent"};
}
