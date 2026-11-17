import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {composeChartsFounderWelcome} from "../src/domain/veto-charts-founder-email.ts";
import {verifiedChartsForwardClosedTrades} from "../src/domain/veto-charts-paper-milestone.ts";
const owner="11111111-1111-4111-8111-111111111111";
const run="22222222-2222-4222-8222-222222222222";
const fill=(id,action,observed_at="2026-11-12T12:00:00.000Z")=>({id,action,observed_at});
const sample={
  id:run,public_observer:false,
  fills:[
   fill("33333333-3333-4333-8333-333333333333","BUY"),
   fill("44444444-4444-4444-8444-444444444444","CLOSE"),
   fill("55555555-5555-4555-8555-555555555555","CLOSE"),
   fill("66666666-6666-4666-8666-666666666666","CLOSE"),
  ]
};
test("owner milestone counts distinct closed server fills only",()=>{
 assert.equal(verifiedChartsForwardClosedTrades(owner,[sample]),3);
 assert.equal(verifiedChartsForwardClosedTrades(owner,[sample,{...sample,public_observer:true}]),3);
 assert.equal(verifiedChartsForwardClosedTrades(owner,[{...sample,fills:[sample.fills[1],sample.fills[1]]}]),1);
 assert.equal(verifiedChartsForwardClosedTrades(null,[sample]),0);
 assert.equal(verifiedChartsForwardClosedTrades("not-owner",[sample]),0);
});
test("malformed and public data cannot invent paid conversion events",()=>{
 assert.equal(verifiedChartsForwardClosedTrades(owner,[null,{...sample,id:"garbage"},{
  ...sample,public_observer:true
 },{...sample,fills:[null,{action:"CLOSE",id:"missing-date"},fill("cccccccc-cccc-4ccc-8ccc-cccccccccccc","CLOSE","invalid")]}]),0);
 assert.equal(verifiedChartsForwardClosedTrades(owner,{runs:[sample]}),0);
});
test("founder email is bilingual, branded, and contains no checkout or promises",()=>{
 for(const locale of ["ru","en"]){
  const message=composeChartsFounderWelcome({locale,displayName:"Tester"});
  assert.ok(message.subject.toLowerCase().includes("veto"));
  assert.match(message.html,/VETO/);
  assert.match(message.html,/https:\/\/vetointelligence\.com\/veto-charts/);
  assert.ok(message.text.includes("Tester"));
  assert.ok(!/guaranteed profits|гарантированная прибыль/i.test(message.text));
  assert.ok(!/payment|checkout|subscribe/i.test(message.html));
 }
});
test("mail template escapes user-supplied markup",()=>{
 const result=composeChartsFounderWelcome({locale:"en",displayName:'<script>"Hello" & bye</script>'});
 assert.doesNotMatch(result.html,/<script>/i);
 assert.match(result.html,/&lt;script&gt;/);
 assert.match(result.html,/&quot;Hello&quot;/);
 assert.match(result.html,/&amp; bye/);
});
test("premium UX is an honest Charts-only storefront with no payment invocation",()=>{
 const root=new URL("../src/components/charts/veto-charts-membership.tsx",import.meta.url);
 const source=readFileSync(root,"utf8");
 assert.match(source,/data-charts-commerce=\{chartsCheckoutReady\?/);
 assert.match(source,/availableChartsStorefrontPlans\(availablePlans\)/);
 assert.match(source,/api\/vc-billing\/availability/);
 assert.match(source,/FOUNDING CIRCLE/);
 assert.match(source,/DECISION WORKFLOW/);
 assert.doesNotMatch(source,/\/api\/payments\/now\/create|VETO_PAYMENTS_ENABLED|createNowPayment/);
 assert.match(source,/aria-pressed=\{cycle==="annual"\}/);
 const member=readFileSync(new URL("../src/components/charts/veto-charts-founder-welcome.tsx",import.meta.url),"utf8");
 assert.match(member,/localKey\(userId,"goal"\)/);
 assert.match(member,/role="group"/);
});

test("standalone Render charts router exposes membership and static pricing fallback",()=>{
 const router=readFileSync(new URL("../review/charts/main.tsx",import.meta.url),"utf8");
 const prep=readFileSync(new URL("../scripts/prepare-charts-render-preview.mjs",import.meta.url),"utf8");
 assert.match(router,/const VetoChartsMembership = lazy/);
 assert.match(router,/path:"\/pricing",component:VetoChartsMembership/);
 assert.match(router,/root\.addChildren\(\[index, charts,/);
 assert.match(router,/path:"\/pricing",component:VetoChartsMembership/);
 assert.match(router,/path:"\/billing",component:VetoChartsBillingCheckout/);
 assert.match(router,/path:"\/community"/);
 assert.match(router,/path:"\/eye-lite"/);
 for(const route of ["veto-charts","pricing","billing","register","community","eye-lite"]){
  assert.ok(prep.includes('"'+route+'"'),"Missing consumer preview route: "+route);
 }
});

test("HELIX remains independent and intentionally gated in pricing",()=>{
 const member=readFileSync(new URL("../src/components/charts/veto-charts-membership.tsx",import.meta.url),"utf8");
 const brand=readFileSync(new URL("../src/components/charts/veto-charts-membership-brand.css",import.meta.url),"utf8");
 assert.match(member,/data-helix-storefront="independent-research-preview"/);
 assert.match(member,/aria-labelledby="vc-money-helix-title"/);
 assert.match(member,/availablePlans\.includes\("HELIX"\)/);
 assert.match(member,/CHARTS_PLANS\.HELIX\.monthlyUsd/);
 assert.match(member,/encodeURIComponent\("\/account\?view=bots"\)/);
 assert.match(member,/HELIX does not execute live trades/);
 assert.match(member,/Отдельная премиальная исследовательская программа/);
 assert.doesNotMatch(member,/["']\/billing\?plan=HELIX/);
 assert.match(brand,/\.vc-money \.vc-money-helix-link\{[\s\S]*?min-height:48px/);
 assert.match(brand,/@media\(max-width:700px\)\{[\s\S]*?\.vc-money \.vc-money-helix-separate\{[\s\S]*?grid-template-columns:minmax\(0,1fr\)/);
 assert.doesNotMatch(brand,/\.vc-money \.vc-money-helix-separate\{[^}]*overflow-x:hidden/);
});

test("checkout keeps light labels legible on Burgundy instead of legacy salmon",()=>{
 const css=readFileSync(new URL("../src/components/charts/veto-charts-billing-glass.css",import.meta.url),"utf8");
 assert.match(css,/--vcb-canvas:#0A0A0C/);
 assert.match(css,/--vcb-red:#681A2B/);
 assert.match(css,/--vcb-red-soft:#D7A9B7/);
 assert.match(css,/\.vc-billing-primary\s*\{[\s\S]*?color:#F5F5F6/);
 assert.match(css,/\.vc-billing-intro h1 span\s*\{[^}]*color:var\(--vcb-red-soft\)/);
 assert.doesNotMatch(css,/#(?:b34a45|bd5651|923a37|ff806d|ff8b77|ff8976)/i);
});
