import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {evaluatePaperValidation} from "../src/domain/paper-validation-verdict.ts";

const NOW=Date.parse("2026-10-15T14:00:00Z");
const first=NOW-10*86_400_000;
const fixture=(pnl=Array(30).fill(3),changes={})=>{
  const trades=pnl.map((netUsd,i)=>{
    const closeAt=first+i*7*60*60_000;
    return {id:"CLOSE-"+i,openAt:closeAt-60_000*30,closeAt,
      entryGrossUsd:100,entryFeeUsd:.10,exitGrossUsd:101,feesUsd:.201,
      netUsd,returnPct:netUsd/100.1*100,holdingMinutes:30,
      entryReason:"RECORDED_BUY",exitReason:"RECORDED_CLOSE"};
  });
  const cut=pnl.length>=30?Math.floor(pnl.length*.7):null;
  const stats={count:trades.length,sumUsd:pnl.reduce((a,b)=>a+b,0),
    meanReturnPct:pnl.length?pnl.reduce((a,b)=>a+b,0)/pnl.length/100.1*100:null};
  return {runId:"private-run",status:"RUNNING",symbol:"BTC",strategy:"MOMENTUM",
    trades,stats,validationEligible:cut!==null,
    early:cut!==null?{sumUsd:pnl.slice(0,cut).reduce((a,b)=>a+b,0)}:null,
    later:cut!==null?{sumUsd:pnl.slice(cut).reduce((a,b)=>a+b,0)}:null,
    quality:{sourceFills:pnl.length*2,matched:pnl.length,rejected:0,
      truncated:false,openPositions:0,earliest:trades[0]?.closeAt??null,
      latest:trades.at(-1)?.closeAt??null},
    ...changes};
};

test("not even best-case data is independent proof or live capital authority",()=>{
 const verdict=evaluatePaperValidation(fixture(),NOW);
 assert.equal(verdict.verdict,"DESCRIPTIVE_ONLY");
 assert.equal(verdict.eligibleForRealCapital,false);
 assert.equal(verdict.hasIndependentProof,false);
 assert.equal(verdict.gates.find(g=>g.id==="PROSPECTIVE_PROOF").state,"PENDING");
 assert.equal(verdict.gates.filter(g=>g.state==="PASS").length,6);
 assert.equal(verdict.closedCount,30);
 assert.ok(verdict.uniqueCloseDays>=7);
 assert.ok(verdict.spanDays>=7);
 assert.ok(verdict.breakEvenExtraBpsPerLeg>100);
 assert.ok(verdict.extra30BpsNetUsd>0);
});

test("no fills and tiny two-account snapshots stay in research mode",()=>{
 const none=evaluatePaperValidation(fixture([]),NOW);
 assert.equal(none.verdict,"NO_TRADES");
 assert.equal(none.netUsd,null);
 assert.equal(none.extra30BpsNetUsd,null);
 assert.equal(none.breakEvenExtraBpsPerLeg,null);
 assert.equal(none.gates.find(g=>g.id==="TRADE_SAMPLE").state,"PENDING");
 const six=evaluatePaperValidation(fixture(Array(6).fill(-.6)),NOW);
 assert.equal(six.verdict,"EARLY_SAMPLE");
 assert.equal(six.gates.find(g=>g.id==="TRADE_SAMPLE").state,"PENDING");
 assert.equal(six.gates.find(g=>g.id==="NET_RESULT").state,"FAIL");
 assert.equal(six.breakEvenExtraBpsPerLeg,0);
});

test("ample but negative modeled outcomes flag negative, not a winning strategy",()=>{
 const r=evaluatePaperValidation(fixture(Array(30).fill(-3)),NOW);
 assert.equal(r.verdict,"NEGATIVE_PAPER");
 assert.equal(r.lossStreak,30);
 assert.equal(r.lossTradePct,100);
 assert.equal(r.breakEvenExtraBpsPerLeg,0);
});

test("ample positive baseline falls under execution stress",()=>{
 const r=evaluatePaperValidation(fixture(Array(30).fill(.1)),NOW);
 assert.equal(r.verdict,"COST_FRAGILE");
 assert.ok(r.netUsd>0);
 assert.ok(r.extra30BpsNetUsd<0);
 assert.ok(r.breakEvenExtraBpsPerLeg<30);
});

test("later-period losses are clearly shown even when aggregate remains positive",()=>{
 const values=[...Array(21).fill(10),...Array(9).fill(-1)];
 const r=evaluatePaperValidation(fixture(values),NOW);
 assert.equal(r.verdict,"LATER_PERIOD_WEAK");
 assert.equal(r.laterPeriodNetUsd,-9);
 assert.equal(r.lossStreak,9);
 assert.equal(r.gates.find(g=>g.id==="LATER_PERIOD").state,"FAIL");
 assert.equal(r.largestWinningTradeSharePct,100/21);
});

test("short calendar window is insufficient regardless of close count",()=>{
 const f=fixture();
 const short=fixture(undefined,{trades:f.trades.map((t,i)=>({
    ...t,openAt:first+i*60000,closeAt:first+(i+1)*60000,holdingMinutes:1,
  }))});
 const r=evaluatePaperValidation(short,NOW);
 assert.equal(r.verdict,"EARLY_SAMPLE");
 assert.equal(r.gates.find(g=>g.id==="TIME_COVERAGE").state,"PENDING");
 assert.equal(r.uniqueCloseDays,1);
});

test("discarded closes, capped history and tampered receipts fail integrity",()=>{
 const good=fixture();
 const truncated=evaluatePaperValidation(fixture(undefined,{
   quality:{...good.quality,sourceFills:100,truncated:true},
 }),NOW);
 assert.equal(truncated.verdict,"INTEGRITY_BLOCKED");
 assert.equal(truncated.gates[0].state,"FAIL");
 assert.equal(truncated.extra30BpsNetUsd,null);
 const rejected=evaluatePaperValidation(fixture(undefined,{
   quality:{...good.quality,rejected:1},
 }),NOW);
 assert.equal(rejected.verdict,"INTEGRITY_BLOCKED");
 const forged=evaluatePaperValidation(fixture(undefined,{
   trades:[{...good.trades[0],netUsd:5000},...good.trades.slice(1)],
 }),NOW);
 assert.equal(forged.verdict,"INTEGRITY_BLOCKED");
 const future=evaluatePaperValidation(fixture(undefined,{
   trades:[...good.trades.slice(0,29),
    {...good.trades[29],closeAt:NOW+86_400_000}],
 }),NOW);
 assert.equal(future.verdict,"INTEGRITY_BLOCKED");
});

test("Research tab contains validation panel and bars real-money certification",()=>{
 const panel=readFileSync(new URL("../src/components/agent/paper-validation-panel.tsx",import.meta.url),"utf8");
 const research=readFileSync(new URL("../src/components/agent/paper-research-lab.tsx",import.meta.url),"utf8");
 assert.match(panel,/NOT VALIDATED \/ PAPER ONLY/);
 assert.match(panel,/PROSPECTIVE_PROOF/);
 assert.match(panel,/Execution-cost sensitivity/);
 assert.match(research,/PaperValidationPanel cohort=\{main\}/);
 assert.doesNotMatch(panel,/\.rpc\(|fetch\(|\.insert\(|createOrder\(/);
});
