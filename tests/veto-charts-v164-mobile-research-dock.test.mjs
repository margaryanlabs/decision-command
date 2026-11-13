import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=(file)=>readFileSync(new URL("../"+file,import.meta.url),"utf8");
const view=read("src/components/charts/veto-charts-experience.tsx");
const css=read("src/components/charts/veto-charts-v164-market-study.css");

test("mobile navigation must not silently disable Ask, Scenarios, Memory on observed Binance/HIP-3",()=>{
 assert.match(view,/\["ask", MessageSquare, "Ask VETO"\]/);
 assert.match(view,/\["scenarios", TrendingUp/);
 assert.match(view,/\["memory", Clock3/);
 assert.doesNotMatch(view,/disabled=\{researchOnlySelected && name !== "chart" && name !== "more"\}/);
 assert.match(view,/researchOnlySelected && \(name === "ask" \|\| name === "scenarios" \|\| name === "memory"\)/);
 assert.match(view,/setResearchDock\(name\)/);
 assert.match(view,/data-v164-research-section=\{researchDock\}/);
});

test("mobile research destination is explicitly scrollable and respects fixed mobile dock",()=>{
 assert.match(view,/researchDockRef\.current\?\.scrollIntoView\(\{behavior:"smooth",block:"start"\}\)/);
 assert.match(view,/setResearchDock\(null\);/);
 assert.match(view,/document\.querySelector\("\.v10-chart-column"\)\?\.scrollIntoView/);
 assert.match(css,/scroll-margin-top:\s*132px/);
 assert.match(css,/margin:14px 12px 108px/);
});

test("read-only venue research stays tied to verified candle provenance and closed snapshots",()=>{
 assert.match(view,/researchObservations = objects/);
 assert.match(view,/o\.confirmedAt <= asOf/);
 assert.match(view,/data-v164-research-section/);
 assert.match(view,/Source"}: \{candleSource\}/);
 assert.match(view,/if\(o\.confirmedAt>asOf \|\| result\.status!=="READY"\)return/);
 assert.match(view,/kind === "fibonacci"/);
 assert.match(view,/kind === "structure_event"/);
 assert.match(view,/result\.lastCloseTime\?date\(result\.lastCloseTime,ru\):"—"/);
 assert.match(view,/Откр[^"]* Time Machine/);
});

test("no invented AI answers or dealer permissions for Binance read-only routes",()=>{
 assert.match(view,/Диалог Ask VETO для этого рынка ещё не подключён/);
 assert.match(view,/Это подтверждённые технические структуры, не прогноз цены/);
 assert.match(view,/не является подтверждённой долговременной Decision Memory/);
 assert.match(view,/const scenario = researchOnlySelected \? null/);
 assert.match(view,/const quickScenarios = researchOnlySelected \? \[\]/);
 assert.match(view,/memberExperienceEnabled && !researchOnlySelected/);
 assert.match(view,/!researchOnlySelected && <VetoChartsContextPanel/);
});

test("the additional mobile research view keeps VETO black/white palette without wine/purple",()=>{
 assert.match(css,/\.vc164-market-study/);
 assert.match(css,/#0b0b0d/);
 assert.match(css,/#fff/);
 assert.doesNotMatch(css,/#(?:[57]?[0-9a-f]{1,2})(?:[0-9a-f]{3})?\b.*\bburgundy\b/i);
 assert.doesNotMatch(css,/\b(?:violet|purple|burgundy|wine)\b/i);
});
