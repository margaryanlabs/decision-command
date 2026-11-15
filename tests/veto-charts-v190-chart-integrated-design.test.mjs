import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(path,"utf8");
const experience=read("src/components/charts/veto-charts-experience.tsx");
const research=read("src/components/charts/veto-charts-v168-strategy-research.tsx");
const researchCss=read("src/components/charts/veto-charts-v168-strategy-research.css");
const container=read("src/components/charts/veto-charts-v169-research-desk.tsx");
const containerCss=read("src/components/charts/veto-charts-v169-research-desk.css");
const brand=read("src/veto-red-theme.css");

test("V190 exact canonical Intelligence red on real black, not invented burgundy",()=>{
 assert.match(brand,/--veto-red: #ff553d/);
 assert.match(brand,/--background: #000000/);
 assert.match(researchCss,/--v190-red:var\(--veto-red,#ff553d\)/);
 assert.match(researchCss,/background:#000/);
 assert.match(containerCss,/--v190-brand:var\(--veto-red,#ff553d\)/);
 const active=researchCss.split("/* V190 — embedded terminal section.")[1];
 assert.ok(active,"V190 styles must exist");
 assert.doesNotMatch(active,/#d0474b|#f16e6b|#160d11|#22151b|#41202a/i);
 assert.doesNotMatch(active,/radial-gradient|box-shadow:0 18px 60px/i);
});

test("V190 native panel is alongside graph not nested inside secondary-research details",()=>{
 const firstMount=experience.indexOf("V191: primary chart intelligence before the optional private Paper dock");
 const parent=experience.indexOf('className="v137-secondary-research"');
 assert.ok(firstMount>0 && parent>firstMount,"V191 strategies must precede Paper and secondary accordion");
 assert.equal((experience.match(/<VetoV169ResearchDesk key=\{symbol\}/g)||[]).length,2);
 assert.doesNotMatch(container,/data-v137-secondary-research/);
 assert.match(container,/data-v190-chart-integrated/);
 assert.match(container,/const \[expanded,setExpanded\]=useState\(false\)/);
 assert.match(container,/fetchOne\("1d",240\),fetchOne\("4h",96\)/);
});

test("V190 replaces promotional hero and repetitive cards with selected strategy",()=>{
 assert.match(research,/data-v190-integrated-strategies/);
 assert.doesNotMatch(research,/Меньше шума|Больше контроля|v189-hero/);
 assert.match(research,/const \[selected,setSelected\]=useState/);
 assert.match(research,/role="tablist"/);
 assert.match(research,/role="tab"/);
 assert.match(research,/aria-selected=\{active\?\.protocol===result\.protocol\}/);
 assert.match(research,/onClick=\{\(\)=>setSelected\(result\.protocol\)\}/);
 assert.match(research,/data-v190-system-verdict/);
 assert.match(research,/nextReview\(active,ru\)/);
 assert.match(research,/active\.fourHourAtr14\/active\.observationClose\*100/);
 assert.match(research,/data-verified=\{stage\.ok\}/);
});

test("V190 keeps evidence and private strategy lab available, no new execution authority",()=>{
 assert.match(research,/<details className="v188-evidence-details v190-evidence-details"/);
 assert.match(research,/data-v170-local-proof/);
 assert.match(research,/receipt\.decisionId/);
 assert.match(research,/JSON\.stringify\(packet,null,2\)/);
 assert.match(research,/href="\/account\?view=quant"/);
 assert.match(container,/<VetoV172ServerCrosscheck key=\{symbol\}/);
 assert.match(container,/<VetoV174OutcomeDesk key=\{symbol\}/);
 assert.doesNotMatch(research,/\b(?:placeOrder|startPaperRun|createPayment|sendOrder)\b/);
 assert.match(researchCss,/@media\(max-width:370px\)/);
 assert.match(researchCss,/:focus-visible/);
});
