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
test("Production look and HELIX server modules are not replaced by this QA repair",()=>{
 const landing=read("src/components/charts/veto-charts-v86-landing.tsx");
 assert.match(landing,/Link to="\/eye-lite" className="vc86-eye-lite-link"/);
 const account=read("src/components/charts/veto-charts-account.tsx");
 assert.match(account,/VetoHelixCollection/);
 const payment=read("src/lib/veto-charts-billing.server.ts");
 assert.match(payment,/chartsHelixCheckoutEnabled/);
});
