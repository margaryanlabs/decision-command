import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {buildScenarioResearch} from "../src/domain/chart-scenario-research.ts";
import {explainV96Scenario} from "../src/domain/veto-charts-v96-scenario-explanation.ts";

const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const base=1_700_000_000_000,span=3_600_000;
const candles=Array.from({length:6},(_,i)=>({
  openTime:base+i*span,closeTime:base+(i+1)*span,
  open:100,high:110,low:90,close:100,volume:200,
}));
const asOf=candles.at(-1).closeTime;
const makeZone=(kind,price,id)=>({
  id,kind,price,symbol:"BTC",interval:"1h",
  source:"Hyperliquid/candleSnapshot",
  asOf,confirmedAt:candles[4].closeTime,
  algorithm:"confirmed_pivot_clusters/price0.003_atr0.6",
  algorithmVersion:"veto-chart-objects/10.1",
  state:"ACTIVE",side:kind==="support_zone"?"support":"resistance",
  anchors:[{
    time:candles[1].closeTime,confirmedAt:candles[4].closeTime,
    price,index:1,
  }],
  candleRefs:[candles[1].closeTime,candles[4].closeTime],
});
const support=makeZone("support_zone",90,"support-evidence");
const resistance=makeZone("resistance_zone",110,"resistance-evidence");
const context=(objects=[support,resistance])=>({
  symbol:"BTC",interval:"1h",asOf,replaying:false,
  result:{
    status:"READY",lastCloseTime:asOf,rows:candles,
    latestPrice:100,direction:"UP",
  },
  objects,structure:{},selectedObjectId:null,
});

test("V96 derives three distinct scenario explanations only from confirmed zones",()=>{
  const ctx=context();
  const items=buildScenarioResearch(ctx);
  assert.deepEqual(items.map(x=>x.direction),["bullish","bearish","neutral"]);
  for(const item of items){
    const explanation=explainV96Scenario(item,ctx,true);
    assert.equal(explanation.status,"SOURCE_BACKED",item.direction);
    assert.equal(explanation.probability,null);
    assert.equal(explanation.historicalPerformance,null);
    assert.ok(explanation.evidence.length>=1);
    assert.match(explanation.horizon,/12 свечей/);
    assert.match(explanation.limitations,/Вероятность, цели, доходность/);
    assert.equal(explanation.evidence.every(o=>o.source==="Hyperliquid/candleSnapshot"),true);
  }
  const up=explainV96Scenario(items[0],ctx,true);
  assert.match(up.confirmation,/два последовательных будущих закрытия выше 110/);
  assert.match(up.invalidation,/закрытии на уровне или ниже 90/);
  const down=explainV96Scenario(items[1],ctx,true);
  assert.match(down.confirmation,/два последовательных будущих закрытия ниже 90/);
  assert.match(down.invalidation,/закрытии на уровне или выше 110/);
  const neutral=explainV96Scenario(items[2],ctx,true);
  assert.match(neutral.confirmation,/после 12 будущих закрытых свечей/);
  assert.match(neutral.invalidation,/на границе или вне диапазона/);
  assert.equal(neutral.evidence.length,2);
});

test("V96 refuses stale status, repaired/relabelled snapshots, future pivots and fake scenario conditions",()=>{
  const ctx=context(), item=buildScenarioResearch(ctx)[0];
  const rejected=[
    [{...ctx,result:{...ctx.result,status:"STALE"}},item],
    [{...ctx,symbol:"ETH"},item],
    [{...ctx,interval:"5m"},item],
    [{...ctx,asOf:asOf-1},item],
    [{...ctx,objects:[{...resistance,anchors:[{...resistance.anchors[0],confirmedAt:asOf+span}]},support]},item],
    [{...ctx,objects:[{...resistance,candleRefs:[asOf+span]},support]},item],
    [{...ctx,objects:[{...resistance,source:"UNKNOWN"},support]},item],
    [ctx,{...item,scenario:{...item.scenario,contextKey:"wrong"}}],
    [ctx,{...item,scenario:{...item.scenario,trigger:999999}}],
    [ctx,{...item,scenario:{...item.scenario,category:"ALTERNATIVE"}}],
    [ctx,{...item,scenario:{...item.scenario,algorithmVersion:"unverified"}}],
    [ctx,{...item,scenario:{...item.scenario,opposingEvidenceObjectId:null,invalidation:null}}],
    [ctx,{...item,scenario:{...item.scenario,opposingEvidenceObjectId:item.scenario.evidenceObjectId,invalidation:item.scenario.trigger}}],
    [ctx,{...item,evidenceIds:["stale-evidence"]}],
    [ctx,{...item,probability:0.87}],
  ];
  for(const [snapshot,candidate] of rejected){
    const explanation=explainV96Scenario(candidate,snapshot,true);
    assert.equal(explanation.status,"UNAVAILABLE");
    assert.deepEqual(explanation.evidence,[]);
    assert.equal(explanation.probability,null);
    assert.equal(explanation.historicalPerformance,null);
  }
});

test("V96 warns when the opposing zone is absent rather than inventing invalidation",()=>{
  const ctx=context([resistance]);
  const item=buildScenarioResearch(ctx).find(x=>x.direction==="bullish");
  const explanation=explainV96Scenario(item,ctx,true);
  assert.equal(explanation.status,"SOURCE_BACKED");
  assert.match(explanation.invalidation,/числовая граница отмены недоступна/);
  assert.equal(explanation.evidence.length,1);
});

test("V96 preserves historical Replay semantics without enabling a watch",()=>{
  const ctx={...context(),replaying:true};
  const item=buildScenarioResearch(ctx)[0];
  const explanation=explainV96Scenario(item,ctx,true);
  assert.equal(explanation.status,"SOURCE_BACKED");
  assert.match(explanation.watchMeaning,/Исторический Replay/);
});

test("V96 panel displays visible decision map with inspectable object links but leaves Watch guard intact",()=>{
  const lab=read("src/components/charts/veto-charts-scenario-lab.tsx");
  const css=read("src/components/charts/veto-charts-v96-scenario-proof.css");
  const terminal=read("src/components/charts/veto-charts-experience.tsx");
  assert.match(lab,/SCENARIO LAB · V96/);
  assert.match(lab,/explainV96Scenario\(item, context, ru\)/);
  assert.match(lab,/data-v96-explanation=\{explanation.status\}/);
  assert.match(lab,/available = item.state === "CONDITIONAL" &&/);
  assert.match(lab,/className="v96-scenario-steps"/);
  assert.match(lab,/explanation.condition/);
  assert.match(lab,/explanation.confirmation/);
  assert.match(lab,/explanation.invalidation/);
  assert.match(lab,/onClick=\{\(\)=>onSelect\(object.id\)\}/);
  assert.match(lab,/disabled=\{!watchTarget\}/);
  assert.match(lab,/!context.replaying/);
  assert.match(terminal,/import "\.\/veto-charts-v96-scenario-proof.css"/);
  assert.match(css,/@media\(max-width:900px\)/);
  assert.match(css,/prefers-reduced-motion:reduce/);
});


test("V96 explanation and Watch agree that cancellation includes equality",()=>{
  const source=read("src/domain/chart-research-watch.ts");
  assert.match(source,/above\?b\.close<=h\.invalidation:b\.close>=h\.invalidation/);
  const ctx=context();
  for(const [item,ruPattern,enPattern] of [
    [buildScenarioResearch(ctx)[0],/на уровне или ниже 90/,/at or below 90/],
    [buildScenarioResearch(ctx)[1],/на уровне или выше 110/,/at or above 110/],
  ]){
    assert.match(explainV96Scenario(item,ctx,true).invalidation,ruPattern);
    assert.match(explainV96Scenario(item,ctx,false).invalidation,enPattern);
  }
});
