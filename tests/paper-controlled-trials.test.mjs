import assert from "node:assert/strict";
import {test} from "node:test";
import {planPaperTrials} from "../src/domain/paper-controlled-trials.ts";
import {matchedPaperWindow} from "../src/domain/paper-strategy-comparison.ts";

const now=Date.parse("2026-10-14T14:00:00Z");
const mark=(i,equity)=>({slot:new Date(now-40*60_000+i*60_000).toISOString(),
 equity_usd:equity,price:80000,decision:"WAIT",reason:"NO_SIGNAL"});
const run=(id,strategy,opts={})=>({id,symbol:"BTC",strategy,status:"RUNNING",
  initial:1000,equity:1000,high_water:1000,
  last_tick:new Date(now-20_000).toISOString(),
  marks:Array.from({length:40},(_,i)=>mark(i,1000+i*.1)),
  fills:[],...opts,
});
test("plan has one explicitly preserved active baseline and two non-mutating choices",()=>{
 const p=planPaperTrials([run("a","MOMENTUM")],"a",now);
 assert.equal(p.activeCount,1);
 assert.equal(p.initial,1000);
 assert.deepEqual(p.plans.map(x=>x.status),["BASELINE","AVAILABLE","AVAILABLE"]);
 assert.ok(p.plans.filter(x=>x.allowed).every(x=>x.initial===1000));
});
test("same-asset existing running and paused experiments cannot be duplicated or reset",()=>{
 const p=planPaperTrials([run("a","MOMENTUM"),run("b","MEAN_REVERSION"),
 run("c","BREAKOUT",{status:"PAUSED"})],"a",now);
 assert.deepEqual(p.plans.map(x=>x.status),["BASELINE","RUNNING","RESUME"]);
 assert.equal(p.plans[2].runId,"c");
 assert.equal(p.plans[2].allowed,true);
 const mismatched=planPaperTrials([run("a","MOMENTUM"),run("b","BREAKOUT",{status:"PAUSED",initial:10000})],"a",now);
 assert.equal(mismatched.plans[2].status,"MISMATCHED_CAPITAL");
 assert.equal(mismatched.plans[2].allowed,false);
});
test("max capacity, stale markets, halted runs, and invalid baselines block activation",()=>{
 const full=planPaperTrials([
  run("a","MOMENTUM"),run("b","BREAKOUT"),
  run("other","MEAN_REVERSION",{symbol:"ETH"}),
 ],"a",now);
 assert.equal(full.plans[1].status,"MAX_ACTIVE");
 const stale=planPaperTrials([run("a","MOMENTUM",{last_tick:new Date(now-600000).toISOString()})],"a",now);
 assert.equal(stale.plans[1].status,"NO_FRESH_BASELINE");
 assert.equal(stale.plans[1].allowed,false);
 const halted=planPaperTrials([run("a","MOMENTUM"),run("c","BREAKOUT",{status:"HALTED"})],"a",now);
 assert.equal(halted.plans[2].status,"HALTED");
 assert.equal(halted.plans[2].allowed,false);
 assert.equal(planPaperTrials([], "",now).plans[0].status,"NO_BASELINE");
 assert.equal(planPaperTrials([run("a","MOMENTUM",{initial:1234})],"a",now).plans[0].allowed,false);
});
test("compare the shared window, not the starts or all-time returns",()=>{
 const a=run("a","MOMENTUM");
 const b=run("b","BREAKOUT",{marks:Array.from({length:30},(_,i)=>mark(i+10,950+(i+10)*.2))});
 const r=matchedPaperWindow([a,b]);
 assert.equal(r.eligible,true);
 assert.equal(r.commonMinutes,30);
 assert.equal(r.readouts.length,2);
 assert.equal(r.firstAt,Date.parse(a.marks[10].slot));
 assert.ok(r.readouts[0].commonReturnPct>0);
 assert.ok(r.readouts[1].commonReturnPct>0);
});
test("short or absent shared interval must not claim comparable strategy performance",()=>{
 const a=run("a","MOMENTUM");
 const b=run("b","BREAKOUT",{marks:Array.from({length:20},(_,i)=>mark(i+20,1000+i))});
 const s=matchedPaperWindow([a,b]);
 assert.equal(s.eligible,false);
 assert.equal(s.reason,"NEED_30_SHARED_MINUTES");
 assert.equal(s.readouts.length,0);
 assert.equal(matchedPaperWindow([a]).reason,"NEED_MULTIPLE_RUNS");
 const offset=run("z","BREAKOUT",{marks:Array.from({length:40},(_,i)=>mark(i+90,990+i))});
 assert.equal(matchedPaperWindow([a,offset]).reason,"NEED_SHARED_MARKS");
});
