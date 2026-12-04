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

test("V190 replaces V189 marketing section with genuine VETO black and red",()=>{
 assert.match(research,/data-v190-integrated-strategies/);
 assert.doesNotMatch(research,/v189-hero|v189-symbol-ring|Меньше шума|Больше контроля/);
 assert.match(research,/v190-strategy-tabs/);
 assert.match(research,/v190-strategy-panel/);
 assert.match(researchCss,/--v190-red:var\(--veto-red,#ff553d\)/);
 assert.match(researchCss,/background:#000/);
 assert.match(deskCss,/\.v169-research-desk\.v190-integrated-research/);
 assert.match(deskCss,/background:#000/);
 assert.doesNotMatch(researchCss,/(?:^|\n)\s*(?:body|html|:root)\s*\{/);
});
test("Real outcome state, observed regime and ATR/close cannot become fake confidence",()=>{
 assert.match(research,/const isCandidate=active\?\.status==="RESEARCH_CANDIDATE"/);
 assert.match(research,/const isVerified=active\?\.status!=="WITHHELD"/);
 assert.match(research,/active\.regime==="UPTREND"/);
 assert.match(research,/ok:isCandidate/);
 assert.match(research,/data-verified=\{stage\.ok\}/);
 assert.match(research,/active\.fourHourAtr14\/active\.observationClose\*100/);
 assert.match(research,/role="status"/); // source-gated messages stay present
 assert.doesNotMatch(research,/confidence.*[789][0-9]%/i);
 assert.match(engine,/independentEdgeValidated: false/);
 assert.match(engine,/authorizesLiveOrder: false/);
 assert.match(engine,/authorizesPaperOrder: false/);
});
test("Russian and English strategy labels are user-facing, protocols remain intact",()=>{
 for(const name of ["Адаптивный тренд","Подтверждённый пробой","ЖДАТЬ","РЕЖИМ"])
   assert.ok(research.includes(name),name);
 assert.match(desk,/Стратегии VETO/);
 assert.match(research,/ru\?"Подтверждённый пробой":"Confirmed breakout"/);
 assert.match(research,/statusLabel\(active,ru\)/);
 assert.match(research,/nextReview\(active,ru\)/);
 assert.match(research,/regimeLabel\(active\.regime,ru\)/);
});
test("Strategy Lab remains owner-scoped and the local research proof remains optional",()=>{
 assert.match(research,/href="\/account\?view=quant"/);
 assert.match(account,/tab==="quant"\?tab:"overview"/);
 assert.match(research,/data-v170-local-proof/);
 assert.match(research,/receipt\.decisionId/);
 assert.match(research,/JSON\.stringify\(packet,null,2\)/);
 assert.match(research,/<details className="v188-evidence-details v190-evidence-details"/);
 assert.match(desk,/<VetoV172ServerCrosscheck key=\{symbol\}/);
 assert.match(desk,/<VetoV174OutcomeDesk key=\{symbol\}/);
 assert.match(desk,/get\("research"\)/);
 assert.doesNotMatch(research,/\b(?:placeOrder|sendOrder|createPayment|paper_control)\b/);
});
test("True mobile layout is compact, accessible and scoped away from chart canvas",()=>{
 assert.match(research,/role="tablist"/);
 assert.match(research,/aria-selected=\{active\?\.protocol===result\.protocol\}/);
 assert.match(researchCss,/@media\(max-width:640px\)/);
 assert.match(researchCss,/@media\(max-width:370px\)/);
 assert.match(researchCss,/:focus-visible/);
 assert.match(researchCss,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(desk,/state\.receipt\?\.status==="READY"&&!stale/);
 assert.match(desk,/data-v188-research-advanced/);
 assert.doesNotMatch(deskCss,/(?:^|\n)\s*(?:body|html|:root)\s*\{/);
});
