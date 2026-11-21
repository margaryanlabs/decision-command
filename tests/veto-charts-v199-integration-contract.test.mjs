import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const read=(file)=>readFileSync(resolve(root,file),"utf8");

test("V199 preserves V194, V197 and V198 CSS import ordering",()=>{
 const chart=read("src/components/charts/veto-charts-experience.tsx");
 assert.match(chart,/import "\.\/veto-charts-v167-market-overview\.css";\s*import "\.\/veto-charts-v194-mobile-clarity\.css";/);
 assert.match(chart,/import "\.\/veto-charts-v197-overlay-arbitration\.css";/);
 assert.match(chart,/import "\.\/veto-charts-v198-mobile-command-bar\.css";/);
 assert.match(chart,/moreOpen:moreOpen\|\|chartMoreOpen/);
});

test("V199 retains V194 genuine server-paper fields without invented results",()=>{
 const paper=read("src/components/charts/veto-auto-paper-live.tsx");
 const ledger=paper.split("<tbody>{run.fills.map")[1]?.split("</tbody>")[0]??"";
 assert.equal((ledger.match(/data-label=/g)??[]).length,6);
 assert.match(paper,/import "\.\/veto-auto-paper-v194-mobile-ledger\.css";/);
 assert.match(ledger,/\{fmt\(f\.modeled_price\)\}/);
 assert.match(ledger,/\{fmt\(f\.pnl_usd\)\}/);
 assert.match(ledger,/\{f\.reason\}/);
});

test("V199 keeps V195 source-state gating alongside V198 chart commands",()=>{
 const terminal=read("src/components/charts/veto-terminal-v18.tsx");
 const quote=read("src/components/charts/veto-live-mid-quote.tsx");
 assert.match(terminal,/sourceState=\{receipt\.state\}/);
 assert.match(terminal,/v198ChartMoreActions\(researchOnly\)/);
 assert.match(quote,/data-v195-price-kind="closed"/);
 assert.match(quote,/const MAX_MID_AGE_MS = INTERVAL_MS \+ REQUEST_LIMIT_MS/);
 assert.match(quote,/expiry = window\.setTimeout\(\(\) => setQuote\(null\), MAX_MID_AGE_MS\)/);
 assert.match(quote,/const INTERVAL_MS = 8_000/);
});

test("V199 retains V196 risk nonauthorization and V197 conflict suppression",()=>{
 const hud=read("src/components/charts/veto-charts-v137-chart-decision-hud.tsx");
 const domain=read("src/domain/veto-charts-v196-decision-readout.ts");
 const experience=read("src/components/charts/veto-charts-experience.tsx");
 assert.match(hud,/buildV196DecisionReadout/);
 assert.match(domain,/admitsTrade:false/);
 assert.match(hud,/dismissForOtherSurface=false/);
 assert.match(experience,/v197DismissDecisionHud/);
 assert.match(experience,/secondaryOpen=\{chartMoreOpen\}/);
});
