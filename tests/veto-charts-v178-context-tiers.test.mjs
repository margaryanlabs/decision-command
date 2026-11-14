import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {CHARTS_PLANS,CHARTS_COMMERCE,chartsPriceUsd,canPurchaseChartsPlan}
 from "../src/domain/veto-charts-commerce.ts";
import {
 CHARTS_TRUST_FIELDS_ALWAYS_VISIBLE,CHARTS_CONTEXT_DIMENSIONS,
 CHARTS_CONTEXT_LAUNCH_STATE,chartsContextCopy,
} from "../src/domain/veto-charts-context-tiers.ts";

const read=p=>readFileSync(new URL(p,import.meta.url),"utf8");
const plans=["FREE","PLUS","PRO","RESEARCH"];
test("context tier names match existing Charts billing taxonomy, no new Starter plan",()=>{
 assert.deepEqual(Object.keys(CHARTS_PLANS),plans);
 assert.deepEqual(Object.keys(CHARTS_CONTEXT_LAUNCH_STATE),plans);
 assert.equal(CHARTS_COMMERCE.product,"VETO_CHARTS");
 assert.equal(chartsPriceUsd("PLUS","monthly"),19);
 assert.equal(chartsPriceUsd("PRO","monthly"),49);
 assert.equal(canPurchaseChartsPlan("PRO"),false);
 assert.equal(CHARTS_PLANS.RESEARCH.available,false);
});
test("all plans have nine specific bilingual context dimensions without holes",()=>{
 assert.equal(CHARTS_CONTEXT_DIMENSIONS.length,9);
 assert.equal(new Set(CHARTS_CONTEXT_DIMENSIONS.map(r=>r.id)).size,9);
 for(const p of plans)for(const locale of ["ru","en"]){
  const rows=chartsContextCopy(p,locale);
  assert.equal(rows.length,9);
  for(const row of rows){
   assert.ok(row.label.length>5,"label "+row.id);
   assert.ok(row.description.length>24,"description "+p+"/"+row.id);
  }
 }
});
test("source provenance, stale-state, risk and WAIT reasons are not a paid privilege",()=>{
 const safe=new Set(CHARTS_TRUST_FIELDS_ALWAYS_VISIBLE);
 for(const required of ["source_venue_and_market_type","last_observed_utc_and_freshness",
  "quality_missing_or_stale_state","no_trade_and_wait_reasons",
  "risk_warnings_and_assumption_limits","virtual_vs_real_trade_disclosure"])
  assert.ok(safe.has(required),required);
 const basic=chartsContextCopy("FREE","en");
 for(const id of ["source","decision","risk","proof"]){
  const row=basic.find(r=>r.id===id);
  assert.ok(row?.description,"missing Free safe context "+id);
 }
 assert.match(basic.find(r=>r.id==="source").description,/venue|freshness/i);
 assert.match(basic.find(r=>r.id==="decision").description,/WAIT|invalidat/i);
 assert.match(basic.find(r=>r.id==="risk").description,/fees|stop|risk/i);
});
test("PRO/Research descriptions never fabricate trading returns or live permissions",()=>{
 const corpus=JSON.stringify(CHARTS_CONTEXT_DIMENSIONS);
 assert.doesNotMatch(corpus,/guaranteed profit|guaranteed return|100% win|гарантированная прибыль/i);
 assert.match(corpus,/where server linkage is verified/);
 assert.match(corpus,/when data rights permit/);
 assert.match(corpus,/API only after a separate release/);
 assert.equal(CHARTS_CONTEXT_LAUNCH_STATE.RESEARCH,"FUTURE_NOT_AVAILABLE");
 assert.equal(CHARTS_CONTEXT_LAUNCH_STATE.PRO,"PROPOSED_NOT_ENTITLED");
});
test("membership UI selects an actual plan and does not grant entitlements",()=>{
 const ui=read("../src/components/charts/veto-charts-membership.tsx");
 assert.match(ui,/useState<ChartsPlanId>\("FREE"\)/);
 assert.match(ui,/chartsContextCopy\(contextPlan,locale\)/);
 assert.match(ui,/data-v178-context-packaging="proposal"/);
 assert.match(ui,/aria-pressed=\{contextPlan===plan.id\}/);
 assert.match(ui,/setContextPlan\(plan.id\)/);
 assert.match(ui,/Research is not for sale/);
 assert.match(ui,/no subscription privileges or activated features/);
 assert.match(ui,/Basic risk \/ stop \/ invalidation/);
 assert.doesNotMatch(ui,/grantChartsMembership|setMembershipActive|createPaymentForContext/);
});
test("context section is responsive, scoped and does not repaint Charts terminal",()=>{
 const css=read("../src/components/charts/veto-charts-v178-context-depth.css");
 assert.match(css,/\.vc-money \.vc-money-context-depth/);
 assert.match(css,/min-height:44px/);
 assert.match(css,/max-width:620px/);
 assert.match(css,/prefers-reduced-motion:reduce/);
 assert.doesNotMatch(css,/\bbody\s*\{/);
 assert.doesNotMatch(css,/\.v74-at-overlay/);
});
test("release QA executes pricing context tests alongside source and Paper safety",()=>{
 const pkg=JSON.parse(read("../package.json"));
 assert.match(pkg.scripts["qa:charts-v177-integrated"],/test:charts-v178-context/);
 assert.match(pkg.scripts["test:charts-v178-context"],/tests\/veto-charts-v178-context-tiers.test.mjs/);
 const wf=read("../.github/workflows/veto-charts-release-qa.yml");
 assert.match(wf,/npm run test:charts-v178-context/);
});
