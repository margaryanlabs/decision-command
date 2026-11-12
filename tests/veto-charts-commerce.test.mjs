import assert from "node:assert/strict";
import test from "node:test";
import {CHARTS_COMMERCE, CHARTS_PLANS, chartsPriceUsd, canPurchaseChartsPlan, canClaimFoundingCharts}
  from "../src/domain/veto-charts-commerce.ts";
import {CHARTS_LIFECYCLE_POLICY, lifecycleEligible, founderWelcomeEmail}
  from "../src/domain/veto-charts-lifecycle.ts";

test("Charts prices remain separate from VETO Intelligence's $99 tier",()=>{
  assert.equal(CHARTS_COMMERCE.product,"VETO_CHARTS");
  assert.equal(chartsPriceUsd("FREE","monthly"),0);
  assert.equal(chartsPriceUsd("PLUS","monthly"),19);
  assert.equal(chartsPriceUsd("PRO","monthly"),49);
  assert.equal(chartsPriceUsd("PRO","annual"),490);
  assert.equal(CHARTS_PLANS.RESEARCH.available,false);
});
test("preview does not offer chargeable access or fake founding inventory",()=>{
  for (const id of ["FREE","PLUS","PRO","RESEARCH"]) assert.equal(canPurchaseChartsPlan(id),false);
  assert.equal(canClaimFoundingCharts(),false);
  assert.equal(CHARTS_COMMERCE.foundingCapacity,100);
});
const base={
  product:"VETO_CHARTS",emailVerified:true,marketingConsent:false,
  activePaidMembership:false,serverVerifiedForwardClosedTrades:0,inactiveHours:0,nowMs:1_800_000_000_000,
};
test("verified onboarding is available without marketing consent",()=>{
  assert.equal(lifecycleEligible("signup_verified",base),true);
  assert.equal(lifecycleEligible("signup_verified",{...base,product:"VETO_INTELLIGENCE"}),false);
  assert.equal(lifecycleEligible("signup_verified",{...base,emailVerified:false}),false);
});
test("upsell needs opt-in and real forward paper evidence",()=>{
  assert.equal(lifecycleEligible("three_forward_paper_trades",base),false);
  assert.equal(lifecycleEligible("three_forward_paper_trades",{...base,marketingConsent:true,serverVerifiedForwardClosedTrades:2}),false);
  assert.equal(lifecycleEligible("three_forward_paper_trades",{...base,marketingConsent:true,serverVerifiedForwardClosedTrades:3}),true);
});
test("email reactivation respects 72-hour activity and cooldown",()=>{
  const active={...base,marketingConsent:true};
  assert.equal(lifecycleEligible("inactive_72h",{...active,inactiveHours:71}),false);
  assert.equal(lifecycleEligible("inactive_72h",{...active,inactiveHours:72}),true);
  assert.equal(lifecycleEligible("inactive_72h",{...active,inactiveHours:72,lastSentAtMs:base.nowMs-1000}),false);
  assert.equal(CHARTS_LIFECYCLE_POLICY.inactive_72h.channel,"email");
});
test("founder copy exists in both languages and is not a profit claim",()=>{
  for(const locale of ["ru","en"]){
    const msg=founderWelcomeEmail(locale);
    assert.ok(msg.subject.length>10);
    assert.ok(msg.body.includes("Arman")||msg.body.includes("Арман"));
    assert.ok(!/guaranteed profit|гарантированная прибыль/i.test(msg.body));
  }
});
