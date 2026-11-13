import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("V151 review routes include all consumer sections without replacing chart and account",()=>{
  const main=read("review/charts/main.tsx");
  const paths=["/","/veto-charts","/eye-lite","/community","/community/moderation","/academy","/pricing","/billing","/account","/register","/login"];
  for(const path of paths) {
    assert.match(main,new RegExp('path:\\s*"'+path.replaceAll("/","\\/")+'"'),
      "Missing static Charts route "+path);
  }
  assert.match(main,/VetoChartsExperience/);
  assert.match(main,/VetoEyeLitePage/);
  assert.match(main,/VetoChartsCommunity/);
  assert.match(main,/VetoCommunityModeration/);
  assert.match(main,/VetoChartsBillingCheckout/);
  assert.match(main,/VetoChartsMembership/);
  assert.match(main,/veto-charts-obsidian-glass\.css/);
});

test("static route publishing follows the actual route tree",()=>{
  const pack=JSON.parse(read("package.json"));
  const runner=read("scripts/prepare-charts-render-preview.mjs");
  for(const p of ["veto-charts","eye-lite","community","community/moderation","pricing","billing","academy","account","register","login"]) {
    assert.ok(runner.includes('"'+p+'"'),"Static Render route missing "+p);
  }
  assert.ok(pack.scripts["test:charts-v151-integrated"]);
  assert.ok(pack.scripts["test:charts-commerce"]);
  assert.match(pack.scripts["qa:charts-v151-candidate"],/qa:charts-v134-candidate/);
});

test("consumer-only Obsidian stylesheet cannot style institutional Intelligence",()=>{
  const root=read("src/routes/__root.tsx");
  const html=read("review/charts/index.html");
  const css=read("src/components/charts/veto-charts-obsidian-glass.css");
  assert.match(root,/chartsProductSite \? \[\{ rel: "stylesheet", href: vetoChartsObsidianGlassCss \}\] : \[\]/);
  assert.match(root,/data-veto-charts-glass=\{chartsProductSite/);
  assert.match(html,/data-veto-charts-glass="true"/);
  assert.match(css,/html\[data-veto-charts-glass="true"\]/);
});

test("consumer pricing is selected explicitly, institutional pricing remains separate",()=>{
  const route=read("src/routes/pricing.tsx");
  const checkout=read("src/routes/billing.tsx");
  const account=read("src/components/charts/veto-charts-account.tsx");
  assert.match(route,/VITE_VETO_CHARTS_PRODUCT_SITE/);
  assert.match(route,/VetoPricingByProduct/);
  assert.match(route,/VetoChartsMembership/);
  assert.match(checkout,/VetoChartsBillingCheckout/);
  assert.match(account,/VetoChartsBillingDashboard/);
});

test("private billing and Community are present, but not switched on by a static review",()=>{
  const ipn=read("src/routes/api.vc-billing.nowpayments.ipn.ts");
  const db=read("src/lib/veto-charts-billing.server.ts");
  const community=read("src/lib/veto-charts-community-data.ts");
  const sourceFiles=ipn+db;
  assert.match(sourceFiles,/VETO_CHARTS_PAYMENTS_ENABLED|paymentsEnabled|paymentsLive/i);
  assert.match(sourceFiles,/service_role|serviceRole|secret|HMAC|signature/i);
  assert.match(community,/supabase|Supabase/i);
  assert.doesNotMatch(read("review/charts/main.tsx"),/VETO_CHARTS_SUPABASE_SECRET_KEY|VETO_CHARTS_NOWPAYMENTS_API_KEY/);
});

test("Chart to Community preserves real observed evidence or explicitly opens without a capture",()=>{
  const chart=read("src/components/charts/veto-charts-experience.tsx");
  const snapshot=read("src/lib/veto-community-chart-snapshot.ts");
  assert.match(chart,/captureVisibleVetoChart/);
  assert.match(chart,/rememberChartDraft\(draft\)/);
  assert.match(chart,/clearChartDraft\(\)/);
  assert.match(chart,/capture_error=1/);
  assert.match(chart,/result\.status,replay:!!replay/);
  assert.match(snapshot,/args\.status!=="READY"\|\|args\.replay/);
  assert.match(snapshot,/sessionStorage\.setItem/);
  assert.doesNotMatch(chart,/Math\.random\(\).*captureVisibleVetoChart/);
});
