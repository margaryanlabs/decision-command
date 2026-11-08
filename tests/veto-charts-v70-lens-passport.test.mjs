import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {analyzeAutoChart} from "../src/domain/auto-chart-analysis.ts";
import {analyzeChartStructure} from "../src/domain/veto-charts-structure.ts";
import {buildChartIntelligence} from "../src/domain/chart-intelligence.ts";
import {buildVetoLensPassport} from "../src/domain/veto-charts-v70-lens-passport.ts";

const source=JSON.parse(readFileSync(new URL(
  "./fixtures/charts-hyperliquid-btc-4h.json",import.meta.url),"utf8"));
const candles=source.map(x=>({
  openTime:x.t,closeTime:x.T,open:Number(x.o),high:Number(x.h),
  low:Number(x.l),close:Number(x.c),volume:Number(x.v),trades:x.n,
}));
const observedAt=candles.at(-1).closeTime+1;
function fixture(){
  const result=analyzeAutoChart(candles,"4h",observedAt);
  const structure=analyzeChartStructure(result);
  const objects=buildChartIntelligence(result,structure,"BTC","4h",observedAt);
  const obj=objects.find(o=>
    (o.kind==="support_zone"||o.kind==="resistance_zone")&&o.state==="ACTIVE")
    ??objects.find(o=>o.kind==="swing");
  assert.ok(obj,"recorded fixture must contain a confirmed sourced line/zone/pivot");
  const context={symbol:"BTC",interval:"4h",asOf:observedAt,result,structure,objects,
    replaying:false,selectedObjectId:obj.id,activeScenarioId:null};
  return {context,obj};
}
test("V70 verifies actual registered Hyperliquid object from source's closed-bar prefix",()=>{
  const {context,obj}=fixture();
  const passport=buildVetoLensPassport(context,obj);
  assert.equal(passport.state,"CONFIRMED",passport.reason);
  assert.equal(passport.reason,"VERIFIED_CLOSED_CANDLES");
  assert.equal(passport.latestCloseTime,context.result.lastCloseTime);
  assert.equal(passport.asOf,context.result.lastCloseTime+1);
  assert.equal(passport.confirmedAt,obj.confirmedAt);
  assert.equal(passport.anchorCount,obj.anchors.length);
  assert.equal(passport.source,"Hyperliquid/candleSnapshot");
  assert.equal(passport.replayReconstruction,false);
  assert.match(passport.finding.ru,/закрытых|Экстремум/);
  assert.match(passport.limitation.ru,/не|может/i);
});
test("CANDIDATE SHIFT? stays a candidate, never a reversal verdict",()=>{
  const {context,obj}=fixture();
  const candidate={...obj,kind:"structure_event",state:"CANDIDATE",label:"SHIFT? UP"};
  const result=buildVetoLensPassport(context,candidate);
  assert.equal(result.state,"CANDIDATE");
  assert.equal(result.reason,"STRUCTURE_CHANGE_CANDIDATE");
  assert.match(result.finding.ru,/не подтверждает разворот/);
  assert.match(result.limitation.en,/neither a confirmed reversal/);
});
test("Replay is an explicit reconstruction, not a previously issued forecast",()=>{
  const {context,obj}=fixture();
  const replay=buildVetoLensPassport({...context,replaying:true},obj);
  assert.equal(replay.state,"CONFIRMED");
  assert.equal(replay.replayReconstruction,true);
  assert.notEqual(replay.snapshotKey,buildVetoLensPassport(context,obj).snapshotKey);
});
test("wrong market, timeframe, selected id, as-of and stale source must abstain",()=>{
  const {context,obj}=fixture();
  const variants=[
    {...context,symbol:"ETH"},
    {...context,interval:"1h"},
    {...context,selectedObjectId:"foreign-id"},
    {...context,asOf:context.asOf+14_400_000},
    {...context,result:{...context.result,status:"STALE"}},
    {...context,result:{...context.result,status:"INSUFFICIENT"}},
  ];
  for(const ctx of variants){
    const result=buildVetoLensPassport(ctx,obj);
    assert.equal(result.state,"WITHHELD",JSON.stringify({symbol:ctx.symbol,status:ctx.result.status}));
    assert.equal(result.anchorCount,0);
    assert.equal(result.source,null);
    assert.equal(result.snapshotKey,null);
  }
  assert.equal(buildVetoLensPassport(context,null).state,"WITHHELD");
});
test("corrected candles, ghost anchors, future references and invalid provenance refuse proof",()=>{
  const {context,obj}=fixture();
  const anchor=obj.anchors[0];
  const variants=[
    {...obj,price:0},
    {...obj,state:"BROKEN"},
    {...obj,source:"Other"},
    {...obj,algorithmVersion:"future"},
    {...obj,confirmedAt:context.asOf+1},
    {...obj,endTime:context.asOf+1},
    {...obj,anchors:[]},
    {...obj,candleRefs:[]},
    {...obj,anchors:[{...anchor,time:context.asOf+1}]},
    {...obj,anchors:[{...anchor,index:-1}]},
    {...obj,anchors:[{...anchor,price:anchor.price+999999}]},
    {...obj,anchors:[{...anchor,confirmedAt:context.asOf+1}]},
    {...obj,candleRefs:[context.asOf+1]},
    {...obj,candleRefs:[5]},
  ];
  for(const bad of variants){
    const result=buildVetoLensPassport(context,bad);
    assert.equal(result.state,"WITHHELD",JSON.stringify(bad).slice(0,180));
  }
  const newRows=context.result.rows.map((row,i)=>i===anchor.index?
    {...row, high:row.high+300,low:row.low+300,close:row.close+300}:row);
  const corrected=buildVetoLensPassport({...context,result:{...context.result,rows:newRows}},obj);
  assert.equal(corrected.state,"WITHHELD",
    "old pivot price must not remain verified after correcting its source candle");
});
test("V70 is read-only chart UX; no forecasting, new privileged source or trading API",()=>{
  const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
  const model=read("src/domain/veto-charts-v70-lens-passport.ts");
  const ui=read("src/components/charts/veto-charts-experience.tsx");
  const css=read("src/components/charts/veto-charts-v70-lens-passport.css");
  assert.match(ui,/buildVetoLensPassport\(context, selected\)/);
  assert.match(ui,/data-v70-proof-state=\{lensPassport\.state\}/);
  assert.match(ui,/lensPassport\.limitation\.ru/);
  assert.match(ui,/data-v70-evidence-verdict/);
  assert.doesNotMatch(model,/supabase|placeOrder|submitOrder|createSignal|window\.fetch|scorePredictive/i);
  assert.doesNotMatch(css,/\.v10-chart\s*\{/);
  assert.match(css,/prefers-reduced-motion/);
});
