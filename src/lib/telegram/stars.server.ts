import {db, env, reply, telegram, testBot} from "./platform.server";
import {id, object, text, UUID} from "./protocol";
import type {Identity} from "./identity.server";

const period=2_592_000;
const invoicePrefix="veto-stars:";
const now=()=>new Date().toISOString();
export function starsCatalog(){
  if(env("VETO_TELEGRAM_STARS_CHECKOUT")!=="true" ||
      (!testBot() && env("VETO_TELEGRAM_STARS_ENTITLEMENTS")!=="true"))return [];
  return (["PLUS","PRO"] as const).flatMap(plan=>{
    const amount=Number(env(`VETO_TELEGRAM_STARS_${plan}`));
    return Number.isSafeInteger(amount)&&amount>=1&&amount<=10000?[{plan,amount}]:[];
  });
}
export async function invoice(identity:Identity,plan:unknown){
  const product=starsCatalog().find(p=>p.plan===plan);
  if(!identity.owner_id||!product)return reply({code:"STARS_CHECKOUT_UNAVAILABLE"},409);
  const {data,error}=await db().from("vc_telegram_stars_invoices").insert({
    owner_id:identity.owner_id,telegram_id:identity.telegram_id,test:testBot(),plan:product.plan,amount:product.amount,
  }).select("id").single();
  if(error||!data)throw new Error("INVOICE_UNAVAILABLE");
  const url=await telegram("createInvoiceLink",{title:"VETO "+product.plan,
    description:"VETO Charts membership · 30-day subscription",payload:invoicePrefix+data.id,
    currency:"XTR",provider_token:"",prices:[{label:"30 days",amount:product.amount}],subscription_period:period});
  if(typeof url!=="string"||!/^https:\/\/t\.me\/[A-Za-z0-9_$-]+$/.test(url))throw new Error("INVOICE_URL_INVALID");
  return reply({url});
}
function paymentFields(body:Record<string,unknown>){
  const raw=text(body["invoice_payload"],100);
  const invoiceId=raw.startsWith(invoicePrefix)?raw.slice(invoicePrefix.length):"";
  const amount=id(body["total_amount"]);
  return UUID.test(invoiceId)&&body["currency"]==="XTR"&&amount&&amount<=10000?{invoiceId,amount}:null;
}
export async function preCheckout(body:Record<string,unknown>){
  const query=text(body["id"],128), actor=id(object(body["from"])["id"]), details=paymentFields(body);
  if(!query)return;
  let ok=false;
  if(actor&&details&&starsCatalog().some(x=>x.amount===details.amount)){
    const {data,error}=await db().rpc("vc_telegram_stars_precheck",{
      p_invoice:details.invoiceId,p_tg:actor,p_amount:details.amount,p_test:testBot(),
    });
    ok=!error&&data===true;
  }
  await telegram("answerPreCheckoutQuery",{pre_checkout_query_id:query,ok,
    ...(ok?{}:{error_message:"This invoice is unavailable. Open VETO Membership for your current subscription."})},4000);
}
export async function recordPayment(message:Record<string,unknown>,actor:number,refund:boolean){
  const body=object(message[refund?"refunded_payment":"successful_payment"]);
  const details=paymentFields(body);
  const charge=text(body["telegram_payment_charge_id"],255);
  const ends=id(body["subscription_expiration_date"]),date=id(message["date"]);
  if(!details||!charge||(!refund&&(!ends||!date||ends>4_102_444_800||date>ends||body["is_recurring"]!==true)))return;
  const {data,error}=await db().rpc("vc_telegram_stars_commit",{
    p_invoice:details.invoiceId,p_tg:actor,p_amount:details.amount,p_test:testBot(),p_charge:charge,
    p_first:body["is_first_recurring"]===true,p_refund:refund,
    p_paid_at:date?new Date(date*1000).toISOString():null,p_ends_at:ends?new Date(ends*1000).toISOString():null,
  });
  if(error||data==="pending")throw new Error("STARS_RECEIPT_PENDING");
  if(data==="rejected")throw new Error("STARS_RECEIPT_REJECTED");
}
export async function starsHistory(owner:string){
  const {data,error}=await db().from("vc_telegram_stars_invoices")
    .select("id,plan,amount,cancelled_at,vc_telegram_stars_receipts(starts_at,ends_at,refunded_at)")
    .eq("owner_id",owner).eq("test",testBot()).not("first_charge","is",null).order("created_at",{ascending:false}).limit(20);
  if(error)throw new Error("STARS_HISTORY_UNAVAILABLE");
  return data??[];
}
export async function cancelStars(identity:Identity,invoiceId:unknown){
  if(!identity.owner_id||typeof invoiceId!=="string"||!UUID.test(invoiceId))return reply({code:"INVOICE_NOT_FOUND"},404);
  const {data,error}=await db().from("vc_telegram_stars_invoices")
    .select("id,first_charge,cancelled_at").eq("id",invoiceId).eq("test",testBot())
    .eq("owner_id",identity.owner_id).eq("telegram_id",identity.telegram_id).maybeSingle();
  if(error)throw new Error("STARS_UNAVAILABLE");
  if(!data?.first_charge)return reply({code:"INVOICE_NOT_FOUND"},404);
  if(!data.cancelled_at){
    await telegram("editUserStarSubscription",{user_id:identity.telegram_id,
      telegram_payment_charge_id:data.first_charge,is_canceled:true});
    const result=await db().from("vc_telegram_stars_invoices").update({cancelled_at:now()}).eq("id",invoiceId);
    if(result.error)throw new Error("STARS_UNAVAILABLE");
  }
  return reply({ok:true});
}
export async function refundStars(invoiceId:string,charge:string){
  const {data,error}=await db().from("vc_telegram_stars_receipts")
    .select("refunded_at,vc_telegram_stars_invoices!inner(telegram_id,test)").eq("invoice_id",invoiceId)
    .eq("charge_id",charge).eq("vc_telegram_stars_invoices.test",testBot()).maybeSingle();
  if(error)throw new Error("STARS_STORAGE_UNAVAILABLE");
  if(!data)return false;
  if(data.refunded_at)return true;
  const linked=object(data.vc_telegram_stars_invoices);
  if(!id(linked["telegram_id"]))return false;
  await telegram("refundStarPayment",{user_id:linked["telegram_id"],telegram_payment_charge_id:charge});
  const result=await db().from("vc_telegram_stars_receipts").update({refunded_at:now()}).eq("charge_id",charge).eq("invoice_id",invoiceId);
  if(result.error)throw new Error("STARS_STORAGE_UNAVAILABLE");
  return true;
}
