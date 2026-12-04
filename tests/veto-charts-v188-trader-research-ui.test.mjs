import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(path,"utf8");
const desk=read("src/components/charts/veto-charts-v169-research-desk.tsx");
const study=read("src/components/charts/veto-charts-v168-strategy-research.tsx");
const domain=read("src/domain/veto-charts-v168-strategy-research.ts");
const style=read("src/components/charts/veto-charts-v168-strategy-research.css");
const deskStyle=read("src/components/charts/veto-charts-v169-research-desk.css");

test("Research outcomes remain source-bound with all V168 result states visible",()=>{
 assert.match(study,/data-v188-trader-card/);
 assert.match(study,/statusLabel\(active,ru\)/);
 for(const status of ['"WITHHELD"','"NO_TRADE"','"RESEARCH_CANDIDATE"'])
   assert.ok(study.includes(status),status);
 assert.match(study,/regimeLabel\(active\.regime,ru\)/);
 assert.match(study,/active\.observationClose===null/);
 assert.match(study,/active\.reason/);
 assert.match(study,/nextReview\(active,ru\)/);
 assert.match(study,/data-v188-research-state/);
 assert.match(study,/active\.sizing&&/);
});

test("Optional receipt audit, source identity and original export remain intact",()=>{
 assert.match(study,/<details className="v188-evidence-details v190-evidence-details"/);
 assert.match(study,/active\.instrumentId/);
 assert.match(study,/active\.fourHourAtr14/);
 assert.match(study,/receipt\.decisionId/);
 assert.match(study,/data-v170-local-proof/);
 assert.match(study,/JSON\.stringify\(packet,null,2\)/);
 assert.match(study,/receipt&&<button type="button" onClick=\{\(\)=>download\(receipt\)\}/);
 assert.match(study,/active\.version/);
 assert.doesNotMatch(study,/<details[^>]+open(?:\s|>)/);
});

test("V172 independent crosscheck and V174 outcome path stay in collapsed diagnostics",()=>{
 assert.match(desk,/data-v190-chart-integrated/);
 assert.match(desk,/<details className="v188-research-advanced" data-v188-research-advanced>/);
 assert.match(desk,/<VetoV172ServerCrosscheck key=\{symbol\}/);
 assert.match(desk,/<VetoV174OutcomeDesk key=\{symbol\}/);
 assert.match(desk,/get\("research"\)/);
 assert.match(desk,/setExpanded\(true\)/);
 assert.match(desk,/state\.receipt\?\.status==="READY"&&!stale&&/);
 assert.doesNotMatch(desk,/\b(?:placeOrder|sendOrder|createPayment|paper_control)\b/);
});

test("V168 research does not authorize orders or profitable forecasts",()=>{
 for(const line of [
  "authorizesPaperOrder: false","authorizesLiveOrder: false",
  "independentEdgeValidated: false","modeledPnlUsd: null",
 ])assert.ok(domain.includes(line),line);
 assert.match(style,/v190-evidence-details/);
 assert.match(style,/:focus-visible/);
 assert.match(deskStyle,/v188-research-advanced/);
 assert.match(deskStyle,/@media\(max-width:520px\)/);
 assert.doesNotMatch(deskStyle,/(?:^|\n)\s*(?:body|html|:root)\s*\{/);
});
