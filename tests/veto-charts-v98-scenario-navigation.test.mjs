import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { buildScenarioResearch } from "../src/domain/chart-scenario-research.ts";
import { buildV98ScenarioNavigation } from "../src/domain/veto-charts-v98-scenario-navigation.ts";

const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const start=1_700_100_000_000,span=3_600_000;
const rows=Array.from({length:7},(_,i)=>({
  openTime:start+i*span,closeTime:start+(i+1)*span,
  open:100,high:111,low:89,close:100,volume:250,
}));
const asOf=rows.at(-1).closeTime;
const zone=(kind,price,id)=>({
  id,kind,price,symbol:"BTC",interval:"1h",
  source:"Hyperliquid/candleSnapshot",asOf,
  confirmedAt:rows[4].closeTime,
  algorithm:"confirmed_pivot_clusters/price0.003_atr0.6",
  algorithmVersion:"veto-chart-objects/10.1",
  state:"ACTIVE",side:kind==="support_zone"?"support":"resistance",
  anchors:[{
    time:rows[1].closeTime,confirmedAt:rows[4].closeTime,
    price,index:1,
  }],
  candleRefs:[rows[1].closeTime,rows[4].closeTime],
});
const support=zone("support_zone",90,"s");
const resistance=zone("resistance_zone",110,"r");
const context=(objects=[support,resistance])=>({
  symbol:"BTC",interval:"1h",asOf,replaying:false,
  result:{status:"READY",lastCloseTime:asOf,rows,latestPrice:100,direction:"UP"},
  objects,structure:{},selectedObjectId:null,
});

test("V98 offers only two source-verified conditional directions from the current chart",()=>{
  const ctx=context();
  const [bull,bear]=buildScenarioResearch(ctx);
  const up=buildV98ScenarioNavigation(ctx,bull.scenario);
  const down=buildV98ScenarioNavigation(ctx,bear.scenario);
  assert.deepEqual(up.options.map(item=>item.direction),["ABOVE","BELOW"]);
  assert.deepEqual(up.options.map(item=>item.trigger),[110,90]);
  assert.equal(up.activeIndex,0);
  assert.equal(down.activeIndex,1);
  assert.equal(up.options[0].contextKey,up.options[1].contextKey);
  assert.equal(up.options.every(item=>item.state==="CONDITIONAL"),true);
});

test("V98 refuses stale, alternate market, tampered ID, candidate and invalid source shortcuts",()=>{
  const ctx=context();
  const item=buildScenarioResearch(ctx)[0].scenario;
  const candidates=[
    [ctx,{...item,state:"ABSTAIN"}],
    [ctx,{...item,id:"forged"}],
    [ctx,{...item,contextKey:"wrong"}],
    [{...ctx,symbol:"ETH"},item],
    [{...ctx,interval:"5m"},item],
    [{...ctx,result:{...ctx.result,status:"STALE"}},item],
    [{...ctx,objects:[{...resistance,source:"OTHER"},support]},item],
    [{...ctx,objects:[{...resistance,confirmedAt:asOf+span},support]},item],
    [{...ctx,objects:[{...resistance,candleRefs:[asOf+span]},support]},item],
  ];
  for(const [c,selected] of candidates){
    const nav=buildV98ScenarioNavigation(c,selected);
    assert.deepEqual(nav.options,[]);
    assert.equal(nav.activeIndex,-1);
  }
});

test("V98 with one confirmed boundary shows one candidate but no false opposite",()=>{
  const ctx=context([resistance]);
  const item=buildScenarioResearch(ctx)[0].scenario;
  const nav=buildV98ScenarioNavigation(ctx,item);
  assert.equal(nav.options.length,1);
  assert.equal(nav.options[0].direction,"ABOVE");
  assert.equal(nav.activeIndex,0);
});

test("V98 uses original selectedId and viewport focus, preserving candles and Replay safeguards",()=>{
  const component=read("src/components/charts/veto-charts-v97-scenario-focus.tsx");
  const terminal=read("src/components/charts/veto-charts-experience.tsx");
  const css=read("src/components/charts/veto-charts-v98-scenario-switcher.css");
  assert.match(component,/buildV98ScenarioNavigation\(context, scenario\)/);
  assert.match(component,/navigation.options.length > 1/);
  assert.match(component,/aria-pressed=\{active\}/);
  assert.match(component,/if \(!active\) onSelectScenario\(option\)/);
  assert.match(component,/selectedEvidenceId === evidenceObject.id/);
  assert.match(component,/onFocusEvidence\(evidenceObject.id\)/);
  assert.match(component,/onOpenEvidence\(evidenceObject.id\)/);
  assert.match(component,/data-v98-highlight=\{sourceHighlighted \? "active" : "inactive"\}/);
  assert.match(terminal,/const focusScenarioLevel = \(id: string\) =>/);
  assert.match(terminal,/scenario.contextKey !== activeChartSliceKey/);
  assert.match(terminal,/scenario.evidenceObjectId !== id/);
  assert.match(terminal,/chartObjectFocusViewport\(\s*result.rows, view.viewport,/);
  assert.match(terminal,/onFocusEvidence=\{focusScenarioLevel\}/);
  assert.match(terminal,/onSelectScenario=\{showScenarioOnChart\}/);
  assert.match(terminal,/selectedEvidenceId=\{selected\?\.id \?\? null\}/);
  assert.match(terminal,/onScenarioDismiss=\{\(\) => setSelectedScenario\(null\)\}/);
  assert.match(css,/:focus-visible|@media\(max-width:700px\)/);
  assert.match(css,/prefers-reduced-motion:reduce/);
});
