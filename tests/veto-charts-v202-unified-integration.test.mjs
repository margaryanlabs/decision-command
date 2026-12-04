import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=(file)=>readFileSync(new URL(`../${file}`,import.meta.url),"utf8");
test("V202 combines HELIX, Exchange Command and existing Paper",()=>{
 const account=read("src/components/charts/veto-charts-account.tsx");
 assert.match(account,/charts-bots\?engine=helix/);
 assert.match(account,/VetoChartsLiveTradingLab/);
 assert.match(account,/vc-helix-existing-paper/);
 assert.match(account,/onOpenPaper=\{\(\)=>setTab\("bots"\)\}/);
 assert.match(account,/VetoAutoPaperLive/);
 assert.match(account,/member\?<VetoChartsLiveTradingLab/);
});
test("V202 keeps REAL order and HELIX funding release barriers in source",()=>{
 assert.match(read("src/domain/veto-charts-live-policy.ts"),/VETO_CHARTS_LIVE_EXECUTION_CERTIFIED=false/);
 assert.match(read("supabase/functions/veto-helix-paper-worker/index.ts"),/HELIX_FUNDING_LEDGER_VERIFIED=false/);
});
test("V202 build gate covers unified UI/HELIX/Exchange and SSR",()=>{
 const scripts=JSON.parse(read("package.json")).scripts;
 for(const n of ["test:charts-v202-integration","test:charts-ux-staging","test:helix","test:charts-live-spot","qa:charts-v202-unified"]) assert.equal(typeof scripts[n],"string",n);
 for(const n of ["test:charts-ux-staging","test:helix","test:charts-live-spot"]) assert.ok(scripts.prebuild.includes("npm run "+n),n);
 assert.match(scripts["qa:charts-v202-unified"],/npm run build:charts-server-v124/);
});
