import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(path,"utf8");
const desk=read("src/components/charts/veto-charts-v169-research-desk.tsx");
const study=read("src/components/charts/veto-charts-v168-strategy-research.tsx");
const domain=read("src/domain/veto-charts-v168-strategy-research.ts");
const style=read("src/components/charts/veto-charts-v168-strategy-research.css");
const deskStyle=read("src/components/charts/veto-charts-v169-research-desk.css");

test("V188 shows human-readable outcome first and retains all three source-bound status types",()=>{
  assert.match(study,/data-v188-trader-card/);
  assert.match(study,/statusLabel\(result,ru\)/);
  assert.match(study,/status==="WITHHELD"/);
  assert.match(study,/status==="NO_TRADE"/);
  assert.match(study,/status==="RESEARCH_CANDIDATE"/);
  assert.match(study,/regimeLabel\(result\.regime,ru\)/);
  assert.match(study,/result\.observationClose===null\?"—"/);
  assert.match(study,/result\.reason/);
  assert.match(study,/nextReview\(result,ru\)/);
  assert.match(study,/data-v188-research-state/);
  assert.match(study,/result\.sizing&&/);
});

test("V188 advanced data remains inspectable and optional, including unmodified local evidence export",()=>{
  assert.match(study,/<details className="v188-evidence-details" data-v188-evidence-details>/);
  assert.match(study,/result\.instrumentId/);
  assert.match(study,/result\.fourHourAtr14/);
  assert.match(study,/receipt\.decisionId/);
  assert.match(study,/data-v170-local-proof/);
  assert.match(study,/JSON\.stringify\(packet,null,2\)/);
  assert.match(study,/receipt&&<button type="button" onClick=\{\(\)=>download\(receipt\)\}/);
  assert.match(study,/result\.version/);
  assert.doesNotMatch(study,/<details[^>]+open(?:\s|>)/);
});

test("V188 keeps server crosscheck, memory and post-decision research accessible but collapsed",()=>{
  assert.match(desk,/data-v188-research-verdict/);
  assert.match(desk,/<details className="v188-research-advanced" data-v188-research-advanced>/);
  assert.match(desk,/<VetoV172ServerCrosscheck key=\{symbol\}/);
  assert.match(desk,/<VetoV174OutcomeDesk key=\{symbol\}/);
  assert.match(desk,/get\("research"\)==="proof"/);
  assert.match(desk,/setExpanded\(true\)/);
  assert.match(desk,/state\.receipt\?\.status==="READY"&&!stale&&/);
  assert.doesNotMatch(desk,/\b(?:placeOrder|sendOrder|createPayment|paper_control)\b/);
});

test("V188 does not weaken evaluation authority or expose raw receipt information at first glance",()=>{
  for(const line of [
    "authorizesPaperOrder: false","authorizesLiveOrder: false",
    "independentEdgeValidated: false","modeledPnlUsd: null",
  ])assert.ok(domain.includes(line),line);
  assert.match(style,/v188-evidence-details/);
  assert.match(style,/summary:focus-visible/);
  assert.match(deskStyle,/v188-research-advanced/);
  assert.match(deskStyle,/@media\(max-width:520px\)/);
  assert.doesNotMatch(deskStyle,/(?:^|\n)\s*(?:body|html|:root)\s*\{/);
});
