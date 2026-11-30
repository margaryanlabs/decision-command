import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");

test("V207 mobile chart menu is dismissible despite captured chart pointer events",()=>{
 const x=read("src/components/charts/veto-terminal-v18.tsx");
 const css=read("src/components/charts/veto-charts-v60-display.css");
 assert.match(x,/document\.addEventListener\("pointerdown",outside,true\)/);
 assert.match(x,/document\.removeEventListener\("pointerdown",outside,true\)/);
 assert.match(x,/aria-label=\{ru\?"Закрыть меню графика"/);
 assert.match(x,/onClick=\{\(\)=>\{setMenuOpen\(false\);modeTriggerRef\.current\?\.focus/);
 assert.match(css,/\.v60-mode-close/);
 assert.match(css,/min-height:44px/);
 assert.match(x,/hidden=\{!menuOpen\}/);
});
test("V207 broken static Eye Lite routes to actual SSR QA only, never prod",()=>{
 const entry=read("review/charts/main.tsx");
 assert.match(entry,/window\.location\.hostname==="veto-charts-v207-helix-commercial-qa\.onrender\.com"/);
 assert.match(entry,/window\.location\.replace\(/);
 assert.match(entry,/veto-charts-v207-ssr-release-qa\.onrender\.com\/eye-lite/);
 assert.match(entry,/return <EyeLiteReviewSource\/>/);
 assert.match(entry,/path:"\/eye-lite",component:VetoEyeLitePage/);
 assert.doesNotMatch(entry,/veto-charts-live\.onrender\.com/);
});
test("Landing links to the real Eye Lite feature and HELIX keeps its server boundaries",()=>{
 const landing=read("src/components/charts/veto-charts-v86-landing.tsx");
 assert.match(landing,/href=\{local\("\/eye-lite"\)\}/);
 const scenes=read("src/components/charts/veto-landing-product-scenes.tsx");
 assert.match(scenes,/<TextLink ru=\{ru\} href="\/eye-lite"/);
 const account=read("src/components/charts/veto-charts-account.tsx");
 assert.match(account,/charts-bots\?engine=helix/);
 assert.match(account,/<VetoAutoPaperLive/);
 const payment=read("src/lib/veto-charts-billing.server.ts");
 assert.match(payment,/chartsHelixCheckoutEnabled/);
});


test("Render review bootstrap defers Community JavaScript while keeping route CSS available",()=>{
 const entry=read("review/charts/main.tsx");
 assert.match(entry,/const VetoChartsCommunity = lazy\(\(\) =>/);
 assert.match(entry,/import\("@\/components\/charts\/veto-charts-community"\)/);
 assert.match(entry,/const VetoCommunityModeration = lazy\(\(\) =>/);
 assert.match(entry,/import\("@\/components\/charts\/veto-community-moderation"\)/);
 assert.match(entry,/import "@\/components\/charts\/veto-charts-community\.css"/);
 assert.match(entry,/import "@\/components\/charts\/veto-community-moderation\.css"/);
 assert.match(entry,/path:"\/community",component:VetoChartsCommunity/);
 assert.match(entry,/path:"\/community\/moderation",component:VetoCommunityModeration/);
 assert.doesNotMatch(entry,/^import \{VetoChartsCommunity\}/m);
 assert.doesNotMatch(entry,/^import \{VetoCommunityModeration\}/m);
});


test("Render Charts review opens the real Risk Check CTA rather than an absent route",()=>{
 const entry=read("review/charts/main.tsx");
 const source=read("src/routes/risk-check.tsx");
 const scenes=read("src/components/charts/veto-landing-product-scenes.tsx");
 assert.match(scenes,/<TextLink ru=\{ru\} href="\/risk-check"/);
 assert.match(source,/export function RiskCheck\(\)/);
 assert.match(entry,/const RiskCheckPage = lazy\(\(\) => import\("@\/routes\/risk-check"\)/);
 assert.match(entry,/path:"\/risk-check",component:RiskCheckPage/);
 assert.match(entry,/const engineComparison = createRoute\(\{getParentRoute:\(\)=>root,path:"\/veto-chart-engine-comparison",component:EngineComparison\}\)/);
 assert.match(entry,/routeTree: root\.addChildren\(\[index, charts, engineComparison, eye, community, moderation, pricing, billing, riskCheck,/);
});
