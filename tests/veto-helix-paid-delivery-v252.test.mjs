import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolveHelixPaidDelivery} from "../src/domain/veto-helix-paid-delivery.ts";

const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const owner="11111111-1111-4111-8111-111111111111";
const another="22222222-2222-4222-8222-222222222222";
const orderId="vc_helix_monthly_33333333-3333-4333-8333-333333333333";
const now=Date.parse("2026-11-24T12:00:00Z");
const order={
  order_id:orderId,user_id:owner,plan_code:"HELIX",billing_cycle:"monthly",
  price_usd_cents:14900,provider_payment_id:"123456789",status:"finished",
  completed_at:"2026-11-24T11:59:00Z",
  paid_period_from:"2026-11-24T11:59:00Z",
  paid_period_until:"2026-12-24T11:59:00Z",
};
const membership={
 user_id:owner,plan_code:"HELIX",status:"active",
 active_from:"2026-11-24T11:59:00Z",active_until:"2026-12-24T11:59:00Z",
};

test("V252: exact server receipt plus exact active HELIX membership grants entry",()=>{
 assert.deepEqual(resolveHelixPaidDelivery(owner,order,membership,now),{
   paid:true,paidTermActive:true,accessGranted:true,integrityOk:true,
 });
 assert.equal(resolveHelixPaidDelivery(owner,order,{...membership,status:"cancel_at_period_end"},now).accessGranted,true);
 assert.equal(resolveHelixPaidDelivery(owner,order,membership,Date.parse(membership.active_until)).accessGranted,false);
});

test("V252: payment status alone, legacy PRO or another owner can never grant HELIX",()=>{
 assert.equal(resolveHelixPaidDelivery(owner,{...order,status:"waiting"},membership,now).accessGranted,false);
 assert.equal(resolveHelixPaidDelivery(owner,{...order,status:"refunded"},membership,now).accessGranted,false);
 assert.equal(resolveHelixPaidDelivery(owner,order,null,now).accessGranted,false);
 assert.equal(resolveHelixPaidDelivery(owner,order,{...membership,plan_code:"PRO"},now).accessGranted,false);
 assert.equal(resolveHelixPaidDelivery(owner,order,{...membership,status:"revoked"},now).accessGranted,false);
 assert.equal(resolveHelixPaidDelivery(owner,order,{...membership,user_id:another},now).accessGranted,false);
 assert.equal(resolveHelixPaidDelivery(another,order,membership,now).integrityOk,false);
});

test("V252: paid invoice authenticity and recording must be complete",()=>{
 for(const variant of [
  {price_usd_cents:12900},{billing_cycle:"annual"},{plan_code:"PRO"},
  {provider_payment_id:"none"},{completed_at:null},{paid_period_from:null},
  {paid_period_until:null},{paid_period_until:order.paid_period_from},
  {order_id:"vc_helix_monthly_"+another},
  {order_id:"vc_helix_annual_"+orderId.slice("vc_helix_monthly_".length)},
 ])assert.equal(resolveHelixPaidDelivery(owner,{...order,...variant},membership,now).integrityOk,false,JSON.stringify(variant));
});

test("V252: renewal already paid may begin in the future, without denying current access",()=>{
 const prepaid={...order,paid_period_from:"2026-12-24T11:59:00Z",paid_period_until:"2027-01-24T11:59:00Z"};
 assert.deepEqual(resolveHelixPaidDelivery(owner,prepaid,membership,now),{
  paid:true,paidTermActive:true,accessGranted:true,integrityOk:true,
 });
});

test("V252: provider callback checks paid delivery before success; no browser grants",()=>{
 const backend=read("src/lib/veto-charts-billing.server.ts");
 const http=read("src/lib/veto-charts-billing-http.server.ts");
 const route=read("src/routes/api.vc-billing.delivery.ts");
 const ui=read("src/components/charts/veto-charts-billing-checkout.tsx");
 assert.match(backend,/vc_billing_commit_verified_payment/);
 assert.match(backend,/if\(order.plan_code==="HELIX"&&verification.state==="finished"\)/);
 assert.match(backend,/chartsHelixPaidDelivery\(order.user_id,order.order_id\)/);
 assert.match(backend,/HELIX_DELIVERY_UNVERIFIED/);
 assert.match(http,/ACCESS_ACTIVATION_PENDING/);
 assert.match(route,/verifyChartsOwner\(request\)/);
 assert.match(route,/chartsHelixPaidDelivery\(owner.id,orderId\)/);
 assert.match(route,/readChartsInvoiceId\(url.search\)/);
 assert.match(route,/read-only/i);
 assert.match(ui,/api\/vc-billing\/delivery\?orderId=/);
 assert.match(ui,/order\?\.status!=="finished"\|\|membershipConfirmed\)return/);
 assert.doesNotMatch(ui,/membershipConfirmed\|\|requestedOrder\)return/);
 assert.match(ui,/order.status==="finished"&&!paid/);
 assert.match(ui,/Do not pay again/);
 assert.match(ui,/order.plan==="HELIX"\?"\/helix-private":billingCenter/);
 assert.doesNotMatch(ui,/localStorage\.setItem\("helix|grantHelix|activatePaidAccess/);
});
