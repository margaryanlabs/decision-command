import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(path,"utf8");
const shell=read("src/components/charts/veto-charts-experience.tsx");
const desk=read("src/components/charts/veto-charts-v169-research-desk.tsx");
const strategy=read("src/components/charts/veto-charts-v168-strategy-research.tsx");
const strategyCss=read("src/components/charts/veto-charts-v168-strategy-research.css");
const deskCss=read("src/components/charts/veto-charts-v169-research-desk.css");
const paper=read("src/components/charts/veto-charts-v129-paper-dock.tsx");
const paperCss=read("src/components/charts/veto-charts-v129-paper-dock.css");

test("V191 analysis is visually first after the chart, Paper Bot follows it",()=>{
 const marker=shell.indexOf("V191: primary chart intelligence before the optional private Paper dock");
 const strategies=shell.indexOf("<VetoV169ResearchDesk key={symbol}",marker);
 const paperDock=shell.indexOf("<VetoChartsV129PaperDock symbol={symbol}",marker);
 const secondary=shell.indexOf('className="v137-secondary-research"',marker);
 assert.ok(marker>0 && marker<strategies && strategies<paperDock && paperDock<secondary);
 assert.equal((shell.match(/<VetoV169ResearchDesk key=\{symbol\}/g)||[]).length,2);
});
test("V191 removes stacked headings and repeats, keeps actual strategy switching",()=>{
 assert.match(desk,/Стратегии VETO/);
 assert.match(desk,/1D \/ 4H/);
 assert.doesNotMatch(strategy,/v190-strategy-heading|Анализ стратегий/);
 assert.doesNotMatch(strategy,/v190-tab-copy"><strong>\{title\(result\)\}<\/strong>\s*<small>/);
 assert.match(strategy,/role="tablist"/);
 assert.match(strategy,/onClick=\{\(\)=>setSelected\(result\.protocol\)\}/);
 assert.match(strategy,/statusLabel\(active,ru\)/);
 assert.match(strategy,/nextReview\(active,ru\)/);
 assert.match(strategy,/active\.fourHourAtr14\/active\.observationClose\*100/);
 const body=desk.indexOf("<VetoChartsV168StrategyResearch");
 const toolbar=desk.indexOf('className="v169-actions"');
 assert.ok(toolbar>body && body>0,"Refresh/source is below results");
});
test("V191 Paper is customer-facing and inherits the canonical brand surface",()=>{
 assert.doesNotMatch(paper,/VETO \/ PAPER DOCK|PAPER · NO REAL ORDERS/);
 assert.match(paper,/Paper Bot/);
 assert.match(paper,/Виртуальная торговля/);
 assert.match(paper,/Запустите стратегию в Paper Bot/);
 assert.match(paper,/veto_chart_paper_dashboard/);
 assert.match(paper,/getUser\(\)/);
 assert.match(paperCss,/--v191-brand:var\(--veto-red,#ff553d\)/);
 assert.match(paperCss,/background:#000/);
 assert.match(strategyCss,/--v190-red:var\(--veto-red,#ff553d\)/);
 assert.match(deskCss,/\.v169-research-desk\.v190-integrated-research/);
});
test("V191 does not elevate trading permissions or hide source checks",()=>{
 assert.match(desk,/state\.receipt\?\.status==="READY"&&!stale/);
 assert.match(desk,/<VetoV172ServerCrosscheck key=\{symbol\}/);
 assert.match(desk,/<VetoV174OutcomeDesk key=\{symbol\}/);
 assert.match(strategy,/data-v170-local-proof/);
 assert.match(strategy,/receipt\.decisionId/);
 assert.match(strategy,/href="\/account\?view=quant"/);
 assert.doesNotMatch(strategy,/\b(?:placeOrder|sendOrder|startPaperRun|createPayment)\b/);
 assert.match(strategyCss,/:focus-visible/);
 assert.match(paperCss,/:focus-visible/);
});
