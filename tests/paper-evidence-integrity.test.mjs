import assert from "node:assert/strict";
import {test} from "node:test";
import {readFileSync} from "node:fs";
import {diagnosePaperEvidence,paperPassiveReference} from "../src/domain/paper-evidence-integrity.ts";
import {sharedPaperEquitySeries,matchedPaperWindow} from "../src/domain/paper-strategy-comparison.ts";

const NOW=Date.parse("2026-10-14T14:00:00Z");
const mark=(i,price=100,equity=1000)=>({
 slot:new Date(NOW-39*60000+i*60000).toISOString(),
 equity_usd:equity,price,decision:"WAIT",reason:"NO_CONFIRMED_EDGE",
});
const run=(id,marks=Array.from({length:40},(_,i)=>mark(i)),options={})=>({
 id,symbol:"BTC",strategy:"MOMENTUM",status:"RUNNING",
 initial:1000,equity:1000,high_water:1000,
 last_tick:new Date(NOW-10_000).toISOString(),
 fills:[],marks,...options,
});
test("source integrity only counts valid observed minute slots, never fills a gap",()=>{
 const good=diagnosePaperEvidence(run("a"),NOW);
 assert.equal(good.status,"OBSERVED");
 assert.equal(good.observedMinutes,40);
 assert.equal(good.coveragePct,100);
 assert.equal(good.missingMinutes,0);
 assert.equal(good.latestMarkFresh,true);
 assert.equal(good.sampleCapped,false);
 const gap=run("b",[...run("a").marks].filter((_,i)=>i!==20));
 const diag=diagnosePaperEvidence(gap,NOW);
 assert.equal(diag.status,"GAPPED_WINDOW");
 assert.equal(diag.observedMinutes,39);
 assert.equal(diag.missingMinutes,1);
 assert.ok(diag.coveragePct<100);
});
test("malformed and duplicate marks fail closed instead of making a cleaner report",()=>{
 const data=run("a");
 const duplicate=run("b",[...data.marks,data.marks[15]]);
 const q=diagnosePaperEvidence(duplicate,NOW);
 assert.equal(q.status,"INVALID_MARKS");
 assert.equal(q.duplicateMinutes,1);
 assert.equal(paperPassiveReference(duplicate,NOW),null);
 const corrupt=run("c",[...data.marks.slice(0,39),{...data.marks[39],equity_usd:NaN}]);
 assert.equal(diagnosePaperEvidence(corrupt,NOW).invalidMarks,1);
 assert.equal(paperPassiveReference(corrupt,NOW),null);
 const future=run("d",[...data.marks,{...data.marks[0],slot:new Date(NOW+60000).toISOString()}]);
 assert.equal(paperPassiveReference(future,NOW),null);
});
test("inactivity and source lag are explicit rather than a healthy LIVE label",()=>{
 assert.equal(diagnosePaperEvidence(run("a",undefined,{last_tick:new Date(NOW-15*60000).toISOString()}),NOW).status,"STALE_RUNNING");
 const paused=diagnosePaperEvidence(run("a",undefined,{status:"PAUSED"}),NOW);
 assert.equal(paused.status,"INACTIVE_HISTORY");
 assert.equal(diagnosePaperEvidence(run("a",undefined,{last_tick:new Date(NOW-10000).toISOString(),
 marks:Array.from({length:40},(_,i)=>mark(i-4))}),NOW).status,"SOURCE_LAG");
});
test("passive cost model uses 19% allocated, buy and close costs on observed prices",()=>{
 const benchmark=paperPassiveReference(run("a"),NOW);
 assert.ok(benchmark);
 assert.equal(benchmark.minutes,40);
 assert.equal(benchmark.allocationPct,19);
 assert.equal(benchmark.roundTripFeeBps,20);
 assert.equal(benchmark.roundTripSlipBps,10);
 assert.equal(benchmark.agentReturnPct,0);
 assert.ok(benchmark.passiveReturnPct<0);
 assert.ok(Math.abs(benchmark.passiveReturnPct+.056966)<.001);
 assert.equal(benchmark.rows[0].agent,0);
 assert.ok(benchmark.relativePctPoints>0);
});
test("10% BTC price rise gives 19% weighted passive appreciation (minus modeled costs)",()=>{
 const priceRamp=Array.from({length:40},(_,i)=>mark(i,100+(i/39)*10,1000));
 const ref=paperPassiveReference(run("a",priceRamp),NOW);
 assert.ok(ref);
 assert.equal(ref.agentReturnPct,0);
 assert.ok(ref.passiveReturnPct>1.80);
 assert.ok(ref.passiveReturnPct<1.9);
 assert.ok(ref.relativePctPoints<-1.8);
});
test("no benchmark on recent gaps, short samples or off-minute timestamps",()=>{
 assert.equal(paperPassiveReference(run("a",Array.from({length:29},(_,i)=>mark(i))),NOW),null);
 const marks=run("a").marks.map((m,i)=>i===20?{...m,slot:new Date(Date.parse(m.slot)+1000).toISOString()}:m);
 assert.equal(paperPassiveReference(run("a",marks),NOW),null);
 const gap=run("a").marks.filter((_,i)=>i!==18);
 assert.equal(paperPassiveReference(run("a",gap),NOW),null);
});
test("the selected 240-point equity series is normalized at its own first point, not old history",()=>{
 const src=Array.from({length:300},(_,i)=>({...mark(i),slot:new Date(NOW-299*60000+i*60000).toISOString(),
  equity_usd:1000+i}));
 const other=src.map(m=>({...m,equity_usd:m.equity_usd*2}));
 const series=sharedPaperEquitySeries([run("a",src),run("b",other)]);
 assert.equal(series.length,240);
 assert.equal(series[0].a,0);
 assert.equal(series[0].b,0);
 assert.ok(series.at(-1).a>0);
});
test("conflicting duplicate equity marks, invalid times and duplicate run IDs suppress research scores",()=>{
 const base=run("a");
 const conflict=run("b",[...base.marks,{...base.marks[10],equity_usd:12345}]);
 assert.deepEqual(sharedPaperEquitySeries([base,conflict]),[]);
 assert.equal(matchedPaperWindow([base,conflict]).eligible,false);
 assert.deepEqual(sharedPaperEquitySeries([base,{...base}]),[]);
 const wrong=run("b",base.marks.map((m,i)=>i===2?{...m,slot:"no-time"}:m));
 assert.deepEqual(sharedPaperEquitySeries([base,wrong]),[]);
});
test("existing black/white Arena actually renders source quality and passive observations without exchanges",()=>{
 const component=readFileSync(new URL("../src/components/agent/paper-strategy-arena.tsx",import.meta.url),"utf8");
 assert.match(component,/veto-paper-evidence-truth/);
 assert.match(component,/diagnosePaperEvidence/);
 assert.match(component,/paperPassiveReference/);
 assert.match(component,/MARKET BASELINE/);
 assert.doesNotMatch(component,/apiSecret|createOrder\(|privateKey/);
});
