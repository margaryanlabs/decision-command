import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";

const read=(path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const sql=read("supabase/charts-migrations/20261112172617_vc_charts_one_time_billing_atomic_foundation.sql");
const engine=read("src/lib/veto-charts-billing.server.ts");

test("live Charts billing has a separate immutable project and merchant namespace",()=>{
 assert.match(engine,/CHARTS_SUPABASE_URL="https:\/\/zomtqhwbkzvgbaxfzxvs\.supabase\.co"/);
 assert.match(engine,/VETO_CHARTS_NOWPAYMENTS_API_KEY/);
 assert.match(engine,/VETO_CHARTS_NOWPAYMENTS_IPN_SECRET/);
 assert.match(engine,/VETO_CHARTS_PAYMENTS_ENABLED/);
 assert.doesNotMatch(engine,/process\.env\["NOWPAYMENTS_API_KEY"\]/);
 assert.doesNotMatch(engine,/supabase-auth\.server/);
});
test("only explicitly enabled server products can attempt payment",()=>{
 assert.match(engine,/env\("VETO_CHARTS_PAYMENTS_ENABLED"\)==="true"/);
 assert.match(engine,/env\("VETO_CHARTS_SUPABASE_URL"\)===CHARTS_SUPABASE_URL/);
 assert.match(engine,/function chartsBillingEnabled/);
});
test("two-key launch interlock: app approval alone cannot enable merchant charges",()=>{
 const catalogue=read("src/domain/veto-charts-commerce.ts");
 assert.match(catalogue,/paymentsLive: true/);
 assert.match(engine,/import \{[^}]*\bCHARTS_COMMERCE,CHARTS_PLANS,type ChartsBillingCycle\}/);
 assert.match(engine,/return CHARTS_COMMERCE\.paymentsLive&&chartsServiceReady\(\)&&/);
 assert.match(engine,/env\("VETO_CHARTS_PAYMENTS_ENABLED"\)==="true"/);
});

test("Charts account uses RLS membership truth, and revoked billing suppresses legacy Pro",()=>{
 const account=read("src/components/charts/veto-charts-account.tsx");
 assert.match(account,/vc_billing_memberships/);
 assert.match(account,/\.eq\("user_id",user\.id\)/);
 assert.match(account,/select\("user_id,plan_code,status,active_from,active_until"\)/);
 assert.match(account,/const plan=billing\.error\?"FREE":resolveChartsOwnerTier\(user.id,billing.data,entitlement.data\)/);
 // Both independently verified membership sources use one evaluation timestamp.
 assert.match(engine,/if\(legacy\.error\|\|\(legacy\.data!==null&&legacy\.data\?\.user_id!==userId\)\)throw Error\("LEGACY_MEMBERSHIP_UNAVAILABLE"\)/);
 assert.match(engine,/if\(membership!==null&&membership\.user_id!==userId\)throw Error\("BILLING_ACCOUNT_UNAVAILABLE"\)/);
 assert.match(engine,/const stars=await readChartsStarsAccess\(client,userId\);/);
 assert.match(engine,/const nowMs=Date\.now\(\);/);
 assert.match(engine,/const webTier=resolveChartsOwnerTier\(userId,membership,legacy\.data,nowMs\);/);
 assert.match(engine,/stars!==null&&resolveChartsOwnerTier\(userId,stars,null,nowMs\)!=="FREE"&&preferChartsStarsAccess\(webTier,/);
 assert.match(engine,/const tier=starsChosen&&stars\?stars\.plan_code:webTier;/);
 const starsAccess=read("src/lib/veto-charts-stars-access.server.ts");
 assert.match(starsAccess,/process\.env\["VETO_TELEGRAM_STARS_ENTITLEMENTS"\]!=="true"\)return null/);
 assert.match(starsAccess,/\.eq\("user_id",ownerId\)\.maybeSingle\(\)/);
 assert.match(starsAccess,/data\.user_id!==ownerId/);
 assert.match(starsAccess,/resolveChartsOwnerTier\(ownerId,data,null\)==="FREE"\)return null/);
});

test("browser-supplied amounts, IPN urls, wallets and user ID are not used at checkout",()=>{
 const route=read("src/routes/api.vc-billing.checkout.ts");
 assert.match(route,/verifyChartsOwner\(request\)/);
 assert.match(route,/permittedBillingWrite\(request\)/);
 assert.match(route,/beginChartsPayment\(\{userId:owner\.id/);
 assert.doesNotMatch(route,/body\["userId"\]|body\.userId/);
 for(const key of ["price_amount:expected/100","ipn_callback_url:chartsProviderCallback()","orderIdFor(input.plan,input.cycle)"]){
  assert.ok(engine.includes(key),key);
 }
});
test("real NOWPayments API is server-only and payment identity must match",()=>{
 assert.match(engine,/https:\/\/api\.nowpayments\.io\/v1/);
 assert.match(engine,/createdProvider\["payment_id"\]/);
 assert.match(engine,/createdProvider\["pay_currency"\]/);
 assert.match(engine,/createdProvider\["order_id"\]/);
 assert.match(engine,/verifyChartsProviderReceipt\(stored,receipt\)/);
});
test("IPN always checks merchant HMAC then separately fetches provider receipt",()=>{
 const webhook=read("src/routes/api.vc-billing.nowpayments.ipn.ts");
 assert.match(webhook,/x-nowpayments-sig/);
 assert.match(engine,/verifyChartsIpnSignature\(payload,signature,secret\)/);
 assert.match(engine,/return reconcileVerifiedReceipt\(order\)/);
 assert.match(engine,/const receipt=await providerReceipt\(order\.provider_payment_id\)/);
 assert.match(engine,/db\(\)\.rpc\("vc_billing_commit_verified_payment"/);
 assert.doesNotMatch(webhook,/grantPro|entitlements.*update/);
});
test("SQL writes membership only inside a locked once-only payment transition",()=>{
 assert.match(sql,/from public\.vc_billing_orders where order_id=p_order_id for update/i);
 assert.match(sql,/if p_state='finished' and o\.status<>'finished'/);
 assert.match(sql,/on conflict\(user_id\) do update/);
 assert.match(sql,/source_order_id/);
 assert.match(sql,/on conflict do nothing/);
 assert.match(sql,/case when o\.plan_code in \('PRO','RESEARCH'\) then 'PRO' else 'FREE' end/);
});
test("discount cannot be spoofed by changing the amount on a client",()=>{
 assert.match(sql,/vc_billing_exact_catalogue_price/);
 assert.match(sql,/price_usd_cents=1900/);
 assert.match(sql,/price_usd_cents=4900/);
 assert.match(sql,/price_usd_cents=199000/);
 assert.match(engine,/centsFor\(input\.plan,input\.cycle\)/);
});
test("tables use RLS and clients cannot insert or update their own paid status",()=>{
 for(const name of ["vc_billing_orders","vc_billing_memberships","vc_billing_events",
                   "vc_billing_notifications","vc_billing_founding_seats"]){
  assert.ok(sql.includes("alter table public."+name+" enable row level security"),name);
  assert.ok(sql.includes("revoke all on table public."+name+" from public, anon, authenticated"),name);
 }
 assert.match(sql,/grant select on public\.vc_billing_memberships to authenticated/);
 assert.doesNotMatch(sql,/grant (?:all|insert|update) on public\.vc_billing_memberships to authenticated/);
 for(const fn of ["vc_billing_commit_verified_payment","vc_billing_claim_reconcile"]){
  assert.ok(sql.includes("revoke all on function public."+fn),fn);
  assert.ok(sql.includes("grant execute on function public."+fn),fn);
 }
});
test("refunds revoke only the last linked order and never double-add a month",()=>{
 assert.match(sql,/p_state='refunded' and o\.status='finished'/);
 assert.match(sql,/source_order_id=o\.order_id/);
 assert.match(sql,/active_until=now\(\)/);
 assert.match(sql,/o\.status='finished' and p_state not in \('finished','refunded'\)/);
});
test("owner-only polling and explicit 45-second refresh limit",()=>{
 const status=read("src/routes/api.vc-billing.status.ts");
 const refresh=read("src/routes/api.vc-billing.reconcile.ts");
 assert.match(status,/verifyChartsOwner\(request\)/);
 assert.match(refresh,/verifyChartsOwner\(request\)/);
 assert.match(engine,/\.eq\("user_id",userId\)\.maybeSingle\(\)/);
 assert.match(sql,/last_reconciled_at<now\(\)-interval '45 seconds'/);
});
test("no autopay, customer can renew or cancel while retaining paid access",()=>{
 assert.match(engine,/RENEWAL_NOT_DUE/);
 assert.match(engine,/CHANGE_PLAN_AFTER_EXPIRY/);
 assert.match(engine,/cancel_at_period_end/);
 const ui=read("src/components/charts/veto-charts-billing-checkout.tsx");
 assert.match(ui,/There are no recurring charges/);
 assert.doesNotMatch(ui,/card_number|private_key|seed_phrase|transferFrom/);
});
test("live SSR and Vite Charts routers both include billing while legacy institutional routes stay separate",()=>{
 assert.match(read("src/routes/billing.tsx"),/VITE_VETO_CHARTS_PRODUCT_SITE/);
 const standalone=read("review/charts/main.tsx");
 assert.match(standalone,/path:"\/billing"/);
 assert.match(standalone,/root.addChildren\(\[index, charts,/);
 assert.match(standalone,/path:\s*"\/pricing"/);
 assert.match(standalone,/path:\s*"\/billing"/);
 const preview=read("scripts/prepare-charts-render-preview.mjs");
 for(const route of ["veto-charts","pricing","billing","register","community","eye-lite"])
   assert.ok(preview.includes('"'+route+'"'),"Missing preview route "+route);
});
test("membership UI reconciles paid state from Charts server and never localStorage pricing",()=>{
 const frontend=read("src/components/charts/veto-charts-billing-dashboard.tsx");
 assert.match(frontend,/api\/vc-billing\/membership/);
 assert.match(frontend,/cancel_at_period_end/);
 assert.match(frontend,/snapshot\.active/);
 const account=read("src/components/charts/veto-charts-account.tsx");
 assert.match(account,/vc_billing_memberships/);
 assert.match(account,/VetoChartsBillingDashboard/);
});
test("Founding access remains protected from overselling and is not automatically purchasable",()=>{
 const catalogue=read("src/domain/veto-charts-commerce.ts");
 assert.match(catalogue,/foundingEnrollmentLive: false/);
 assert.match(sql,/seat_number between 1 and 100/);
 const checkout=read("src/routes/api.vc-billing.checkout.ts");
 assert.doesNotMatch(checkout,/FOUNDING_100|FOUNDING_PRICE/);
});


test("Checkout and pricing use approved Obsidian/Burgundy/White with local accessible glass only",()=>{
 const css=read("src/components/charts/veto-charts-billing-glass.css");
 const priceCss=read("src/components/charts/veto-charts-membership-brand.css");
 const checkout=read("src/components/charts/veto-charts-billing-checkout.tsx");
 const pricing=read("src/components/charts/veto-charts-membership.tsx");
 assert.match(checkout,/import "\.\/veto-charts-billing-glass\.css"/);
 assert.match(pricing,/import "\.\/veto-charts-membership-brand\.css"/);
 assert.match(checkout,/className="vc-billing-logo"/);
 assert.match(checkout,/src="\/veto-mark\.svg"/);
 assert.match(checkout,/className="vc-billing-progress"/);
 assert.match(checkout,/aria-current=\{index\+1===currentStep\?"step":undefined\}/);
 for(const token of [".vc-billing-card {",".vc-billing-locked {",
  "backdrop-filter:blur(26px)","--vcb-red:#681A2B","background:#0A0A0C"]){
  assert.ok(css.includes(token),token);
 }
 assert.match(priceCss,/\.vc-money \{/);
 assert.match(priceCss,/--vcm-accent:#681A2B/);
 assert.match(css,/--vcb-red-soft:#D7A9B7/);
 assert.doesNotMatch(css,/#b34a45|#bd5651|#923a37/i);
 assert.doesNotMatch(css,/#8eb9c7|#a9475e|#714b66|#265164/i);
 assert.match(css,/@supports not/);
 assert.match(css,/@media\(max-width:560px\)/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
 assert.doesNotMatch(css,/(?:^|\n)\s*(?:html|body|:root)\s*\{/);
});
test("Disabled checkout offers honest price preview without creating a charge",()=>{
 const checkout=read("src/components/charts/veto-charts-billing-checkout.tsx");
 assert.match(checkout,/!ready&&!order\?<div className="vc-billing-locked"/);
 assert.match(checkout,/className="vc-billing-preview-price"/);
 assert.match(checkout,/className="vc-billing-primary" disabled/);
 assert.match(checkout,/onClick=\{\(\)=>setPlan\(p\)\}/);
 assert.match(checkout,/onClick=\{\(\)=>setCycle\("annual"\)\}/);
 assert.match(checkout,/!ready\|\|busy/);
});

test("gateway outages never revoke paid access or fabricate a FREE downgrade",()=>{
 const membership=read("src/routes/api.vc-billing.membership.ts");
 const dashboard=read("src/components/charts/veto-charts-billing-dashboard.tsx");
 // Only new checkout, signed IPN and reconciliation depend on payment readiness.
 assert.match(membership,/if\(!chartsServiceReady\(\)\)return billingJSON\(\{ok:true,ready:false,code:"MEMBERSHIP_NOT_CONFIGURED"\}\)/);
 assert.match(membership,/chartsAccountSnapshot\(owner\.id\)/);
 assert.match(membership,/paymentsReady:offers.plans\.length>0/);
 assert.doesNotMatch(membership,/if\(!chartsBillingEnabled\(\)\)return billingJSON\(\{ok:true,ready:false,tier:"FREE"/);
 assert.match(membership,/if\(!chartsServiceReady\(\)\)return billingJSON\(\{ok:false,code:"MEMBERSHIP_NOT_CONFIGURED"\},503\)/);
 assert.match(dashboard,/snapshot\.paymentsReady&&\(!active\|\|renewalAvailable\)/);
 assert.match(dashboard,/Membership verification is temporarily unavailable/);
 assert.match(dashboard,/This does not mean your paid access was revoked/);
 assert.match(dashboard,/A verified membership remains valid through its listed date/);
 assert.match(dashboard,/cancel_at_period_end/);
 assert.match(dashboard,/updated.ok!==true/);
 assert.match(dashboard,/resume_manual_renewal/);
 assert.ok(dashboard.includes('m?.tier!=="RESEARCH"'));
});

test("Billing status stays owner-bound and read-only when new payment acceptance is paused",()=>{
 const status=read("src/routes/api.vc-billing.status.ts");
 const checkout=read("src/components/charts/veto-charts-billing-checkout.tsx");
 const server=read("src/lib/veto-charts-billing.server.ts");
 assert.match(status,/if\(!chartsServiceReady\(\)\)/);
 assert.doesNotMatch(status,/if\(!chartsBillingEnabled\(\)\)/);
 assert.match(status,/verifyChartsOwner\(request\)/);
 assert.match(status,/chartsOwnerOrder\(owner\.id,ids\[0\]!\)/);
 assert.match(status,/plus\|pro\|research\|helix/);
 assert.match(server,/\.eq\("order_id",orderId\)\.eq\("user_id",userId\)/);
 assert.match(checkout,/orderEnabled&&order\?\.status==="waiting"&&freshInvoice/);
 assert.match(checkout,/if\(force&&\(!finalStates\.has\(order\.status\)\|\|/);
 assert.match(checkout,/order\.status==="finished"&&order\.plan==="HELIX"&&!membershipConfirmed/);
 assert.match(checkout,/api\("\/api\/vc-billing\/reconcile","POST"/);
});
test("New checkout waits for verified owner pending-order recovery",()=>{
 const checkout=read("src/components/charts/veto-charts-billing-checkout.tsx");
 assert.match(checkout,/orderRecovery!=="ready"/);
 assert.match(checkout,/data\.session\?\.access_token/);
 assert.match(checkout,/\/api\/vc-billing\/membership/);
 assert.match(checkout,/body\.ok!==true\|\|body\.ready!==true\|\|!Array\.isArray\(body\.orders\)/);
 assert.match(checkout,/\/api\/vc-billing\/status\?orderId=/);
 assert.match(checkout,/result\.order\.orderId!==candidate\.order_id/);
 assert.match(checkout,/if\(valid\(\)\)setOrderRecovery\("failed"\)/);
 assert.match(checkout,/const valid=\(\)=>active&&ownerGenerationRef\.current===generation/);
 assert.match(checkout,/disabled=\{busy\|\|orderRecovery!=="ready"\|\|!termsAccepted\}/);
 assert.match(checkout,/setRestoreAttempt\(v=>v\+1\)/);
 assert.match(checkout,/\/login\?returnTo=/);
});

test("owner identity switching invalidates stale invoice and membership responses",()=>{
 const checkout=read("src/components/charts/veto-charts-billing-checkout.tsx");
 assert.match(checkout,/activeOwnerRef=useRef/);
 assert.match(checkout,/ownerGenerationRef=useRef\(0\)/);
 assert.match(checkout,/onAuthStateChange/);
 assert.match(checkout,/previous!==undefined&&previous!==nextOwner/);
 assert.match(checkout,/ownerGenerationRef\.current\+\+/);
 assert.match(checkout,/setOrder\(null\)/);
 assert.match(checkout,/setMembershipConfirmed\(false\)/);
 assert.match(checkout,/if\(valid\(\)\)setOrder\(result\.order\)/);
 assert.match(checkout,/if\(generation!==ownerGenerationRef\.current\)return/);
 assert.match(checkout,/generation===ownerGenerationRef\.current&&granted/);
 assert.match(checkout,/confirmedDelivery\(order,verifiedRecoveryOwnerRef\.current/);
 assert.match(checkout,/creatingOrderRef=useRef\(false\)/);
 assert.match(checkout,/parseChartsCheckoutAvailability\(payload\)/);
 assert.match(checkout,/setAvailablePlans\(\[\.\.\.allowed\]\)/);
 assert.match(checkout,/creatingOrderRef\.current\|\|orderRecovery!=="ready"/);
 assert.match(checkout,/finally\{creatingOrderRef\.current=false;setBusy\(false\);\}/);
});

test("owner-only status route validates actual monthly HELIX invoice identifier",()=>{
 const status=read("src/routes/api.vc-billing.status.ts");
 const idPattern=status.match(/!\/(\^vc_[^\n]+\$)\/i\.test\(ids\[0\]\?\?""\)/);
 assert.ok(idPattern,"Status route must enforce an anchored invoice-id pattern");
 const actualPattern=new RegExp(idPattern[1],"i");
 const uuid="11111111-1111-4111-8111-111111111111";
 assert.equal(actualPattern.test("vc_helix_monthly_"+uuid),true);
 assert.equal(actualPattern.test("vc_pro_annual_"+uuid),true);
 for(const invalid of ["vc_unknown_monthly_"+uuid,"vc_helix_weekly_"+uuid,
  "vc_helix_monthly_"+uuid+"?user=another","vc_helix_monthly_no-uuid"]){
  assert.equal(actualPattern.test(invalid),false);
 }
 assert.match(status,/verifyChartsOwner\(request\)/);
 assert.match(status,/chartsOwnerOrder\(owner\.id,ids\[0\]!\)/);
});

test("Old pending invoices remain recoverable beyond the twelve most recent orders",()=>{
 const server=read("src/lib/veto-charts-billing.server.ts");
 const ui=read("src/components/charts/veto-charts-billing-checkout.tsx");
 const start=server.indexOf("export async function chartsAccountSnapshot(userId:string)");
 const stop=server.indexOf("async function getOwnOrder(",start);
 assert.ok(start>=0&&stop>start,"owner snapshot should exist");
 const snapshot=server.slice(start,stop);
 assert.match(snapshot,/const \[membership,orders,notices,payable\]=await Promise\.all\(\[/);
 assert.match(snapshot,/\.limit\(12\)/);
 assert.match(snapshot,/\.select\("order_id"\)\s*\.eq\("user_id",userId\)\.in\("status",pending\.filter\(s=>s!=="created"\)\)/);
 assert.match(snapshot,/\.order\("created_at",\{ascending:false\}\)\.limit\(1\)/);
 assert.match(snapshot,/if\(orders\.error\|\|notices\.error\|\|payable\.error\)/);
 assert.match(snapshot,/pendingPayableOrderId:payable\.data\?\.\[0\]\?\.order_id\?\?null/);
 assert.match(ui,/hasOwnProperty\.call\(body,"pendingPayableOrderId"\)/);
 assert.match(ui,/pendingId!==null&&typeof pendingId!=="string"/);
 assert.match(ui,/typeof pendingId==="string"\?\{order_id:pendingId\}:undefined/);
 assert.doesNotMatch(ui,/body\.orders\.find\(/);
 assert.match(ui,/CHECKOUT_PREPARING:/);
});

test("checkout merchant readiness expires and final orders can be retried safely",()=>{
 const checkout=read("src/components/charts/veto-charts-billing-checkout.tsx");
 const status=read("src/routes/api.vc-billing.status.ts");
 assert.match(checkout,/availabilityEpochRef=useRef\(0\)/);
 assert.match(checkout,/const thisRequest=\+\+availabilityEpochRef\.current/);
 assert.match(checkout,/thisRequest!==availabilityEpochRef\.current/);
 assert.match(checkout,/document\.visibilityState==="hidden"/);
 assert.match(checkout,/setGatewayReady\(false\);setAvailablePlans\(\[\]\)/);
 assert.match(checkout,/window\.setInterval\(\(\)=>\{\s*if\(document\.visibilityState==="visible"\)void refreshAvailability\(\);\s*\},15000\)/);
 assert.match(checkout,/document\.addEventListener\("visibilitychange",onVisibility\)/);
 assert.match(checkout,/window\.addEventListener\("focus",onFocus\)/);
 assert.match(checkout,/window\.removeEventListener\("focus",onFocus\)/);
 assert.match(checkout,/const checkEpoch=\+\+availabilityEpochRef\.current/);
 assert.match(checkout,/checkEpoch!==availabilityEpochRef\.current\)return/);
 assert.match(checkout,/if\(!allowed\.includes\(plan\)\)throw Error\("PAYMENTS_NOT_OPEN"\)/);
 assert.match(checkout,/AbortSignal\.timeout\(8000\)/);
 assert.match(checkout,/AbortSignal\.timeout\(9000\)/);
 assert.match(checkout,/\["failed","expired","refunded"\]\.includes\(order\.status\)/);
 assert.match(checkout,/setOrderRecovery\("checking"\);\s*setRestoreAttempt\(n=>n\+1\);\s*setOrder\(null\)/);
 assert.match(checkout,/disabled=\{busy\|\|orderRecovery!=="ready"\|\|!termsAccepted\}/);
 assert.match(checkout,/orderEnabled&&order\?\.status==="waiting"&&freshInvoice/);
 assert.match(checkout,/Check an existing order/);
 assert.match(checkout,/Retry invoice check/);
 assert.match(checkout,/Checking your earlier invoice even though new checkout is paused/);
 assert.match(status,/chartsOwnerOrder\(owner\.id,ids\[0\]!\)/);
});

test("New payment cannot switch to a different account while merchant preflight waits",()=>{
 const checkout=read("src/components/charts/veto-charts-billing-checkout.tsx");
 assert.match(checkout,/verifiedRecoveryOwnerRef=useRef<string\|null>\(null\)/);
 assert.match(checkout,/const recoveredOwner=data\.session\?\.user\?\.id/);
 assert.match(checkout,/if\(!token\|\|!recoveredOwner\)/);
 assert.match(checkout,/verifiedRecoveryOwnerRef\.current=recoveredOwner/);
 assert.match(checkout,/verifiedRecoveryOwnerRef\.current=null/);
 assert.match(checkout,/verifiedRecoveryOwnerRef\.current!==nextOwner/);
 assert.match(checkout,/const expectedOwner=verifiedRecoveryOwnerRef\.current/);
 assert.match(checkout,/if\(!expectedOwner\|\|/);
 assert.match(checkout,/activeOwnerRef\.current!==undefined&&activeOwnerRef\.current!==expectedOwner/);
 assert.match(checkout,/expectedOwner&&data\.session\.user\.id!==expectedOwner/);
 assert.match(checkout,/api\("\/api\/vc-billing\/checkout","POST",\{plan,cycle,payCurrency:coin,\s*\.\.\.\(terms\?\{policyRevision:acceptedRevision,buyerCountry\}:\{\}\)\},expectedOwner\)/);
 assert.match(checkout,/verifiedRecoveryOwnerRef\.current!==expectedOwner/);
 // A billing POST may contain an approved plan, period and currency,
 // never a browser-asserted identity or price.
 assert.doesNotMatch(checkout,/payCurrency:coin,\s*userId:/);
 assert.match(checkout,/creatingOrderRef\.current=true/);
 assert.match(checkout,/finally\{creatingOrderRef\.current=false;setBusy\(false\);\}/);
});
