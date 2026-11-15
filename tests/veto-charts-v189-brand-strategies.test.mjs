import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=(path)=>readFileSync(path,"utf8");
const research=read("src/components/charts/veto-charts-v168-strategy-research.tsx");
const researchCss=read("src/components/charts/veto-charts-v168-strategy-research.css");
const desk=read("src/components/charts/veto-charts-v169-research-desk.tsx");
const deskCss=read("src/components/charts/veto-charts-v169-research-desk.css");
const account=read("src/components/charts/veto-charts-account.tsx");
const engine=read("src/domain/veto-charts-v168-strategy-research.ts");

test("V189 real brand composition uses dark carbon and visible VETO-red, not saturated backgrounds",()=>{
 assert.match(research,/data-v189-research-redesign/);
 assert.match(research,/v189-hero/);
 assert.match(research,/v189-symbol-ring/);
 assert.match(research,/v189-research-overview/);
 assert.match(research,/data-v189-strategy-card/);
 assert.match(researchCss,/--v189-red:#d0474b/);
 assert.match(researchCss,/\.v189-strategy-research \.v189-hero/);
 assert.match(researchCss,/linear-gradient\(126deg,#160d11 0%,#111115 45%,#0b0b0e 100%\)/);
 assert.match(researchCss,/\.v189-status-dot/);
 assert.match(deskCss,/\.v169-research-desk \.v189-research-statusline/);
 assert.doesNotMatch(researchCss,/(?:^|\n)\s*(?:body|html|:root)\s*\{/);
});

test("V189 indicators reflect observed V168 states and numeric ATR, never invented confidence",()=>{
 assert.match(research,/const candidates=results\.filter\(result=>result\.status==="RESEARCH_CANDIDATE"\)\.length/);
 assert.match(research,/const verified=results\.filter\(result=>result\.status!=="WITHHELD"\)\.length/);
 assert.match(research,/const trendOk=result\.regime==="UPTREND"/);
 assert.match(research,/const triggerOk=candidate/);
 assert.match(research,/const stages=\[/);
 assert.match(research,/data-passed=\{stage\.ok\}/);
 assert.match(research,/result\.fourHourAtr14\/result\.observationClose\*100/);
 assert.match(research,/role="meter"/);
 assert.match(research,/role="status" data-v188-verdict/);
 assert.doesNotMatch(research,/confidence.*[789][0-9]%/i);
 assert.match(engine,/independentEdgeValidated: false/);
 assert.match(engine,/authorizesLiveOrder: false/);
 assert.match(engine,/authorizesPaperOrder: false/);
});

test("V189 Russian UI translates strategic labels and preserves bilingual output",()=>{
 for(const label of ["Адаптивный тренд","Подтверждённый пробой","ОЖИДАНИЕ",
  "РЕЖИМ РЫНКА","ПРОВЕРКА","СТРАТЕГИЯ","Меньше шума.","Больше контроля."])
  assert.ok(research.includes(label),label);
 assert.match(research,/ru\?"Подтверждённый пробой":"Confirmed Breakout"/);
 assert.match(research,/statusLabel\(result,ru\)/);
 assert.match(research,/nextReview\(result,ru\)/);
 assert.match(research,/regimeLabel\(result\.regime,ru\)/);
});

test("V189 Paper strategy catalogue is reachable but owner-scoped and research retains local evidence",()=>{
 assert.match(research,/href="\/account\?view=quant"/);
 assert.match(account,/tab==="quant"\?tab:"overview"/);
 assert.match(research,/data-v170-local-proof/);
 assert.match(research,/receipt\.decisionId/);
 assert.match(research,/JSON\.stringify\(packet,null,2\)/);
 assert.match(research,/<details className="v188-evidence-details" data-v188-evidence-details>/);
 assert.match(desk,/<VetoV172ServerCrosscheck key=\{symbol\}/);
 assert.match(desk,/<VetoV174OutcomeDesk key=\{symbol\}/);
 assert.match(desk,/get\("research"\)/);
 assert.doesNotMatch(research,/\b(?:placeOrder|sendOrder|createPayment|paper_control)\b/);
});

test("V189 mobile cards remain accessible without overwriting source-gated chart or diagnostics",()=>{
 assert.match(researchCss,/@media\(max-width:620px\)/);
 assert.match(researchCss,/@media\(max-width:355px\)/);
 assert.match(researchCss,/:focus-visible/);
 assert.match(researchCss,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(desk,/state\.receipt\?\.status==="READY"&&!stale/);
 assert.match(desk,/data-v188-research-advanced/);
 assert.doesNotMatch(deskCss,/(?:^|\n)\s*(?:body|html|:root)\s*\{/);
});
