import {preferChartsStarsAccess,readChartsStarsAccess} from "./veto-charts-stars-access.server.ts";
/**
 * VETO Charts billing backend. Completely isolated from institutional VETO.
 *
 * This is server-only. All authorizations are verified against the consumer
 * Supabase project. Provider IPNs alone NEVER grant access; we fetch each
 * status from NOWPayments and settle via an atomic, service-role-only RPC.
 *
 * VETO_CHARTS_PAYMENTS_ENABLED defaults OFF until operational approval.
 * No recurring merchant charge is created: renewals are manual.
 */
import {createHash,randomUUID} from "node:crypto";
import {createClient,type SupabaseClient} from "@supabase/supabase-js";
import {CHARTS_BILLING_POLICY_REVISION,CHARTS_COMMERCE,CHARTS_PLANS,type ChartsBillingCycle} from "../domain/veto-charts-commerce.ts";
import {chartsApprovedSaleCountries,readPublishedChartsSeller} from "./veto-charts-seller.server.ts";
import {
 chartsCryptoAmount,chartsFixedPriceCents,chartsProviderPaymentId,verifyChartsProviderReceipt,
 type PaidChartsPlan,type StoredChartsOrderIdentity,
} from "../domain/veto-charts-payment-protocol.ts";
import {resolveChartsOwnerTier} from "../domain/veto-charts-tier-access.ts";
import {resolveHelixPaidDelivery} from "../domain/veto-helix-paid-delivery.ts";
import {verifyChartsIpnSignature} from "./veto-charts-payments.server.ts";

export const CHARTS_SUPABASE_URL="https://zomtqhwbkzvgbaxfzxvs.supabase.co";
export const CHARTS_SITE_ORIGIN="https://vetointelligence.com";
export const PAY_CURRENCIES=["usdttrc20","usdterc20","btc","eth"] as const;
export type ChartsPayCurrency=typeof PAY_CURRENCIES[number];
export type ChartsBillablePlan="PLUS"|"PRO"|"RESEARCH"|"HELIX";
export type ChartsOrder= {
 order_id:string;user_id:string;plan_code:ChartsBillablePlan;
 billing_cycle:ChartsBillingCycle;price_usd_cents:number;price_currency:"usd";
 pay_currency:ChartsPayCurrency;provider_payment_id:string|null;
 pay_address:string|null;pay_amount:string|null;pay_extra_id:string|null;
 status:string;created_at:string;completed_at:string|null;
 last_reconciled_at:string|null;
 paid_period_from?:string|null;paid_period_until?:string|null;
};
export type ChartsMembership={
 user_id:string;plan_code:ChartsBillablePlan;billing_cycle:ChartsBillingCycle;
 status:"active"|"cancel_at_period_end"|"revoked";
 active_from:string;active_until:string;source_order_id:string;cancelled_at:string|null;
};
type VerifiedOwner={id:string;email:string|null;createdAt:string|null};

function env(name:string){return process.env[name]??"";}
function serviceSecret(){
 return env("VETO_CHARTS_SUPABASE_SECRET_KEY") || env("VETO_CHARTS_SUPABASE_SERVICE_ROLE_KEY");
}
export function chartsServiceReady():boolean{
 const product=env("VETO_CHARTS_PRODUCT_SITE")==="true" ||
    env("VITE_VETO_CHARTS_PRODUCT_SITE")==="true";
 return product&&env("VETO_CHARTS_SUPABASE_URL")===CHARTS_SUPABASE_URL&&
  env("VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY").length>=20&&
  serviceSecret().length>=24;
}
function chartsPaymentInfrastructureReady():boolean{
 return CHARTS_COMMERCE.paymentsLive&&chartsServiceReady()&&
   env("VETO_CHARTS_NOWPAYMENTS_API_KEY").length>=12&&
   env("VETO_CHARTS_NOWPAYMENTS_IPN_SECRET").length>=16;
}
export function chartsBillingEnabled():boolean{
 return chartsPaymentInfrastructureReady()&&env("VETO_CHARTS_PAYMENTS_ENABLED")==="true"&&
   readPublishedChartsSeller(process.env)!==null&&chartsApprovedSaleCountries(process.env).length>0;
}
const canonicalUuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
type ControlInvoice={ownerId:string;orderId:string;plan:"PLUS"|"PRO"|"HELIX";cycle:ChartsBillingCycle};
function controlIdentity(ownerId:string,orderUuid:string,plan:ControlInvoice["plan"],cycle:ChartsBillingCycle):ControlInvoice|null{
 if(ownerId.length!==36||orderUuid.length!==36||!canonicalUuid.test(ownerId)||!canonicalUuid.test(orderUuid))return null;
 return {ownerId,orderId:`vc_${plan.toLowerCase()}_${cycle}_${orderUuid}`,plan,cycle};
}
function chartsControlInvoice(plan?:ChartsBillablePlan){
 if(plan!=="HELIX"&&env("VETO_CHARTS_CONTROL_CHECKOUT_ENABLED")==="true"){
  const chosen=env("VETO_CHARTS_CONTROL_PLAN");
  const cycle=env("VETO_CHARTS_CONTROL_CYCLE");
  if((chosen==="PLUS"||chosen==="PRO")&&(plan===undefined||plan===chosen)&&
     (cycle==="monthly"||cycle==="annual")){
   const control=controlIdentity(env("VETO_CHARTS_CONTROL_OWNER_ID"),env("VETO_CHARTS_CONTROL_ORDER_UUID"),chosen,cycle);
   if(control)return control;
  }
 }
 if(CHARTS_PLANS.HELIX.available&&(plan===undefined||plan==="HELIX")&&env("VETO_CHARTS_HELIX_CONTROL_CHECKOUT_ENABLED")==="true"&&
    env("VETO_CHARTS_HELIX_DELIVERY_CERTIFIED")==="true")
  return controlIdentity(env("VETO_CHARTS_HELIX_CONTROL_OWNER_ID"),env("VETO_CHARTS_HELIX_CONTROL_ORDER_UUID"),"HELIX","monthly");
 return null;
}
export function chartsControlCheckoutConfigured():boolean{
 return chartsPaymentInfrastructureReady()&&chartsControlInvoice()!==null;
}
export function chartsReconciliationEnabled():boolean{
 return chartsPaymentInfrastructureReady();
}
export async function chartsControlCheckoutAvailable(ownerId:string,plan?:ChartsBillablePlan):Promise<Pick<ControlInvoice,"plan"|"cycle">|null>{
 if(plan===undefined){
  for(const candidate of ["PLUS","PRO","HELIX"] as const){
   const ready=await chartsControlCheckoutAvailable(ownerId,candidate);
   if(ready)return ready;
  }
  return null;
 }
 const control=chartsControlInvoice(plan);
 if(!chartsPaymentInfrastructureReady()||!control||control.ownerId!==ownerId)return null;
 try{
  const client=db();
  const [storage,existing,delivery]=await Promise.all([
   billingStorageReady(),
   client.from("vc_billing_orders").select("user_id,status").eq("order_id",control.orderId).maybeSingle(),
   control.plan!=="HELIX"||helixCheckoutStorageReady(client),
  ]);
  const reusable=!existing.data||(existing.data.user_id===ownerId&&pending.includes(existing.data.status));
  return storage&&delivery&&!existing.error&&reusable?{plan:control.plan,cycle:control.cycle}:null;
 }catch{return null;}
}
async function helixCheckoutStorageReady(client:SupabaseClient):Promise<boolean>{
 const [billing,paper]=await Promise.all([client.rpc("vc_billing_helix_checkout_ready"),
  client.from("vc_helix_paper_runs").select("id").limit(1)]);
 return !billing.error&&billing.data===true&&!paper.error;
}
/** HELIX paid delivery and checkout are approved independently of Charts. */
export async function chartsHelixCheckoutEnabled():Promise<boolean>{
 if(!CHARTS_PLANS.HELIX.available||!chartsBillingEnabled()||env("VETO_CHARTS_HELIX_PAYMENT_RELEASE_APPROVED")!=="true"||
    env("VETO_CHARTS_HELIX_DELIVERY_CERTIFIED")!=="true")return false;
 try{return await helixCheckoutStorageReady(db());}
 catch{return false;}
}
export function chartsProviderCallback(){
 return CHARTS_SITE_ORIGIN+"/api/vc-billing/nowpayments/ipn";
}
export function safeChartsOrigin(request:Request):boolean{
 const origin=request.headers.get("origin");
 // Webhook/server calls usually omit Origin. Browser order writes must be
 // same-origin AND carry a bearer token verified against Charts Auth.
 return !origin||origin===CHARTS_SITE_ORIGIN||
   origin==="https://www.vetointelligence.com";
}
export function chartsServiceClient():SupabaseClient{
 if(!chartsServiceReady())throw Error("CHARTS_SERVICE_DISABLED");
 return createClient(CHARTS_SUPABASE_URL,serviceSecret(),{
  auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
  global:{headers:{"X-Client-Info":"veto-charts-billing-v1"}},
 });
}
function db():SupabaseClient{
 return chartsServiceClient();
}
async function requestJSON(url:string,opts:RequestInit,timeoutMs=11000):Promise<Record<string,unknown>>{
 const response=await fetch(url,{...opts,redirect:"error",cache:"no-store",
  signal:AbortSignal.timeout(timeoutMs)});
 const payload=await response.text();
 if(payload.length>80_000)throw Error("PROVIDER_RESPONSE_TOO_LARGE");
 let json:unknown;
 try{json=JSON.parse(payload);}catch{throw Error("PROVIDER_INVALID_JSON");}
 if(!response.ok||!json||typeof json!=="object"||Array.isArray(json))
  throw Error("PROVIDER_HTTP_"+response.status);
 return json as Record<string,unknown>;
}
async function providerJSON(method:"GET"|"POST",endpoint:string,body?:Record<string,unknown>){
 if(!chartsPaymentInfrastructureReady())throw Error("CHARTS_BILLING_DISABLED");
 if(!/^\/(?:payment(?:\/[0-9]{1,32})?)$/.test(endpoint))
  throw Error("PROVIDER_ENDPOINT_DISALLOWED");
 return requestJSON("https://api.nowpayments.io/v1"+endpoint,{
  method,headers:{"x-api-key":env("VETO_CHARTS_NOWPAYMENTS_API_KEY"),
   "Content-Type":"application/json","Accept":"application/json"},
  ...(body?{body:JSON.stringify(body)}:{}),
 });
}
export async function verifyChartsOwner(request:Request):Promise<VerifiedOwner|null>{
 const token=request.headers.get("authorization")?.match(/^Bearer ([A-Za-z0-9._-]{40,7000})$/)?.[1];
 if(!token||!chartsServiceReady())return null;
 try{
  const response=await fetch(CHARTS_SUPABASE_URL+"/auth/v1/user",{
   headers:{apikey:env("VETO_CHARTS_SUPABASE_PUBLISHABLE_KEY"),authorization:"Bearer "+token},
   redirect:"error",cache:"no-store",signal:AbortSignal.timeout(7000),
  });
  if(!response.ok)return null;
  const raw=await response.text();
  if(raw.length>12_000)return null;
  const user=JSON.parse(raw) as Record<string,unknown>;
  if(typeof user["id"]!=="string"||
    !/^[0-9a-f-]{36}$/i.test(user["id"])||
    user["is_anonymous"]===true||
    !user["email_confirmed_at"]){
    return null;
  }
  return {id:user["id"],email:typeof user["email"]==="string"?user["email"]:null,
   createdAt:typeof user["created_at"]==="string"?user["created_at"]:null};
 }catch{return null;}
}
async function billingStorageReady():Promise<boolean>{
 try{
  const client=db();
  const [orders,members]=await Promise.all([
    client.from("vc_billing_orders").select("order_id").limit(1),
    client.from("vc_billing_memberships").select("user_id").limit(1),
  ]);
  return !orders.error&&!members.error;
 }catch{return false;}
}
type PublicChartsPlan=Exclude<ChartsBillablePlan,"RESEARCH">;
export async function chartsPublicCheckoutPlans():Promise<PublicChartsPlan[]>{
 if(!chartsBillingEnabled())return [];
 const requested=env("VETO_CHARTS_PUBLIC_SALE_PLANS").split(",");
 if(requested.some(plan=>plan!=="PLUS"&&plan!=="PRO"&&plan!=="HELIX"))return [];
 // Explicit owner-approved first-customer release. The seller's private control
 // transfer is an operational rehearsal, not proof for any customer's payment.
 // Seller, buyer markets, account auth, provider verification and database
 // settlement remain mandatory; HELIX admission is separate.
 const firstCustomerLaunch=env("VETO_CHARTS_FIRST_CUSTOMER_LAUNCH_APPROVED")==="true";
 try{
  const client=db();
  if(!await billingStorageReady())return [];
  if(!firstCustomerLaunch){
   const orderId=env("VETO_CHARTS_VERIFIED_CONTROL_ORDER_ID");
   const match=/^vc_(plus|pro)_(monthly|annual)_(.+)$/.exec(orderId);
   if(!match||!canonicalUuid.test(match[3]!))return [];
   const proofPlan=match[1]==="plus"?"PLUS":"PRO";
   const proofCycle=match[2]==="monthly"?"monthly":"annual";
   const proof=await client.from("vc_billing_orders")
    .select("provider_payment_id,pay_amount,completed_at,paid_period_from,paid_period_until")
    .eq("order_id",orderId).eq("status","finished").eq("plan_code",proofPlan)
    .eq("billing_cycle",proofCycle).eq("price_usd_cents",chartsFixedPriceCents(proofPlan,proofCycle)).maybeSingle();
   const paymentId=chartsProviderPaymentId(proof.data?.provider_payment_id);
   if(proof.error||!paymentId||!proof.data?.completed_at||!proof.data.paid_period_from||!proof.data.paid_period_until||
    chartsCryptoAmount(proof.data.pay_amount)===null)return [];
   const events=await client.from("vc_billing_events").select("state").eq("order_id",orderId)
    .eq("provider_payment_id",paymentId).eq("state","finished").limit(1);
   if(events.error||!events.data?.length)return [];
  }
  const plans:PublicChartsPlan[]=[];
  for(const plan of ["PLUS","PRO"] as const){
   if(requested.includes(plan)&&CHARTS_PLANS[plan].available)plans.push(plan);
  }
  if(requested.includes("HELIX")&&await chartsHelixCheckoutEnabled())plans.push("HELIX");
  return plans;
 }catch{return [];}
}
/** Owner-bound pilot offers use the regular commercial checkout and disclosures. */
export async function chartsOwnerCheckoutOffers(ownerId:string){
 const raw=env("VETO_CHARTS_CHECKOUT_INVITES");
 if(raw&&canonicalUuid.test(ownerId)&&chartsBillingEnabled()){
  const entries=raw.split(",").map(entry=>/^([0-9a-f-]{36}):(PLUS|PRO|HELIX)$/.exec(entry.trim()));
  if(entries.every(entry=>entry&&canonicalUuid.test(entry[1]!))){
   const selected=new Set(entries.filter(entry=>entry?.[1]===ownerId).map(entry=>entry![2] as PublicChartsPlan));
   if(selected.size&&await billingStorageReady()){
    const plans:PublicChartsPlan[]=[];
    for(const plan of selected){
     if(plan==="HELIX"?await chartsHelixCheckoutEnabled():CHARTS_PLANS[plan].available)plans.push(plan);
    }
    if(plans.length)return {plans,inviteOnly:true};
   }
  }
 }
 return {plans:await chartsPublicCheckoutPlans(),inviteOnly:false};
}
function centsFor(plan:ChartsBillablePlan,cycle:ChartsBillingCycle){
 return chartsFixedPriceCents(plan as PaidChartsPlan,cycle);
}
function knownPayCurrency(v:unknown):v is ChartsPayCurrency{
 return typeof v==="string"&&(PAY_CURRENCIES as readonly string[]).includes(v);
}
function orderIdFor(plan:ChartsBillablePlan,cycle:ChartsBillingCycle){
 return "vc_"+plan.toLowerCase()+"_"+cycle+"_"+randomUUID();
}
const pending=["created","waiting","confirming","confirmed","sending","partially_paid"];
async function activeMembership(client:SupabaseClient,userId:string){
 const result=await client.from("vc_billing_memberships").select("*").eq("user_id",userId).maybeSingle();
 if(result.error)throw Error("MEMBERSHIP_UNAVAILABLE");
 return result.data as ChartsMembership|null;
}
async function legacyProActive(client:SupabaseClient,userId:string){
 const q=await client.from("vc_entitlements").select("tier,active_until").eq("user_id",userId).maybeSingle();
 if(q.error)throw Error("LEGACY_ACCESS_UNAVAILABLE");
 return q.data?.tier==="PRO"&&q.data?.active_until&&Date.parse(q.data.active_until)>Date.now();
}
export async function chartsAccountSnapshot(userId:string){
 const client=db();
 const [membership,orders,notices,payable]=await Promise.all([
  activeMembership(client,userId),
  client.from("vc_billing_orders")
   .select("order_id,plan_code,billing_cycle,price_usd_cents,pay_currency,status,created_at,completed_at")
   .eq("user_id",userId).order("created_at",{ascending:false}).limit(12),
  client.from("vc_billing_notifications")
   .select("id,kind,order_id,created_at")
   .eq("user_id",userId).order("created_at",{ascending:false}).limit(8),
  // The 12-item history is for display only: an old unpaid invoice must still
  // be discoverable after many newer finished/failed/refunded orders.
  // "created" has no verified provider wallet and is retried through checkout.
  client.from("vc_billing_orders").select("order_id")
   .eq("user_id",userId).in("status",pending.filter(s=>s!=="created"))
   .order("created_at",{ascending:false}).limit(1),
 ]);
 if(orders.error||notices.error||payable.error)throw Error("BILLING_ACCOUNT_UNAVAILABLE");
 const legacy=await client.from("vc_entitlements")
   .select("user_id,tier,active_until,updated_at").eq("user_id",userId).maybeSingle();
 if(legacy.error||(legacy.data!==null&&legacy.data?.user_id!==userId))throw Error("LEGACY_MEMBERSHIP_UNAVAILABLE");
 if(membership!==null&&membership.user_id!==userId)throw Error("BILLING_ACCOUNT_UNAVAILABLE");
 const stars=await readChartsStarsAccess(client,userId);
 const nowMs=Date.now();
 const webTier=resolveChartsOwnerTier(userId,membership,legacy.data,nowMs);
 const starsChosen=stars!==null&&resolveChartsOwnerTier(userId,stars,null,nowMs)!=="FREE"&&preferChartsStarsAccess(webTier,membership?.active_until??legacy.data?.active_until,stars);
 const tier=starsChosen&&stars?stars.plan_code:webTier;
 const active=membership!==null&&tier!=="FREE";
 const legacyActive=membership===null&&tier==="PRO";
 return {tier, active:tier!=="FREE",
   membership:starsChosen&&stars?{
    tier:stars.plan_code,cycle:"stars",status:stars.status,activeFrom:stars.active_from,activeUntil:stars.active_until,
    cancelAtPeriodEnd:stars.status==="cancel_at_period_end",
   }:active&&membership?{
    tier:membership.plan_code,cycle:membership.billing_cycle,
    status:membership.status,
    activeFrom:membership.active_from,activeUntil:membership.active_until,
    cancelAtPeriodEnd:membership.status==="cancel_at_period_end",
   }:legacyActive?{
    tier:"PRO",cycle:"legacy",status:"legacy",
    activeFrom:legacy.data?.updated_at??new Date().toISOString(),
    activeUntil:legacy.data?.active_until??"",
    cancelAtPeriodEnd:false,
   }:null,
   orders:orders.data??[],notifications:notices.data??[],
   pendingPayableOrderId:payable.data?.[0]?.order_id??null,
   recurring:starsChosen&&stars?.status==="active"};
}
async function getOwnOrder(userId:string,orderId:string){
 if(!/^vc_(plus|pro|research|helix)_(monthly|annual)_[0-9a-f-]{36}$/i.test(orderId))
  throw Error("INVALID_CHARTS_ORDER_ID");
 const q=await db().from("vc_billing_orders").select("*")
  .eq("order_id",orderId).eq("user_id",userId).maybeSingle();
 if(q.error)throw Error("ORDER_READ_FAILED");
 return q.data as ChartsOrder|null;
}
/**
 * V252 paid HELIX delivery receipt. Never infer a paid entitlement from a
 * browser status, legacy PRO mirror, or pilot flag. The owner must own an
 * actual finished HELIX invoice with a recorded, bounded paid period AND a
 * current exact HELIX membership in the Charts database.
 *
 * A verified order whose period is over is not current access. A missing or
 * malformed paid interval is a server error, not a grant.
 */
export async function chartsHelixPaidDelivery(userId:string,orderId:string){
 const order=await getOwnOrder(userId,orderId);
 if(!order)return null;
 if(order.plan_code!=="HELIX")throw Error("INVALID_PLAN_SELECTION");
 const membership=order.status==="finished"?await activeMembership(db(),userId):null;
 const delivery=resolveHelixPaidDelivery(userId,order,membership);
 if(!delivery.integrityOk)throw Error("HELIX_DELIVERY_UNVERIFIED");
 return {paid:delivery.paid,paidTermActive:delivery.paidTermActive,
  accessGranted:delivery.accessGranted};
}
export async function chartsOwnerOrder(userId:string,orderId:string){
 const order=await getOwnOrder(userId,orderId);
 if(!order)return null;
 return {
  orderId:order.order_id,plan:order.plan_code,
  cycle:order.billing_cycle,status:order.status,
  amountUsdCents:order.price_usd_cents,
  payCurrency:order.pay_currency,
  payAddress:order.status==="waiting"?order.pay_address:null,
  payAmount:order.status==="waiting"?order.pay_amount:null,
  payExtraId:order.status==="waiting"?order.pay_extra_id:null,createdAt:order.created_at,
  paidAt:order.completed_at,
 };
}
export async function beginChartsPayment(input:{
 userId:string;plan:ChartsBillablePlan;cycle:ChartsBillingCycle;
 payCurrency:ChartsPayCurrency;
 policyRevision?:unknown;buyerCountry?:unknown;
}){
 if(!["PLUS","PRO","RESEARCH","HELIX"].includes(input.plan)||
   (input.cycle!=="monthly"&&input.cycle!=="annual")||
   !knownPayCurrency(input.payCurrency))throw Error("INVALID_PLAN_SELECTION");
 if(input.plan==="RESEARCH")throw Error("RESEARCH_NOT_LAUNCHED");
 // The catalogue release hold applies to EVERY new HELIX checkout, including
 // owner control and invite offers. Existing invoice reads and settlement stay open.
 if(input.plan==="HELIX"&&!CHARTS_PLANS.HELIX.available)throw Error("HELIX_NOT_LAUNCHED");
 const candidate=chartsControlInvoice(input.plan);
 const control=candidate?.cycle===input.cycle&&
   await chartsControlCheckoutAvailable(input.userId,input.plan)?candidate:null;
 const offers=control?null:await chartsOwnerCheckoutOffers(input.userId);
 const commercialCheckout=offers?.plans.includes(input.plan)===true&&
   (!offers.inviteOnly||input.cycle==="monthly");
 if(!commercialCheckout&&!control)throw Error("CHARTS_BILLING_DISABLED");
 if(input.plan==="HELIX"&&input.cycle!=="monthly")
  throw Error("HELIX_NOT_LAUNCHED");
 if(commercialCheckout){
  if(input.policyRevision!==CHARTS_BILLING_POLICY_REVISION)throw Error("BILLING_POLICY_ACCEPTANCE_REQUIRED");
  if(typeof input.buyerCountry!=="string"||!chartsApprovedSaleCountries(process.env).includes(input.buyerCountry))
   throw Error("BUYER_COUNTRY_NOT_AVAILABLE");
 }
 const client=db();
 // An interrupted provider API call can leave an unbound intent. No wallet
 // was ever released. Unlock only those aged >=15 minutes, never a real
 // payment with a provider id or a deposit address.
 const staleOrders=client.from("vc_billing_orders")
  .update({status:"expired",updated_at:new Date().toISOString()})
  .eq("user_id",input.userId).eq("status","created")
  .is("provider_payment_id",null).is("pay_address",null)
  .lt("created_at",new Date(Date.now()-15*60_000).toISOString());
 const stale=await (control?staleOrders.eq("order_id",control.orderId):staleOrders);
 if(stale.error)throw Error("STALE_ORDER_CLEANUP_UNAVAILABLE");
 const existing=await client.from("vc_billing_orders").select("*")
   .eq("user_id",input.userId).in("status",pending)
   .order("created_at",{ascending:false}).limit(1);
 if(existing.error)throw Error("ORDER_QUERY_FAILED");
 if(existing.data?.[0]){
  const item=existing.data[0] as ChartsOrder;
  // Do not substitute a different plan or billing cycle silently.
  if((control&&item.order_id!==control.orderId)||item.plan_code!==input.plan||item.billing_cycle!==input.cycle||
     item.pay_currency!==input.payCurrency)
    throw Error("CHECKOUT_ALREADY_IN_PROGRESS");
  if(!item.provider_payment_id||!item.pay_address)
    throw Error("CHECKOUT_PREPARING");
  // No new charge when an identical, verified pending order exists.
  return {reused:true,...(await chartsOwnerOrder(input.userId,item.order_id))};
 }
 const membership=await activeMembership(client,input.userId);
 if(membership&&membership.status!=="revoked"&&
    Date.parse(membership.active_until)>Date.now()){
  if(membership.plan_code!==input.plan)throw Error("CHANGE_PLAN_AFTER_EXPIRY");
  if(membership.status==="cancel_at_period_end")throw Error("RENEWAL_PREFERENCE_PAUSED");
  if(Date.parse(membership.active_until)-Date.now()>7*86400_000)
   throw Error("RENEWAL_NOT_DUE");
 } else if(!membership&&await legacyProActive(client,input.userId)) {
  // Existing PRO access granted outside this billing system is respected;
  // billing may not overwrite or double-charge its owner.
  throw Error("EXISTING_PRO_ACCESS");
 }
 const expected=centsFor(input.plan,input.cycle);
 if(!expected)throw Error("INVALID_PLAN_PRICE");
 const orderId=control?.orderId??orderIdFor(input.plan,input.cycle);
 const created=await client.from("vc_billing_orders").insert({
   order_id:orderId,user_id:input.userId,plan_code:input.plan,
   billing_cycle:input.cycle,price_usd_cents:expected,
   pay_currency:input.payCurrency,status:"created",
   ...(commercialCheckout?{billing_policy_revision:CHARTS_BILLING_POLICY_REVISION,buyer_country:input.buyerCountry}:{}),
  }).select("*").single();
 if(created.error){
  if(created.error.message==="STARS_MEMBERSHIP_ACTIVE")throw Error("STARS_MEMBERSHIP_ACTIVE");
  if(created.error.code==="P0001"&&created.error.message==="HELIX_COHORT_FULL")
   throw Error("HELIX_COHORT_FULL");
  if(created.error.code==="23505")throw Error("CHECKOUT_ALREADY_IN_PROGRESS");
  throw Error("ORDER_CREATE_FAILED");
 }
 // Only the server constructs the price and callback. No browser-provided
 // wallet, amount, order ID, success URL or fiat recipient is ever trusted.
 let createdProvider:Record<string,unknown>;
 try{
  createdProvider=await providerJSON("POST","/payment",{
   price_amount:expected/100,price_currency:"usd",pay_currency:input.payCurrency,
   order_id:orderId,order_description:(input.plan==="HELIX"?"HELIX Private":"VETO Charts "+input.plan)+" "+input.cycle,
   ipn_callback_url:chartsProviderCallback(),
  });
 }catch{
  // The customer never received a wallet. Release their pending intent
  // so they can safely retry if provider checkout creation failed.
  await client.from("vc_billing_orders").update({status:"failed",updated_at:new Date().toISOString()})
    .eq("order_id",orderId).eq("status","created").is("provider_payment_id",null);
  throw Error("PROVIDER_CREATE_UNAVAILABLE");
 }
 const paymentId=chartsProviderPaymentId(createdProvider["payment_id"]);
 const payAddress=createdProvider["pay_address"];
 const payAmount=createdProvider["pay_amount"];
 const currency=createdProvider["pay_currency"];
 const paymentStatus=createdProvider["payment_status"];
 const priceUsd=createdProvider["price_amount"];
 if(!paymentId||
   typeof payAddress!=="string"||payAddress.length<5||payAddress.length>256||
   chartsCryptoAmount(payAmount)===null||currency!==input.payCurrency||
   !["waiting","confirming","confirmed"].includes(String(paymentStatus??"waiting"))||
   (priceUsd!==undefined&&Number(priceUsd)!==expected/100)||
   (createdProvider["order_id"]!==undefined&&createdProvider["order_id"]!==orderId)){
  // Keep order in "created": no payment address is disclosed on failure.
  throw Error("PROVIDER_PAYMENT_IDENTITY_INVALID");
 }
 const bind=await client.from("vc_billing_orders").update({
  provider_payment_id:paymentId,pay_address:payAddress,
  pay_amount:String(payAmount),
  pay_extra_id:typeof createdProvider["payin_extra_id"]==="string"?
   createdProvider["payin_extra_id"]:null,
  status:"waiting",updated_at:new Date().toISOString(),
 }).eq("order_id",orderId).eq("user_id",input.userId)
  .eq("status","created").is("provider_payment_id",null).select("order_id").single();
 if(bind.error||!bind.data)throw Error("PAYMENT_BINDING_UNAVAILABLE");
 return {reused:false,...(await chartsOwnerOrder(input.userId,orderId))};
}
async function providerReceipt(paymentId:string){
 if(!chartsProviderPaymentId(paymentId))throw Error("INVALID_PAYMENT_ID");
 return providerJSON("GET","/payment/"+paymentId);
}
/** Verify a provider-fetched receipt, then run the atomic DB settlement RPC. */
async function reconcileVerifiedReceipt(order:ChartsOrder){
 if(!chartsReconciliationEnabled())throw Error("CHARTS_BILLING_DISABLED");
 if(!order.provider_payment_id)throw Error("ORDER_NOT_BOUND");
 const receipt=await providerReceipt(order.provider_payment_id);
 const stored:StoredChartsOrderIdentity={
  orderId:order.order_id,providerPaymentId:order.provider_payment_id,
  plan:order.plan_code,cycle:order.billing_cycle,
  priceUsdCents:order.price_usd_cents,priceCurrency:"usd",
  payCurrency:order.pay_currency,payAmount:order.pay_amount,state:order.status as StoredChartsOrderIdentity["state"],
 };
 const verification=verifyChartsProviderReceipt(stored,receipt);
 if(!verification.ok)throw Error("PROVIDER_VERIFICATION_"+verification.reason);
 const digest=createHash("sha256").update(JSON.stringify(receipt)).digest("hex");
 const saved=await db().rpc("vc_billing_commit_verified_payment",{
  p_order_id:order.order_id,p_payment_id:order.provider_payment_id,
  p_state:verification.state,p_digest:digest,
 });
 if(saved.error)throw Error("ATOMIC_SETTLEMENT_UNAVAILABLE");
 // The SQL RPC writes order=finished + membership + legacy mirror atomically.
 // Check that the exact HELIX paid entitlement is readable before ACKing a
 // confirmed payment. If storage is unavailable the IPN returns 503 for retry;
 // it must never declare success without entitlement verification.
 if(order.plan_code==="HELIX"&&verification.state==="finished"){
  const delivery=await chartsHelixPaidDelivery(order.user_id,order.order_id);
  if(!delivery?.paid||delivery.paidTermActive&&!delivery.accessGranted)
   throw Error("HELIX_DELIVERY_UNVERIFIED");
 }
 return saved.data as {status:string;activated:boolean;revoked:boolean};
}
export async function verifiedChartsIpn(payload:unknown,signature:string|null){
 const secret=env("VETO_CHARTS_NOWPAYMENTS_IPN_SECRET");
 if(!verifyChartsIpnSignature(payload,signature,secret))
  throw Error("INVALID_IPN_SIGNATURE");
 if(!payload||typeof payload!=="object"||Array.isArray(payload))
  throw Error("INVALID_IPN_BODY");
 const p=payload as Record<string,unknown>;
 const orderId=p["order_id"],paymentId=chartsProviderPaymentId(p["payment_id"]);
 if(typeof orderId!=="string"||
    !/^vc_(plus|pro|research|helix)_(monthly|annual)_[0-9a-f-]{36}$/i.test(orderId)||
    !paymentId)throw Error("INVALID_IPN_IDENTITY");
 const lookup=await db().from("vc_billing_orders").select("*").eq("order_id",orderId).maybeSingle();
 if(lookup.error||!lookup.data)throw Error("ORDER_NOT_FOUND");
 const order=lookup.data as ChartsOrder;
 if(order.provider_payment_id!==paymentId)throw Error("IPN_PROVIDER_ID_MISMATCH");
 return reconcileVerifiedReceipt(order);
}
export async function manuallyReconcileCharts(userId:string,orderId:string){
 const order=await getOwnOrder(userId,orderId);
 if(!order)throw Error("ORDER_NOT_FOUND");
 if(!chartsReconciliationEnabled())throw Error("CHARTS_BILLING_DISABLED");
 if(!order.provider_payment_id)throw Error("ORDER_NOT_BOUND");
 if(!pending.includes(order.status)){
  if(order.plan_code==="HELIX"&&order.status==="finished"){
   const delivery=await chartsHelixPaidDelivery(userId,orderId);
   if(!delivery?.paid||delivery.paidTermActive&&!delivery.accessGranted)
    throw Error("HELIX_DELIVERY_UNVERIFIED");
   return {status:order.status,activated:false,revoked:false,accessGranted:delivery.accessGranted};
  }
  return {status:order.status,activated:false,revoked:false};
 }
 const lock=await db().rpc("vc_billing_claim_reconcile",{p_order_id:orderId});
 if(lock.error)throw Error("RECONCILIATION_RATE_LIMIT_UNAVAILABLE");
 if(lock.data!==true)throw Error("RECONCILIATION_TOO_SOON");
 return reconcileVerifiedReceipt(order);
}
export async function setChartsRenewalPreference(userId:string,cancelAtPeriodEnd:boolean){
 const membership=await activeMembership(db(),userId);
 if(!membership)return {ok:false,reason:"NO_MEMBERSHIP"};
 const active=Date.parse(membership.active_until)>Date.now()&&membership.status!=="revoked";
 if(!active)return {ok:false,reason:"MEMBERSHIP_EXPIRED"};
 const status=cancelAtPeriodEnd?"cancel_at_period_end":"active";
 if(membership.status===status)return {ok:true};
 const now=new Date().toISOString();
 const saved=await db().from("vc_billing_memberships").update({
   status,cancelled_at:cancelAtPeriodEnd?now:null,updated_at:now,
 }).eq("user_id",userId).eq("source_order_id",membership.source_order_id)
  .eq("status",membership.status).select("user_id").maybeSingle();
 if(saved.error)throw Error("CANCELLATION_UNAVAILABLE");
 return {ok:!!saved.data};
}
