import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import "./veto-forward-paper-live.test.mjs";
import "./veto-paper-engine.test.mjs";
const paper=readFileSync(new URL("../src/components/charts/veto-auto-paper-live.tsx",import.meta.url),"utf8");
const chart=readFileSync(new URL("../src/components/charts/veto-charts-experience.tsx",import.meta.url),"utf8");
const worker=readFileSync(new URL("../supabase/functions/veto-chart-paper-worker/index.ts",import.meta.url),"utf8");
const css=readFileSync(new URL("../src/components/charts/veto-auto-paper-live.css",import.meta.url),"utf8");

test("Auto Trade launches native VETO Paper Bot without any retrospective mode",()=>{
 assert.match(chart,/designActive&&<details className="vcd-paper-workspace"/);
 assert.match(chart,/\{memberExperienceEnabled&&<button type="button" className="vcd-section-action" onClick=\{\(\)=>\{setPaperReview\(null\);setFocusedPaperRunId\(null\);setAutoTradeOpen\(true\);\}\}>Paper Bot/);
 assert.match(chart,/\{memberExperienceEnabled && autoTradeOpen && !researchOnlySelected && <div id="v74-auto-trade-native" data-v74-native-host>/);
 assert.match(chart,/VetoPrivateAutoTrade ru=\{ru\}/);
 assert.match(chart,/import\("\.\/veto-auto-paper-live"\)/);
 assert.match(paper,/export function VetoAutoPaperLive/);
 assert.doesNotMatch(paper,/HindsightResearch|EX-POST|Best Case|best_case|veto-autotrade-experience/);
 assert.match(paper,/veto_chart_paper_control/);
 assert.match(paper,/veto_chart_paper_observer/);
 assert.match(paper,/veto_chart_paper_dashboard/);
});
test("Professional Paper Bot supports real owner controls, risks, ledger and hypotheses",()=>{
 for (const token of ["VETO_GUARDED","MOMENTUM","MEAN_REVERSION","BREAKOUT","conservative","balanced","aggressive"]){
   assert.ok(paper.includes(token),token);
 }
 for (const token of ["SERVER HEARTBEAT","PAPER TRADE LEDGER","DECISION EXPLAIN","EquityPlot","MarketPlot","v75-log"]){
   assert.ok(paper.includes(token),token);
 }
 assert.match(paper,/auth\.getUser\(\)/);
 assert.match(paper,/signInWithOtp/);
 assert.match(paper,/control\("START"\)/);
 assert.match(paper,/const action=run\.status==="RUNNING"\?"PAUSE":run\.status==="PAUSED"\?"RESUME":null/);
 assert.match(paper,/if\(action\)void control\(action,run\.id\)/);
 assert.doesNotMatch(paper,/sendTransaction|placeOrder|executeRealTrade/);
});
test("Responsive styling retains authentic VETO design tokens and mobile chart",()=>{
 assert.match(css,/var\(--v19-panel\)/);
 assert.match(css,/var\(--v19-accent\)/);
 assert.match(css,/@media\(max-width:660px\)/);
 assert.match(css,/\.v75-market-svg/);
 assert.match(worker,/veto_chart_paper_worker_record/);
});

test("VETO Paper exposes authentic research, never invented confidence or client build identity",()=>{
 assert.match(paper,/<h1 id="v75-title">PAPER BOT <small>\{ru\?" · без реальных ордеров":" · no live orders"\}<\/small>/);
 assert.match(paper,/data-paper-diagnostics="optional"/);
 assert.match(paper,/ВИРТУАЛЬНО · PAPER ONLY/);
 assert.match(paper,/VETO \/ PAPER ENGINE/);
 assert.doesNotMatch(paper,/VETO \/ PAPER ENGINE 01/);
 assert.match(paper,/VP-01/); // Internal hypothesis identity is retained for ledger/research.
 assert.match(paper,/HYPOTHESIS|Hypothesis/);
 assert.match(paper,/Confidence · research/);
 assert.match(paper,/Evidence quality/);
 assert.match(paper,/No verified scoring method/);
 assert.match(paper,/VETO_PAPER_ADAPTER_V1|Paper-admission adapter|PAPER ENGINE/);
 assert.match(css,/\.v75-engine-panel/);
 assert.match(css,/\.v75-drawer \.v75-choice\.list/);
 assert.doesNotMatch(paper,/buildBestCaseRetrospectiveTrades|HindsightResearch|EX-POST/);
});

test("VETO arena presents truly separate public VP-01 and baseline forward ledgers",()=>{
 assert.match(paper,/rpc\("veto_chart_paper_public_runs"\)/);
 assert.match(paper,/publicRuns\.filter\(r=>r\.id!==observer\?\.id\)/);
 assert.match(paper,/selected\.startsWith\("public:"\)/);
 assert.match(paper,/v75-public-arena-agent/);
 assert.match(paper,/VETO Fusion · исследование/);
 assert.match(paper,/VETO Fusion · research/);
 assert.doesNotMatch(paper,/VETO Fusion · VP-01/);
 assert.doesNotMatch(paper,/HindsightResearch|buildBestCaseRetrospectiveTrades|EX-POST/);
});
