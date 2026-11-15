import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {buildV196DecisionReadout} from "../src/domain/veto-charts-v196-decision-readout.ts";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const read=(name)=>readFileSync(resolve(root,name),"utf8");
const candidate={state:"CONDITIONAL",direction:"ABOVE",trigger:105,confirmation:"TWO_FUTURE_CONSECUTIVE_CLOSES"};
const current={
  state:"READY",reason:"CURRENT_CLOSED_CANDLES",regime:"UP",
  above:candidate,below:null,effort:null,lastClose:1000,currentPrice:100,
};
const get=(readout,id)=>readout.checks.find(c=>c.id===id);

test("V196 never permits trade, even with eligible conditional boundaries",()=>{
  for (const ru of [true,false]){
    for(const data of [
      current,{...current,above:null},{...current,above:{...candidate,confirmation:"UNAVAILABLE"}},
      {...current,state:"WITHHELD",reason:"REPLAY"},
      {...current,state:"WITHHELD",reason:"HISTORICAL_PAN"},
      {...current,state:"WITHHELD",reason:"SOURCE_NOT_READY"},
      {...current,reason:"SOURCE_NOT_READY"},
    ]){
      const result=buildV196DecisionReadout(data,ru);
      assert.equal(result.admitsTrade,false);
      assert.equal(result.headline,"WAIT · NO TRADE");
      assert.equal(result.evidenceScope,"CLOSED_BAR_CONDITIONAL");
      assert.equal(get(result,"risk_authority")?.status,"not_assessed");
    }
  }
});

test("V196 ready slice is not misrepresented as live provider or trade authorization",()=>{
  const result=buildV196DecisionReadout(current,false);
  assert.equal(get(result,"closed_slice")?.status,"observed");
  assert.match(get(result,"closed_slice")?.detail,/not verify a live quote/i);
  assert.equal(get(result,"boundary")?.status,"conditional");
  assert.equal(get(result,"confirmation")?.status,"pending");
  assert.match(get(result,"confirmation")?.detail,/Two future consecutive closes/);
  assert.match(get(result,"risk_authority")?.detail,/not authorized/);
});

test("V196 no eligible level means no invented scenario or confirmation",()=>{
  for(const x of [null,{...candidate,trigger:null},{...candidate,trigger:NaN},
    {...candidate,state:"ABSTAIN"},{...candidate,confirmation:"UNAVAILABLE"}]){
    const result=buildV196DecisionReadout({...current,above:x},true);
    assert.equal(get(result,"boundary")?.status,"withheld");
    assert.equal(get(result,"confirmation")?.status,"withheld");
    assert.equal(get(result,"risk_authority")?.status,"not_assessed");
  }
});

test("V196 withheld replay, historical viewport and invalid source are distinct",()=>{
  const cases=[
    ["REPLAY",/historical replay/i],
    ["HISTORICAL_PAN",/historical viewport/i],
    ["SOURCE_NOT_READY",/no usable current closed-bar slice/i],
  ];
  for(const [reason,pattern] of cases){
    const result=buildV196DecisionReadout({...current,state:"WITHHELD",reason},false);
    assert.match(result.explanation,pattern);
    assert.equal(get(result,"closed_slice")?.status,"withheld");
    assert.equal(get(result,"boundary")?.status,"withheld");
  }
});

test("V196 HUD remains on original chart decision flow, with clear close on mobile",()=>{
  const hud=read("src/components/charts/veto-charts-v137-chart-decision-hud.tsx");
  const css=read("src/components/charts/veto-charts-v196-decision-checks.css");
  assert.match(hud,/buildV125DecisionSurface\(context\)/);
  assert.match(hud,/buildV196DecisionReadout\(data,ru\)/);
  assert.match(hud,/data-v196-decision-readout="conditional-only"/);
  assert.match(hud,/data-v196-check=\{check\.id\}/);
  assert.match(hud,/data-v196-status=\{check\.status\}/);
  assert.match(hud,/detailsRef\.current\?\.removeAttribute\("open"\)/);
  assert.match(hud,/e\.key==="Escape"/);
  assert.match(hud,/VetoChartsV138RiskBudget/);
  assert.match(hud,/onReviewPaper\(paperReview\)/);
  assert.match(css,/\.v137-chart-hud\[open\] \.v137-chart-hud-panel/);
  assert.match(css,/safe-area-inset-bottom/);
  assert.doesNotMatch(css,/\.v10-chart\s*\{/);
});
