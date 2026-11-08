import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {
  candleCloseTimeIndex,nearestEligibleCandleZone,
} from "../src/domain/veto-charts-v78-render-index.ts";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const zone=(id,price,confirmedAt,anchors=[{time:confirmedAt}])=>({
  id,kind:"support_zone",price,confirmedAt,anchors,
});
const oldNearest=(objects,at,close)=>
  objects.filter(o=>o.kind.endsWith("zone")&&o.confirmedAt<=at&&
    o.anchors.every(a=>a.time<=at)&&Number.isFinite(o.price)&&o.price>0)
    .sort((a,b)=>Math.abs(a.price-close)-Math.abs(b.price-close)
      || a.confirmedAt-b.confirmedAt)[0];

test("one immutable candle index handles mouse pin and replay timestamps",()=>{
  const rows=[{closeTime:100},{closeTime:200},{closeTime:300}];
  const result=candleCloseTimeIndex(rows);
  assert.deepEqual([...result.entries()],[[100,0],[200,1],[300,2]]);
  assert.equal(result.get(250),undefined);
  assert.equal(result.get(300),2);
  assert.equal(rows.length,3);
});

test("nearest eligible historical zone never leaks future confirmations",()=>{
  const objects=[
    zone("future",101,500),
    zone("future-anchor",100.2,50,[{time:250}]),
    zone("past",102,150),
    zone("closer",98.5,160),
    zone("invalid",-100,100),
    {...zone("not-zone",100,50),kind:"structure_event"},
  ];
  assert.equal(nearestEligibleCandleZone(objects,200,100)?.id,"closer");
  assert.equal(nearestEligibleCandleZone(objects,100,100),undefined);
  assert.equal(nearestEligibleCandleZone(objects,NaN,100),undefined);
  assert.equal(nearestEligibleCandleZone(objects,200,NaN),undefined);
  assert.equal(nearestEligibleCandleZone(objects,200,0),undefined);
  assert.equal(nearestEligibleCandleZone([zone("malformed",99,NaN)],200,100),undefined);
});

test("linear selection matches legacy stable sort on equal distances and dates",()=>{
  const cases=[
    [zone("earlier",99,10),zone("later",101,20)],
    [zone("first",98,40),zone("second",102,40)],
    [zone("far",107,1),zone("near",102,99)],
    [zone("bad",0,20),zone("ok",101,21)],
  ];
  for(const objects of cases){
    assert.equal(nearestEligibleCandleZone(objects,100,100)?.id,
      oldNearest(objects,100,100)?.id);
  }
  // Deterministic pseudo-random fixtures; no future observations allowed.
  let seed=96397;
  const rand=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
  for(let run=0;run<80;run++){
    const objects=Array.from({length:120},(_,i)=>{
      const at=Math.floor(rand()*190);
      const price=Math.round((80+rand()*40)*100)/100;
      return {
        ...zone(String(i),price,at,[{time:Math.floor(rand()*240)}]),
        kind:rand()<.75?"support_zone":"structure_event",
      };
    });
    assert.equal(nearestEligibleCandleZone(objects,160,100)?.id,
      oldNearest(objects,160,100)?.id, "fixture "+run);
  }
});

test("renderer does not rebuild receipt indices or forensic context each hover",()=>{
  const code=read("src/components/charts/veto-charts-canvas.tsx");
  assert.match(code,/const candleIndex=useMemo\(\(\)=>candleCloseTimeIndex\(result\.rows\),\[result\.rows\]\)/);
  assert.doesNotMatch(code,/new Map\(result\.rows\.map\(/);
  assert.match(code,/candleIndex\.get\(pinnedCloseTime\)/);
  assert.match(code,/candleIndex\.get\(comparisonAnchorTime\)/);
  assert.match(code,/nearestEligibleCandleZone\(objects,candle\.closeTime,candle\.close\)/);
  assert.match(code,/const moveContext = useMemo/);
  assert.match(code,/const effortContext = useMemo/);
  assert.match(code,/const confirmedHere = useMemo/);
});
