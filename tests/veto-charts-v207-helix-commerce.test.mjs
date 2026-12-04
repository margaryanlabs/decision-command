import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {CHARTS_PLANS,chartsPriceUsd,canPurchaseChartsPlan} from "../src/domain/veto-charts-commerce.ts";
import {chartsFixedPriceCents,verifyChartsProviderReceipt,maySettleChartsPayment}
 from "../src/domain/veto-charts-payment-protocol.ts";
import {resolveChartsOwnerTier} from "../src/domain/veto-charts-tier-access.ts";
import {resolveHelixPrivateAccess,exactOwnerHelixPilotAccess} from "../src/domain/veto-helix-paid-access.ts";
import {HELIX_MEMBERSHIP_PROPOSAL} from "../src/domain/veto-helix-catalog.ts";
const source=p=>readFileSync(new URL(p,import.meta.url),"utf8");
const id="11111111-1111-4111-8111-111111111111";
const other="22222222-2222-4222-8222-222222222222";
const now=Date.parse("2026-11-16T12:00:00Z");
const current={user_id:id,plan_code:"HELIX",status:"active",
 active_from:"2026-11-15T00:00:00Z",active_until:"2026-12-15T00:00:00Z"};

test("HELIX $149 is exactly a monthly SKU, not live for purchase",()=>{
 assert.equal(HELIX_MEMBERSHIP_PROPOSAL.monthlyUsd,149);
 assert.equal(CHARTS_PLANS.HELIX.monthlyUsd,149);
 assert.equal(chartsPriceUsd("HELIX","monthly"),149);
 assert.equal(chartsPriceUsd("HELIX","annual"),null);
 assert.equal(chartsFixedPriceCents("HELIX","monthly"),14900);
 assert.equal(chartsFixedPriceCents("HELIX","annual"),null);
 assert.equal(CHARTS_PLANS.HELIX.available,false);
 assert.equal(canPurchaseChartsPlan("HELIX",true),false);
 assert.equal(HELIX_MEMBERSHIP_PROPOSAL.checkoutEnabled,false);
});
test("merchant receipt is bound to $149, exact order, payment and currency",()=>{
 const saved={orderId:"vc_helix_monthly_"+id,providerPaymentId:"123456789",
  plan:"HELIX",cycle:"monthly",priceUsdCents:14900,
  priceCurrency:"usd",payCurrency:"usdttrc20",payAmount:"149.2",state:"waiting"};
 const receipt={order_id:saved.orderId,payment_id:123456789,
  price_currency:"usd",price_amount:149,pay_currency:"usdttrc20",pay_amount:149.2,actually_paid:149.2,payment_status:"finished"};
 const ok=verifyChartsProviderReceipt(saved,receipt);
 assert.deepEqual(ok,{ok:true,state:"finished"});
 assert.equal(maySettleChartsPayment(ok,{ipnSignatureVerified:true,receiptFetchedServerSide:true}),true);
 assert.equal(maySettleChartsPayment(ok,{ipnSignatureVerified:false,receiptFetchedServerSide:true}),false);
 for(const altered of [{price_amount:129},{price_amount:49},{order_id:"vc_helix_monthly_"+other},
  {payment_id:123456788},{payment_status:"partially_paid"}]){
  const checked=verifyChartsProviderReceipt(saved,{...receipt,...altered});
  assert.equal(maySettleChartsPayment(checked,{ipnSignatureVerified:true,receiptFetchedServerSide:true}),false);
 }
});
test("HELIX paid owner access never accepts legacy PRO, other owner, or expiry",()=>{
 assert.equal(resolveHelixPrivateAccess(id,current,now),"GRANTED");
 assert.equal(resolveHelixPrivateAccess(id,{...current,status:"cancel_at_period_end"},now),"GRANTED");
 assert.equal(resolveHelixPrivateAccess(other,current,now),"MEMBERSHIP_REQUIRED");
 assert.equal(resolveHelixPrivateAccess(id,{...current,plan_code:"PRO"},now),"MEMBERSHIP_REQUIRED");
 assert.equal(resolveHelixPrivateAccess(id,{...current,status:"revoked"},now),"MEMBERSHIP_REQUIRED");
 assert.equal(resolveHelixPrivateAccess(id,{...current,active_from:"2026-12-01T00:00:00Z"},now),"MEMBERSHIP_REQUIRED");
 assert.equal(resolveHelixPrivateAccess(id,current,Date.parse(current.active_until)),"MEMBERSHIP_REQUIRED");
 assert.equal(resolveHelixPrivateAccess(id,null,now),"MEMBERSHIP_REQUIRED");
 assert.equal(resolveChartsOwnerTier(id,current,null,now),"PRO");
 assert.equal(resolveChartsOwnerTier(id,{...current,status:"revoked"},null,now),"FREE");
});
test("server-only HELIX gate filters exact owner and errors fail closed",()=>{
 const server=source("../src/lib/veto-helix-paid-access.server.ts");
 assert.match(server,/@tanstack\/react-start\/server-only/);
 assert.match(server,/\.eq\("user_id",ownerId\)/);
 assert.match(server,/if\(error\)return "UNAVAILABLE"/);
 assert.doesNotMatch(server,/localStorage|customClaims|raw_user_meta_data/);
});
test("owner-only HELIX pilot requires exact authenticated owner and two server flags",()=>{
 const env={
  VETO_CHARTS_HELIX_OWNER_PILOT_APPROVED:"true",
  VETO_CHARTS_HELIX_OWNER_PILOT_OWNER_ID:id,
 };
 assert.equal(exactOwnerHelixPilotAccess(id,env),true);
 assert.equal(exactOwnerHelixPilotAccess(other,env),false);
 assert.equal(exactOwnerHelixPilotAccess("not-an-owner",env),false);
 assert.equal(exactOwnerHelixPilotAccess(id,{...env,VETO_CHARTS_HELIX_OWNER_PILOT_APPROVED:"false"}),false);
 assert.equal(exactOwnerHelixPilotAccess(id,{...env,VETO_CHARTS_HELIX_OWNER_PILOT_APPROVED:undefined}),false);
 assert.equal(exactOwnerHelixPilotAccess(id,{...env,VETO_CHARTS_HELIX_OWNER_PILOT_OWNER_ID:undefined}),false);
 // Founder pilot is NOT a paid billing entitlement, merchant receipt, or live order authorization.
 assert.equal(resolveHelixPrivateAccess(id,null,now),"MEMBERSHIP_REQUIRED");
 const server=source("../src/lib/veto-helix-paid-access.server.ts");
 assert.match(server,/exactOwnerHelixPilotAccess\(ownerId,process\.env\)/);
 assert.match(server,/if\(!UUID\.test\(ownerId\)\|\|!chartsServiceReady\(\)\)return "UNAVAILABLE"/);
});

test("HELIX cannot be charged from general Charts merchant alone",()=>{
 const bill=source("../src/lib/veto-charts-billing.server.ts");
 const route=source("../src/routes/api.vc-billing.checkout.ts");
 const availability=source("../src/routes/api.vc-billing.availability.ts");
 assert.match(bill,/chartsHelixCheckoutEnabled\(\)/);
 assert.doesNotMatch(bill,/HELIX_MEMBERSHIP_PROPOSAL\.(checkoutEnabled|paymentProviderIntegrated)/);
 assert.match(bill,/VETO_CHARTS_HELIX_PAYMENT_RELEASE_APPROVED/);
 assert.match(bill,/VETO_CHARTS_HELIX_DELIVERY_CERTIFIED/);
 assert.match(bill,/HELIX_NOT_LAUNCHED/);
 assert.match(route,/plan!=="HELIX"/);
 assert.match(bill,/client\.rpc\("vc_billing_helix_checkout_ready"\)/);
 assert.match(bill,/await chartsHelixCheckoutEnabled\(\)/);
 assert.match(availability,/await chartsPublicCheckoutPlans\(\)/);
});
test("review-only SQL constrains HELIX to $149 monthly, preserves RLS and Pro mirror",()=>{
 const sql=source("../docs/sql/V207_HELIX_149_BILLING_REVIEW.sql");
 assert.match(sql,/price_usd_cents\s*=\s*14900/);
 assert.match(sql,/plan_code\s*=\s*'HELIX'/);
 assert.match(sql,/\('PRO','RESEARCH','HELIX'\)/);
 assert.match(sql,/review-only/i);
 assert.match(sql,/vc_billing_orders_plan_code_check/);
});

test("HELIX checkout preview cannot bypass server plan availability or annual lock",()=>{
 const ui=source("../src/components/charts/veto-charts-billing-checkout.tsx");
 assert.match(ui,/type Plan="PLUS"\|"PRO"\|"HELIX"/);
 assert.match(ui,/availablePlans\.includes\(plan\)/);
 assert.match(ui,/gatewayReady&&availablePlans\.includes\(plan\)/);
 assert.match(ui,/\["PLUS","PRO","HELIX"\] as const/);
 assert.match(ui,/disabled=\{plan==="HELIX"\|\|controlCycle==="monthly"\}/);
 assert.match(ui,/plan==="HELIX"&&cycle!=="monthly"/);
 assert.match(ui,/confirmedDelivery\(order/);
 assert.match(ui,/api\/vc-billing\/delivery\?orderId=/);
 assert.match(ui,/HELIX_NOT_LAUNCHED/);
});
