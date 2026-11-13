import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bankBReserveIncrease, whichIsHigher, lowerTailBelowInitial, bitcoinInputsCoverPayment } from "../src/lib/academy-five-practice-checks.ts";
import { calculateBalanceScenario } from "../src/domain/education/money-math.ts";
import { runSyntheticStrategyExperiment } from "../src/domain/education/strategy-math.ts";
import { simulateRiskPaths } from "../src/domain/education/monte-carlo-math.ts";
import { bitcoinUtxoExample } from "../src/domain/education/crypto-math.ts";
import { framingExperiment } from "../src/domain/education/behavior-math.ts";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("Money Lab question follows bank B reserves, including transfers and loan issuance",()=>{
  const loan=calculateBalanceScenario("loan_creation",1000);
  const transfer=calculateBalanceScenario("interbank_payment",1000);
  const repayment=calculateBalanceScenario("principal_repayment",1000);
  assert.equal(bankBReserveIncrease(loan.bankB.reserves),"no");
  assert.equal(bankBReserveIncrease(transfer.bankB.reserves),"yes");
  assert.equal(bankBReserveIncrease(repayment.bankB.reserves),"no");
  assert.equal(transfer.bankA.reserves,-1000);
  assert.equal(transfer.bankB.reserves,1000);
  assert.equal(bankBReserveIncrease(NaN),null);
  assert.equal(bankBReserveIncrease(Infinity),null);
});

test("Strategy Lab compares independent synthetic model and baseline rather than train score",()=>{
  const reversal=runSyntheticStrategyExperiment({feeBps:10,trainSharePct:60,regime:"reversal"});
  const trend=runSyntheticStrategyExperiment({feeBps:10,trainSharePct:60,regime:"trend"});
  for(const result of [reversal,trend]){
    const first=result.holdout.gainPct,second=result.holdoutBaseline.gainPct;
    assert.ok(Number.isFinite(first)&&Number.isFinite(second));
    assert.equal(whichIsHigher(first,second),first>second?"first":first<second?"second":"equal");
  }
  assert.equal(whichIsHigher(-6,-10),"first");
  assert.equal(whichIsHigher(-10,-6),"second");
  assert.equal(whichIsHigher(2,2),"equal");
  assert.equal(whichIsHigher(NaN,2),null);
  assert.equal(whichIsHigher(2,-Infinity),null);
});

test("Monte Carlo lower-tail question uses seeded synthetic p10, not a real bankruptcy probability",()=>{
  const base={winProbabilityPct:55,stakePct:5,payoutMultiple:1,feeBpsOfEquity:10,tradeCount:100,seed:42};
  const small=simulateRiskPaths(base,400);
  const stressed=simulateRiskPaths({...base,stakePct:25},400);
  for(const model of [small,stressed]){
    assert.equal(model.verdict,"NOT_A_FORECAST");
    assert.equal(lowerTailBelowInitial(model.terminalP10Equity),model.terminalP10Equity<100?"yes":"no");
  }
  assert.equal(lowerTailBelowInitial(99.99),"yes");
  assert.equal(lowerTailBelowInitial(100),"no");
  assert.equal(lowerTailBelowInitial(101),"no");
  assert.equal(lowerTailBelowInitial(-1),null);
  assert.equal(lowerTailBelowInitial(NaN),null);
});

test("Crypto UTXO question mirrors only simplified source arithmetic",()=>{
  const initial=bitcoinUtxoExample({inputA:70000,inputB:50000,receiver:90000,fee:2000});
  const excessive=bitcoinUtxoExample({inputA:70000,inputB:50000,receiver:130000,fee:2000});
  assert.equal(initial.valid,true);
  assert.equal(excessive.valid,false);
  assert.equal(bitcoinInputsCoverPayment(initial.inputTotal,initial.receiver,initial.fee),"yes");
  assert.equal(bitcoinInputsCoverPayment(excessive.inputTotal,excessive.receiver,excessive.fee),"no");
  assert.equal(bitcoinInputsCoverPayment(100,90,10),"yes");
  assert.equal(bitcoinInputsCoverPayment(100,91,10),"no");
  assert.equal(bitcoinInputsCoverPayment(100,0,10),"no");
  assert.equal(bitcoinInputsCoverPayment(100,-1,10),null);
  assert.equal(bitcoinInputsCoverPayment(100,50,Infinity),null);
});

test("Behavior framing exercise demonstrates equal expectations under alternate wordings",()=>{
  const gain=framingExperiment("gain");
  const loss=framingExperiment("loss");
  assert.equal(gain.sureFinalWealth,300);
  assert.equal(gain.lotteryExpectedWealth,300);
  assert.equal(loss.sureFinalWealth,300);
  assert.equal(loss.lotteryExpectedWealth,300);
  assert.equal(whichIsHigher(gain.sureFinalWealth,gain.lotteryExpectedWealth),"equal");
  assert.equal(whichIsHigher(loss.sureFinalWealth,loss.lotteryExpectedWealth),"equal");
});

test("All five new Academy cards render accessible, language-complete source-grounded controls",()=>{
  const components=read("src/components/academy/academy-five-practice-cards.tsx");
  for(const locale of ["ru","en","hy"])assert.ok(components.includes(locale+":{"),"missing locale "+locale);
  for(const [name,path] of [
    ["AcademyMoneyPractice","money"],
    ["AcademyStrategyPractice","strategy"],
    ["AcademyMontePractice","monte-carlo"],
    ["AcademyBitcoinPractice","crypto"],
    ["AcademyBehaviorPractice","behavior"]]){
    const lab=read("src/components/academy/"+path+"-lab.tsx");
    assert.ok(lab.includes("<"+name+" key="),"missing reset-on-input-change for "+name);
    assert.ok(components.includes("export function "+name),"missing component "+name);
  }
  assert.ok(components.includes('aria-live="polite"'),"feedback must be announced");
  assert.ok(components.includes('aria-pressed={choice===option.value}'),"choice selection must be accessible");
  assert.ok(components.includes("lowerTailBelowInitial(p10)"),"Monte uses result p10, not hypothetical data");
  assert.ok(components.includes("whichIsHigher(modelReturn,holdReturn)"),"strategy uses holdout values");
  assert.ok(components.includes("bitcoinInputsCoverPayment(inputs,recipient,fee)"),"crypto checks arithmetic");
  assert.ok(components.includes("bankBReserveIncrease(bReserves)"),"money checks real balances");
  assert.ok(components.includes("not a real probability")||components.includes("Not a real probability"),"model limitations must remain explicit");
  assert.ok(components.includes("invented"),"fictional scenarios must stay visibly labeled");
  assert.ok(!components.includes("dangerouslySetInnerHTML"),"never inject unsanitized prose");
  assert.ok(!components.includes("fetch(")&&!components.includes("supabase"),"no personal info/remote access");
  const crypto=read("src/components/academy/crypto-lab.tsx");
  const behavior=read("src/components/academy/behavior-lab.tsx");
  assert.ok(crypto.includes('mode==="bitcoin"&&<AcademyBitcoinPractice'),"crypto quiz must not confuse gas with UTXO");
  assert.ok(behavior.includes('mode==="framing"&&<AcademyBehaviorPractice'),"framing quiz must not be shown for sunk-cost scenarios");
});
