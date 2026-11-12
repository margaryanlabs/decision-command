import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bankBReserveIncrease, whichIsHigher, lowerTailBelowInitial, bitcoinInputsCoverPayment } from "../src/lib/academy-five-practice-checks.ts";
import { calculateBalanceScenario } from "../src/domain/education/money-math.ts";
import { runSyntheticStrategyExperiment } from "../src/domain/education/strategy-math.ts";
import { simulateRiskPaths } from "../src/domain/education/monte-carlo-math.ts";
import { bitcoinUtxoExample } from "../src/domain/education/crypto-math.ts";
import { framingExperiment } from "../src/domain/education/behavior-math.ts";
const source = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("V147 Money: reserves change only in the computed interbank transfer example", () => {
  const loan=calculateBalanceScenario("loan_creation",1000);
  const transfer=calculateBalanceScenario("interbank_payment",1000);
  const repay=calculateBalanceScenario("principal_repayment",1000);
  assert.equal(bankBReserveIncrease(loan.bankB.reserves),"no");
  assert.equal(bankBReserveIncrease(transfer.bankB.reserves),"yes");
  assert.equal(bankBReserveIncrease(repay.bankB.reserves),"no");
  assert.equal(transfer.bankA.reserves,-1000);
  assert.equal(transfer.bankB.reserves,1000);
  assert.equal(bankBReserveIncrease(NaN),null);
  assert.equal(bankBReserveIncrease(Infinity),null);
});

test("V147 Strategy: compare actual synthetic OOS returns including negative and equal", () => {
  for(const regime of ["reversal","trend"]){
    const run=runSyntheticStrategyExperiment({feeBps:10,trainSharePct:60,regime});
    const a=run.holdout.gainPct,b=run.holdoutBaseline.gainPct;
    assert.ok(Number.isFinite(a)&&Number.isFinite(b));
    assert.equal(whichIsHigher(a,b),Math.abs(a-b)<1e-9?"equal":a>b?"first":"second");
  }
  assert.equal(whichIsHigher(-3,-10),"first");
  assert.equal(whichIsHigher(-12,-2),"second");
  assert.equal(whichIsHigher(0,0),"equal");
  assert.equal(whichIsHigher(NaN,1),null);
});

test("V147 Monte Carlo: lower-tail question derives from existing reproducible 400-path simulation", () => {
  const simulation=simulateRiskPaths({
    winProbabilityPct:55,stakePct:5,payoutMultiple:1,feeBpsOfEquity:10,tradeCount:100,seed:42
  },400);
  assert.equal(simulation.n,400);
  assert.equal(lowerTailBelowInitial(simulation.terminalP10Equity),
    simulation.terminalP10Equity<100?"yes":"no");
  assert.equal(lowerTailBelowInitial(100),"no");
  assert.equal(lowerTailBelowInitial(99.99),"yes");
  assert.equal(lowerTailBelowInitial(100.01),"no");
  assert.equal(lowerTailBelowInitial(-1),null);
  assert.equal(lowerTailBelowInitial(NaN),null);
  assert.equal(lowerTailBelowInitial(99,0),null);
});

test("V147 Crypto: Bitcoin UTXO arithmetic, including funding exactly and insufficient funding", () => {
  const normal=bitcoinUtxoExample({inputA:70000,inputB:50000,receiver:90000,fee:2000});
  const stress=bitcoinUtxoExample({inputA:70000,inputB:50000,receiver:130000,fee:2000});
  assert.equal(normal.valid,true);
  assert.equal(stress.valid,false);
  assert.equal(bitcoinInputsCoverPayment(normal.inputTotal,normal.receiver,normal.fee),"yes");
  assert.equal(bitcoinInputsCoverPayment(stress.inputTotal,stress.receiver,stress.fee),"no");
  assert.equal(bitcoinInputsCoverPayment(120000,118000,2000),"yes");
  assert.equal(bitcoinInputsCoverPayment(0,0,0),"no");
  assert.equal(bitcoinInputsCoverPayment(100,-1,3),null);
  assert.equal(bitcoinInputsCoverPayment(100,NaN,1),null);
});

test("V147 Behavior: framing variants preserve the same expected and sure final wealth", () => {
  const gain=framingExperiment("gain"),loss=framingExperiment("loss");
  for(const example of [gain,loss]){
    assert.equal(whichIsHigher(example.sureFinalWealth,example.lotteryExpectedWealth),"equal");
  }
  assert.equal(gain.sureFinalWealth,loss.sureFinalWealth);
  assert.equal(gain.lotteryExpectedWealth,loss.lotteryExpectedWealth);
  assert.equal(whichIsHigher(250,150),"first");
  assert.equal(whichIsHigher(150,250),"second");
});

test("V147 all five practices use real simulation outputs, reset on changed calculations, and keep safety labels",()=>{
  const guide=source("src/components/academy/academy-five-practice-cards.tsx");
  const bindings=[
    ["money","AcademyMoneyPractice","data.bankB.reserves","setScenario(\"interbank_payment\")"],
    ["strategy","AcademyStrategyPractice","r.holdoutBaseline.gainPct","setRegime"],
    ["monte-carlo","AcademyMontePractice","r.terminalP10Equity","stakePct:25"],
    ["crypto","AcademyBitcoinPractice","b.inputTotal","receiver:130000"],
    ["behavior","AcademyBehaviorPractice","dataFrame.lotteryExpectedWealth","switchFrame"]
  ];
  for(const [lab,component,value,action] of bindings){
    const code=source("src/components/academy/"+lab+"-lab.tsx");
    assert.ok(code.includes("<"+component+" key="),lab+" must clear stale answers when input changes");
    assert.ok(code.includes(value),lab+" must use actual calculator values");
    assert.ok(code.includes(action),lab+" must support an actual input change");
    assert.ok(guide.includes("export function "+component),lab+" component missing");
  }
  for(const locale of ["ru","en","hy"]){
    assert.ok(guide.includes(locale+":{")||guide.includes(locale+": {"),"missing translation: "+locale);
  }
  assert.ok(guide.includes("aria-pressed={choice===option.value}"));
  assert.ok(guide.includes('aria-live="polite"'));
  assert.ok(guide.includes("Not a real probability of ruin"),"simulated risk is not real-world failure probability");
  assert.ok(guide.includes("not a psychological diagnosis"));
  assert.ok(!guide.includes("dangerouslySetInnerHTML")&&!guide.includes("fetch("));
});
