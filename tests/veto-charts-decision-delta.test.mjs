import assert from "node:assert/strict";
import test from "node:test";
import { computeDecisionDelta, matchDeltaLevels } from "../src/domain/veto-charts-decision-delta.ts";
const BASE = 1_780_000_000_000, SPAN = 3_600_000;
function candles(count=200){
  let last = 110;
  return Array.from({length:count},(_,i)=>{
    const open=last, move=Math.sin(i*.38)*2 + Math.cos(i*.13)*1.5 + (i>115?-.16:.12);
    last=Math.max(12,open+move);
    return {openTime:BASE+i*SPAN,closeTime:BASE+(i+1)*SPAN-1,
      open, high:Math.max(open,last)+1,low:Math.min(open,last)-1,
      close:last,volume:100+i,trades:50};
  });
}
const asOf=rows=>rows.at(-1).closeTime+1;
const lvl=(kind,price,touches=2,lastTime=100)=>({kind,price,touches,lastTime,firstTime:30,source:"confirmed_pivots"});

test("delta reconstructs a genuinely earlier analysis, not last analysis with older timestamp",()=>{
  const bars=candles();
  const delta=computeDecisionDelta(bars,"1h",asOf(bars),24);
  assert.equal(delta.status,"READY");
  assert.equal(delta.before.rows.length,176);
  assert.equal(delta.after.rows.length,200);
  assert.equal(delta.earlierTime,bars[175].closeTime);
  assert.equal(delta.currentTime,bars[199].closeTime);
  assert.equal(delta.before.latestPrice,bars[175].close);
  assert.equal(delta.after.latestPrice,bars[199].close);
  assert.ok(Number.isFinite(delta.change.pricePct));
});

test("future candles cannot affect a historical delta ending at the same historical cutoff",()=>{
  const bars=candles();
  const baseline=computeDecisionDelta(bars.slice(0,172),"1h",bars[171].closeTime+1,24);
  const modified=bars.map((c,i)=>i>=172?{...c,open:600,high:610,low:590,close:605}:c);
  const again=computeDecisionDelta(modified,"1h",bars[171].closeTime+1,24);
  assert.equal(baseline.status,"READY");
  assert.deepEqual(again,baseline);
});

test("future mutation after the earlier cutoff cannot rewrite reconstructed previous state",()=>{
  const bars=candles();
  const first=computeDecisionDelta(bars,"1h",asOf(bars),30);
  const mutated=bars.map((c,i)=>i>=170?{...c,open:220,high:240,low:215,close:230}:c);
  const second=computeDecisionDelta(mutated,"1h",asOf(bars),30);
  assert.equal(first.status,"READY");
  assert.equal(second.status,"READY");
  assert.deepEqual(first.before,second.before);
});

test("stale, invalid offsets and insufficient input abstain",()=>{
  const bars=candles();
  assert.equal(computeDecisionDelta(bars,"1h",asOf(bars)+10*SPAN,24).status,"STALE");
  for(const offset of [-1,0,1.1,121,Number.NaN]){
    const d=computeDecisionDelta(bars,"1h",asOf(bars),offset);
    assert.equal(d.status,"INSUFFICIENT");
    assert.equal(d.before,null);
  }
  assert.equal(computeDecisionDelta(bars.slice(0,70),"1h",asOf(bars.slice(0,70)),24).status,"INSUFFICIENT");
});

test("matching distinguishes truly new/not-detected levels from matched updated levels",()=>{
  const old=[lvl("support",100,2),lvl("resistance",120,3)];
  const recent=[lvl("support",100.2,3,115),lvl("resistance",140,1)];
  const result=matchDeltaLevels(old,recent,2,105);
  assert.equal(result.filter(x=>x.kind==="UPDATED").length,1);
  assert.equal(result.filter(x=>x.kind==="ADDED").length,1);
  assert.equal(result.filter(x=>x.kind==="NO_LONGER_DETECTED").length,1);
  const changed=result.find(x=>x.kind==="UPDATED");
  assert.equal(changed.touchChange,1);
  assert.equal(changed.before.price,100);
  assert.equal(changed.after.price,100.2);
});
test("the same level on opposite sides is never incorrectly paired",()=>{
  const old=[lvl("support",100)];
  const now=[lvl("resistance",100)];
  const result=matchDeltaLevels(old,now,4,105);
  assert.equal(result.length,2);
  assert.deepEqual(result.map(v=>v.kind).sort(),["ADDED","NO_LONGER_DETECTED"]);
});

test("reported snapshots never contain future unfinished candles",()=>{
  const bars=candles();
  const cutoff=bars[179].closeTime+1;
  const d=computeDecisionDelta(bars,"1h",cutoff,24);
  assert.equal(d.status,"READY");
  assert.equal(d.after.rows.length,180);
  assert.equal(d.before.rows.length,156);
  assert.ok(d.after.rows.every(v=>v.closeTime<=cutoff));
});
