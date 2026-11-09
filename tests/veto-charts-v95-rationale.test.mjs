import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { explainV95ChartObject } from "../src/domain/veto-charts-v95-rationale.ts";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const selected={
  id:"BTC:1h:trendline",kind:"trendline",
  symbol:"BTC",interval:"1h",
  source:"Hyperliquid/candleSnapshot",asOf:90000,confirmedAt:80000,
  algorithm:"confirmed_pivot_pair/frozen_confirmation_ATR",
  algorithmVersion:"veto-chart-objects/10.1",
  parameters:{wing:3},price:150,
  state:"ACTIVE",
  anchors:[
    {time:20000,price:140,index:1,confirmedAt:40000},
    {time:60000,price:150,index:5,confirmedAt:80000},
  ],
};
const slice={asOf:100000,status:"READY",symbol:"BTC",interval:"1h"};

test("V95 explains confirmed geometric lines without forecasting or fabricating odds",()=>{
  const r=explainV95ChartObject(selected,slice,true);
  assert.equal(r.availability,"OK");
  assert.equal(r.state,"ACTIVE");
  assert.match(r.why,/геометрическая проекция, не прогноз/);
  assert.match(r.confirmation,/активен/);
  assert.ok(r.evidence.includes("Проверенных опор: 2"));
  assert.ok(r.evidence.some(v=>v.includes("Hyperliquid/candleSnapshot")));
  assert.match(r.uncertainty,/не является вероятностью исхода/);
  assert.ok(!JSON.stringify(r).includes("92%"));
});

test("V95 distinguishes SHIFT candidate, BOS history, dynamic zone and Fibonacci",()=>{
  const shift=explainV95ChartObject({...selected,kind:"structure_event",state:"CANDIDATE"},slice,true);
  assert.match(shift.why,/остаётся кандидатом, не разворотом/);
  assert.match(shift.confirmation,/кандидат/);
  const bos=explainV95ChartObject({...selected,kind:"structure_event",state:"CONFIRMED"},slice,false);
  assert.match(bos.why,/not a continuation signal/);
  const zone=explainV95ChartObject({...selected,kind:"support_zone"},slice,true);
  assert.match(zone.why,/Кластер может измениться/);
  const fib=explainV95ChartObject({...selected,kind:"fibonacci"},slice,true);
  assert.match(fib.why,/не из будущей траектории/);
});

test("V95 fails closed with stale source, wrong context, unconfirmed/future anchors or missing object",()=>{
  const invalid=[
    [null,slice],
    [selected,{...slice,status:"STALE"}],
    [selected,{...slice,symbol:"ETH"}],
    [selected,{...slice,interval:"5m"}],
    [{...selected,confirmedAt:100001},slice],
    [{...selected,asOf:100001},slice],
    [{...selected,anchors:[]},slice],
    [{...selected,anchors:[{time:100002,price:10,confirmedAt:100004,index:2}]},slice],
    [{...selected,anchors:[{time:30000,price:10,confirmedAt:29000,index:2}]},slice],
  ];
  for(const [object,ctx] of invalid){
    const r=explainV95ChartObject(object,ctx,true);
    assert.equal(r.availability,"UNAVAILABLE");
    assert.deepEqual(r.evidence,[]);
    assert.match(r.why,/недоступно/);
  }
});

test("V95 is integrated in both Structure and Evidence, backed by the same selected object",()=>{
  const panel=read("src/components/charts/veto-charts-context-panel.tsx");
  const style=read("src/components/charts/veto-charts-v95-rationale.css");
  const app=read("src/components/charts/veto-charts-experience.tsx");
  assert.match(panel,/explainV95ChartObject\(selected,/);
  assert.match(panel,/className="v95-structure-preview"/);
  assert.match(panel,/onClick=\{\(\)=>setTab\("evidence"\)\}/);
  assert.match(panel,/data-v95-rationale-status=\{v95Rationale.availability\}/);
  assert.match(panel,/v95Rationale.evidence.map/);
  assert.match(panel,/v95Rationale.uncertainty/);
  assert.match(panel,/describeChartObject\(selected, ru\).invalidation/);
  assert.match(app,/import "\.\/veto-charts-v95-rationale.css"/);
  assert.match(style,/@media\(max-width:900px\)/);
  assert.match(style,/prefers-reduced-motion:reduce/);
});
