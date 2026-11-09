import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { buildScenarioResearch } from "../src/domain/chart-scenario-research.ts";
import { buildV99ScenarioDistance } from "../src/domain/veto-charts-v99-scenario-distance.ts";

const read = path => readFileSync(new URL("../"+path, import.meta.url), "utf8");
const start=1_700_000_000_000, span=3_600_000;
const rawRows=Array.from({length:7},(_,i)=>({
  openTime:start+i*span,closeTime:start+(i+1)*span,
  open:100,high:115,low:85,close:100,volume:250,
}));
const asOf=rawRows.at(-1).closeTime;
const zone=(kind,price,id)=>({
  id,kind,price,symbol:"BTC",interval:"1h",
  source:"Hyperliquid/candleSnapshot",
  asOf,confirmedAt:rawRows[4].closeTime,
  algorithm:"confirmed_pivot_clusters/price0.003_atr0.6",
  algorithmVersion:"veto-chart-objects/10.1",
  state:"ACTIVE",side:kind==="support_zone"?"support":"resistance",
  anchors:[{time:rawRows[1].closeTime,confirmedAt:rawRows[4].closeTime,price,index:1}],
  candleRefs:[rawRows[1].closeTime,rawRows[4].closeTime],
});
const resistance=zone("resistance_zone",110,"upper-zone");
const support=zone("support_zone",90,"lower-zone");
const context=(close=100, overrides={})=>{
  const rows=rawRows.map((row,i)=>i===rawRows.length-1?{...row,close}:{...row});
  return {
    symbol:"BTC", interval:"1h", asOf, replaying:false,
    result:{status:"READY",rows,lastCloseTime:asOf,latestPrice:close,direction:"UP"},
    objects:[support,resistance],structure:{},selectedObjectId:null,
    ...overrides,
  };
};
const candidate=(ctx, direction)=>buildScenarioResearch(ctx).find(item=>
  item.scenario?.direction===direction)?.scenario;

test("V99 presents exact closed candle gap with no made-up activation progress",()=>{
  const ctx=context();
  const bull=buildV99ScenarioDistance(ctx,candidate(ctx,"ABOVE"));
  assert.equal(bull.status,"OBSERVED");
  assert.equal(bull.lastClosedPrice,100);
  assert.equal(bull.boundary,110);
  assert.equal(bull.absoluteDifference,10);
  assert.ok(Math.abs(bull.percentFromBoundary - 100/11) < 1e-9);
  assert.equal(bull.position,"BELOW");
  assert.equal(bull.beyondSelectedBoundary,false);
  assert.equal(bull.lastCloseTime,asOf);
  assert.equal(bull.historical,false);
  assert.equal(bull.activation,"UNCONFIRMED");
  const bear=buildV99ScenarioDistance(ctx,candidate(ctx,"BELOW"));
  assert.equal(bear.position,"ABOVE");
  assert.equal(bear.boundary,90);
  assert.ok(Math.abs(bear.percentFromBoundary - 100/9) < 1e-9);
  assert.equal(bear.beyondSelectedBoundary,false);
  assert.equal(bear.activation,"UNCONFIRMED");
});

test("V99 distinguishes an already-crossed last close from two FUTURE confirmations",()=>{
  const ctx=context(115);
  const observed=buildV99ScenarioDistance(ctx,candidate(ctx,"ABOVE"));
  assert.equal(observed.status,"OBSERVED");
  assert.equal(observed.position,"ABOVE");
  assert.equal(observed.absoluteDifference,5);
  assert.equal(observed.beyondSelectedBoundary,true);
  assert.equal(observed.activation,"UNCONFIRMED");
  const equalCtx=context(110);
  const at=buildV99ScenarioDistance(equalCtx,candidate(equalCtx,"ABOVE"));
  assert.equal(at.position,"AT");
  assert.equal(at.absoluteDifference,0);
  assert.equal(at.beyondSelectedBoundary,false);
  assert.equal(at.activation,"UNCONFIRMED");
});

test("V99 refuses an unverified candle, instrument, timestamp, source, or scenario revision",()=>{
  const ctx=context(),bull=candidate(ctx,"ABOVE");
  const cases=[
    [context(100,{symbol:"ETH"}),bull],
    [context(100,{interval:"5m"}),bull],
    [{...ctx,result:{...ctx.result,status:"STALE"}},bull],
    [{...ctx,result:{...ctx.result,latestPrice:99}},bull],
    [{...ctx,result:{...ctx.result,lastCloseTime:asOf-1}},bull],
    [{...ctx,result:{...ctx.result,rows:[]}},bull],
    [{...ctx,objects:[support,{...resistance,source:"UNKNOWN"}]},bull],
    [{...ctx,objects:[support,{...resistance,confirmedAt:asOf+span}]},bull],
    [ctx,{...bull,contextKey:"foreign"}],
    [ctx,{...bull,trigger:111}],
    [ctx,{...bull,direction:null}],
  ];
  for(const [snapshot,scenario] of cases){
    assert.deepEqual(buildV99ScenarioDistance(snapshot,scenario),
      {status:"UNAVAILABLE",cause:"UNVERIFIED_SLICE"});
  }
});

test("V99 labels Replay as historical, not a current quote",()=>{
  const ctx={...context(),replaying:true};
  const scenario=candidate(ctx,"ABOVE");
  const observed=buildV99ScenarioDistance(ctx,scenario);
  assert.equal(observed.status,"OBSERVED");
  assert.equal(observed.historical,true);
  assert.equal(observed.activation,"UNCONFIRMED");
});

test("V99 is integrated into the original chart focus, responsive and transparent",()=>{
  const component=read("src/components/charts/veto-charts-v97-scenario-focus.tsx");
  const css=read("src/components/charts/veto-charts-v99-scenario-distance.css");
  const terminal=read("src/components/charts/veto-charts-experience.tsx");
  assert.match(component,/VETO \/ SCENARIO FOCUS · V101/);
  assert.match(component,/buildV99ScenarioDistance\(context, scenario\)/);
  assert.match(component,/distance.status === "OBSERVED"/);
  assert.match(component,/distance.lastClosedPrice/);
  assert.match(component,/distance.absoluteDifference/);
  assert.match(component,/distance.percentFromBoundary.toFixed\(2\)/);
  assert.match(component,/distance.beyondSelectedBoundary/);
  assert.match(component,/не подтверждает два будущих закрытия/);
  assert.match(component,/не текущая котировка и не сигнал сделки/);
  assert.match(component,/new Date\(distance.lastCloseTime\)/);
  assert.match(terminal,/import "\.\/veto-charts-v99-scenario-distance.css"/);
  assert.match(css,/--v97-red/);
  assert.match(css,/@media\(max-width:700px\)/);
  assert.match(css,/@media\(max-width:360px\)/);
  assert.match(css,/data-v99-replay="historical"/);
  assert.doesNotMatch(component,/placeOrder|forecastProfit|profitGuarantee/);
});
