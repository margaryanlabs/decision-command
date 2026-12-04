import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=(file)=>readFileSync(new URL("../"+file,import.meta.url),"utf8");
const view=read("src/components/charts/veto-charts-experience.tsx");
const panel=read("src/components/charts/veto-charts-v165-venue-research.tsx");
const css=read("src/components/charts/veto-charts-v164-market-study.css");
const newCss=read("src/components/charts/veto-charts-v165-venue-research.css");

test("bottom Ask, Scenarios, Memory are actionable on Binance/HIP-3",()=>{
 assert.match(view,/\["ask", MessageSquare, "Ask VETO"\]/);
 assert.match(view,/\["scenarios", TrendingUp/);
 assert.match(view,/\["memory", Clock3/);
 assert.doesNotMatch(view,/disabled=\{researchOnlySelected && name !== "chart" && name !== "more"\}/);
 assert.match(view,/researchOnlySelected && \(name === "ask" \|\| name === "scenarios" \|\| name === "memory"\)/);
 assert.match(view,/setResearchDock\(name\)/);
 assert.match(view,/VetoChartsVenueResearch context=\{context\}/);
 assert.match(panel,/data-v164-research-section=\{tab\}/);
});

test("mobile research destination scrolls under the existing fixed nav",()=>{
 assert.match(panel,/scroller\.current\?\.scrollIntoView/);
 assert.match(view,/setResearchDock\(null\);/);
 assert.match(view,/document\.querySelector\("\.v10-chart-column"\)/);
 assert.match(css,/scroll-margin-top:\s*132px/);
 assert.match(css,/margin:14px 12px 108px/);
});

test("conditional research and Ask honor current market context and reject unverified sources",()=>{
 assert.match(panel,/buildChartScenarios\(context\)/);
 assert.match(panel,/askChartEvidence\(text,context,ru\)/);
 assert.match(panel,/capabilities\.technical && result\.status==="READY"/);
 assert.match(view,/chartVenueCapabilities\(/);
 assert.match(view,/marketCapabilities\.conditionalScenarios/);
 assert.match(panel,/s\.evidenceObjectId/);
 assert.match(panel,/o\.source===source/);
 assert.match(panel,/recordedAt:Date\.now\(\)/);
 assert.match(panel,/note:"BROWSER_LOCAL_ONLY"/);
});

test("no invented AI, no institutional back-end and no unreviewed trading on new venues",()=>{
 assert.match(panel,/без внешнего LLM/);
 assert.match(panel,/не серверная Decision Memory/i);
 assert.match(panel,/это не сигнал и не прогноз доходности/);
 assert.match(view,/memberExperienceEnabled && !researchOnlySelected/);
 assert.match(view,/!researchOnlySelected && <VetoChartsContextPanel/);
 assert.doesNotMatch(panel,/from ["\x27]@\/lib\/supabase|\.rpc\(|fetch\("\/api\/charts-memory"/i);
});

test("mobile workspace uses neutral black/white materials and controlled red",()=>{
 assert.match(css,/\.vc164-market-study/);
 assert.match(css,/#0b0b0d/);
 assert.match(newCss,/#f7f7f8/);
 assert.match(css,/#fff/);
 assert.doesNotMatch(newCss,/\b(?:violet|purple|burgundy|wine)\b/i);
});
