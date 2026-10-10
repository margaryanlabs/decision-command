import assert from "node:assert/strict";
import test from "node:test";
import {
  createPaperReplay,syntheticReplayBars,queueReplayIntent,advanceReplay,advanceMany,
  paperEquity,replayMetrics,replaySignal,replayPerformanceSeries,
} from "../src/domain/education/paper-replay.ts";

const series=syntheticReplayBars();
test("synthetic replay bars are deterministic and strictly chronological",()=>{
  assert.deepEqual(series,syntheticReplayBars());
  assert.equal(series.length,280);
  assert.ok(series.every((b,i)=>b.close>0&&(i===0||b.time>series[i-1].time)));
});
test("historical replay enforces capital, chronological closes and cost bounds",()=>{
  assert.throws(()=>createPaperReplay(series,99,"x"),/capital/i);
  assert.throws(()=>createPaperReplay(series,1_000_001,"x"),/capital/i);
  assert.throws(()=>createPaperReplay(series.slice(0,15),100,"x"),/64/);
  assert.throws(()=>createPaperReplay([...series.slice(0,42),series[41],...series.slice(43)],100,"x"),/Invalid bar/);
  assert.throws(()=>createPaperReplay(series,100,"x",{feeBps:-1}),/cost/);
});
test("manual intent is created before price is revealed and fills at the next close with costs",()=>{
  let s=createPaperReplay(series,100,"SYNTHETIC");
  const originalIndex=s.pointer;
  const nextPrice=series[originalIndex+1].close;
  s=queueReplayIntent(s,"BUY",1);
  assert.equal(s.pointer,originalIndex);
  assert.equal(s.quantity,0);
  assert.equal(s.fills.length,0);
  s=advanceReplay(s);
  assert.equal(s.pointer,originalIndex+1);
  assert.equal(s.pending,null);
  assert.equal(s.fills.length,1);
  const f=s.fills[0];
  assert.equal(f.provenance,"MANUAL");
  assert.equal(f.side,"BUY");
  assert.ok(f.price>nextPrice);
  assert.ok(f.feeUsd>0);
  assert.equal(s.cashUsd,0);
  assert.ok(paperEquity(s)<100);
  s=queueReplayIntent(s,"SELL",1);
  s=advanceReplay(s);
  assert.equal(s.quantity,0);
  assert.equal(s.basisUsd,0);
  assert.ok(s.cashUsd>0);
  assert.equal(s.fills[1].side,"SELL");
  assert.equal(s.realizedUsd,s.cashUsd-100);
  assert.ok(s.feesUsd>0);
});
test("partial exits conserve basis, and repeated sells cannot exceed virtual quantity",()=>{
  let s=createPaperReplay(series,1000,"SYNTHETIC");
  s=advanceReplay(queueReplayIntent(s,"BUY",1));
  const startQty=s.quantity,startBasis=s.basisUsd;
  s=advanceReplay(queueReplayIntent(s,"SELL",.25));
  assert.ok(Math.abs(s.quantity-.75*startQty)<1e-8);
  assert.ok(Math.abs(s.basisUsd-.75*startBasis)<1e-8);
  assert.throws(()=>queueReplayIntent(queueReplayIntent(s,"SELL"),"SELL"),/pending/i);
});
test("rule decisions use only available closes, not future observations",()=>{
  const a=createPaperReplay(series,100,"SYNTHETIC",{strategy:"sma"});
  const manipulated=[...series];
  for(let i=a.pointer+1;i<manipulated.length;i++)manipulated[i]={...manipulated[i],close:manipulated[i].close*100};
  const b=createPaperReplay(manipulated,100,"TEST",{strategy:"sma"});
  assert.deepEqual(replaySignal(a),replaySignal(b));
});
test("accelerated automated strategy has bounded step counts and no live authority",()=>{
  let s=createPaperReplay(series,1000,"SYNTHETIC",{strategy:"breakout"});
  assert.throws(()=>advanceMany(s,251),/batch/i);
  s=advanceMany(s,250,true);
  assert.equal(s.pointer,series.length-1);
  assert.equal(s.curve.length,series.length-s.startIndex);
  assert.ok(s.fills.every(x=>x.provenance==="RULE"));
  const m=replayMetrics(s);
  assert.ok(Number.isFinite(m.netPct));
  assert.ok(Number.isFinite(m.drawdownPct));
  assert.ok(m.drawdownPct>=0);
  assert.equal(advanceReplay(s),s);
});

test("manual lab chart series reveals only past equity and aligned gross benchmark",()=>{
  let a=createPaperReplay(series,100,"SYNTHETIC");
  assert.equal(replayPerformanceSeries(a).length,1);
  assert.equal(replayPerformanceSeries(a)[0].netReturnPct,0);
  a=advanceReplay(queueReplayIntent(a,"BUY",1));
  const chart=replayPerformanceSeries(a);
  assert.equal(chart.length,2);
  assert.equal(chart.at(-1).time,series[a.pointer].time);
  assert.ok(Math.abs(chart.at(-1).netReturnPct - replayMetrics(a).netPct)<1e-10);
  assert.ok(Math.abs(chart.at(-1).grossBenchmarkPct - 100*(series[a.pointer].close/series[a.startIndex].close-1))<1e-10);
  assert.ok(chart.every(p=>p.drawdownPct<=1e-9&&p.benchmarkDrawdownPct<=1e-9));
  const changed=series.map((x,i)=>i>a.pointer?{...x,close:x.close*2}:x);
  let b=createPaperReplay(changed,100,"SYNTHETIC");
  b=advanceReplay(queueReplayIntent(b,"BUY",1));
  assert.deepEqual(replayPerformanceSeries(a),replayPerformanceSeries(b));
});
test("manual lab chart refuses histories with fabricated future observations",()=>{
  let a=advanceReplay(createPaperReplay(series,100,"SYNTHETIC"));
  a.curve.push({time:series[a.pointer+1].time,equityUsd:100000});
  assert.throws(()=>replayPerformanceSeries(a),/misaligned/);
});
