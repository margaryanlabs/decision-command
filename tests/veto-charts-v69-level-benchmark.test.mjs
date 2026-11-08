import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  LEVEL_BENCHMARK_HORIZON, LEVEL_BENCHMARK_STEP,
  LEVEL_BENCHMARK_VERSION, benchmarkClosedCandleLevels, classifyLevelOutcome,
} from "../src/domain/veto-charts-v69-level-benchmark.ts";

const raw = JSON.parse(readFileSync(
  new URL("./fixtures/charts-hyperliquid-btc-4h.json",import.meta.url),"utf8"));
const SPAN=14_400_000;
const bars = raw.map((r,i)=>{
  assert.equal(r.s,"BTC","fixture should not mix symbols");
  assert.equal(r.i,"4h","fixture should not mix timeframes");
  return {
    openTime:r.t,closeTime:r.T,
    open:Number(r.o),high:Number(r.h),low:Number(r.l),close:Number(r.c),
    volume:Number(r.v),trades:r.n,
  };
});
const future=(x, n=LEVEL_BENCHMARK_HORIZON)=>Array.from({length:n},(_,i)=>({
  openTime:i*SPAN,closeTime:(i+1)*SPAN-1,
  open:x.open??104,high:x.high,low:x.low,close:x.close,volume:10,trades:3,
}));
const stableRecords=(report,cut)=>report.observations
  .filter(o=>o.originCloseTime<cut)
  .map(({originCloseTime,observedAsOf,level,closeAtOrigin,barrier,side,split,method})=>
    ({originCloseTime,observedAsOf,level,closeAtOrigin,barrier,side,split,method}));

test("outcome definitions use touch only after origin and subsequent CLOSED price",()=>{
  assert.equal(classifyLevelOutcome(future({high:102,low:99,close:103}),"support",100,4).outcome,"REACTED");
  assert.equal(classifyLevelOutcome(future({high:101,low:96,close:97}),"support",100,4).outcome,"BROKEN");
  assert.equal(classifyLevelOutcome(future({high:101,low:99,close:100}),"support",100,4).outcome,"UNRESOLVED");
  assert.equal(classifyLevelOutcome(future({high:110,low:104,close:107}),"support",100,4).outcome,"NOT_TOUCHED");
  assert.equal(classifyLevelOutcome(future({high:99,low:92,close:96}),"support",100,4).outcome,"GAPPED_PAST");
  assert.equal(classifyLevelOutcome(future({high:101,low:99,close:97}),"resistance",100,4).outcome,"REACTED");
  assert.equal(classifyLevelOutcome(future({high:104,low:99,close:104}),"resistance",100,4).outcome,"BROKEN");
  assert.equal(classifyLevelOutcome(future({high:102,low:101,close:102}),"resistance",100,4).outcome,"GAPPED_PAST");
  assert.equal(classifyLevelOutcome(future({high:102,low:99,close:101}),"support",100,-4).outcome,"UNRESOLVED");
});
test("historical BTC closed OHLCV yields deterministic paired reconstruction, not fictional live predictions",()=>{
  assert.equal(bars.length,241);
  assert.ok(bars.every((bar,i)=>bar.closeTime===bar.openTime+SPAN-1 &&
    (i===0||bar.openTime===bars[i-1].closeTime+1)));
  const a=benchmarkClosedCandleLevels(bars,"4h");
  const b=benchmarkClosedCandleLevels(bars,"4h");
  assert.deepEqual(a,b);
  assert.equal(a.version,LEVEL_BENCHMARK_VERSION);
  assert.equal(a.provenance,"RECONSTRUCTED_FROM_RECORDED_OHLCV");
  assert.equal(a.forwardPrediction,false);
  assert.equal(a.tradingAuthorized,false);
  assert.equal(a.bars,bars.length);
  assert.ok(a.holdoutFrom>bars[0].closeTime);
  assert.ok(a.pairedOriginSides>0,"fixture must contain confirmable levels");
  assert.equal(a.observations.length,a.pairedOriginSides*3);
  for(const split of [a.train,a.holdout]){
    assert.equal(split.VETO.trials,split.ROLLING20.trials);
    assert.equal(split.VETO.trials,split.PLACEBO.trials);
    for(const method of ["VETO","ROLLING20","PLACEBO"]){
      const x=split[method];
      assert.equal(x.trials,x.touched+x.notTouched+x.gappedPast);
      assert.equal(x.touched,x.reacted+x.broken+x.unresolved);
      assert.ok(x.reactionRateGivenTouch===null ||
        (x.reactionRateGivenTouch>=0 && x.reactionRateGivenTouch<=1));
    }
  }
  for(const row of a.observations){
    assert.equal(row.horizonBars,LEVEL_BENCHMARK_HORIZON);
    assert.equal(row.observedAsOf,row.originCloseTime+1);
    assert.ok(row.level>0&&Number.isFinite(row.level)&&row.barrier>0);
    assert.ok(row.firstTouchCloseTime===null || row.firstTouchCloseTime>row.originCloseTime);
    assert.ok(row.outcomeCloseTime===null || row.outcomeCloseTime>row.originCloseTime);
    if(row.split==="TRAIN")assert.ok(row.originCloseTime<a.holdoutFrom);
    if(row.split==="HOLDOUT")assert.ok(row.originCloseTime>=a.holdoutFrom);
  }
});
test("future tail edits cannot change previously reconstructed source levels",()=>{
  const old=benchmarkClosedCandleLevels(bars,"4h");
  const cut=210;
  const changed=bars.map((c,i)=>i<cut?{...c}:{
    ...c,close:c.high*1.03,high:c.high*1.04,
  });
  const next=benchmarkClosedCandleLevels(changed,"4h");
  assert.notEqual(next.status,"WITHHELD");
  assert.deepEqual(stableRecords(old,bars[cut].closeTime),stableRecords(next,bars[cut].closeTime));
  // A future move may change outcome labels; it can never rewrite a prior
  // level, as-of receipt, origin ATR or split assignment.
});
test("any gap, duplicate, conflicting, malformed or out-of-order source fails closed",()=>{
  const bad=[
    [...bars.slice(0,190),...bars.slice(191)],
    [bars[0],...bars],
    [...bars].reverse(),
    [...bars.slice(0,220),{...bars[220],low:bars[220].high+5},...bars.slice(221)],
    [...bars.slice(0,220),{...bars[220],close:Infinity},...bars.slice(221)],
    [],
  ];
  for(const rows of bad){
    const result=benchmarkClosedCandleLevels(rows,"4h");
    assert.equal(result.status,"WITHHELD");
    assert.equal(result.observations.length,0);
  }
  assert.equal(benchmarkClosedCandleLevels(bars,"unknown").status,"WITHHELD");
  assert.equal(benchmarkClosedCandleLevels(bars,"1h").status,"WITHHELD",
    "do not re-label 4h market history as 1h");
});
test("review release keeps historical benchmark isolated from decision authority and Supabase",()=>{
  const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
  const benchmark=read("src/domain/veto-charts-v69-level-benchmark.ts");
  assert.match(benchmark,/analyzeAutoChart\(prefix,interval,current\.closeTime\+1\)/);
  assert.match(benchmark,/const next=rows\.slice\(origin\+1,origin\+1\+LEVEL_BENCHMARK_HORIZON\)/);
  assert.match(benchmark,/origin \+ LEVEL_BENCHMARK_HORIZON < trainCut/);
  assert.match(benchmark,/tradingAuthorized: false/);
  assert.doesNotMatch(benchmark,/supabase|placeOrder|submitOrder|createSignal|BUY_ENTRY/);
  assert.equal(LEVEL_BENCHMARK_STEP,4);
});
