import test from "node:test";
import assert from "node:assert/strict";
import { riskCoverageAnswer, researchComparisonAnswer, bondPriceDirectionAnswer, snapshotFillAnswer } from "../src/lib/academy-practice-checks.ts";
import { valueFixedBond } from "../src/domain/education/bond-math.ts";
import { simulateSnapshotExecution } from "../src/domain/education/execution-math.ts";
import { calculateRiskLab } from "../src/domain/education/risk-math.ts";
import { readFileSync } from "node:fs";
const source=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");

test("Risk exercise derives the correct answer only from the shown calculator values",()=>{
  const original=calculateRiskLab({
    capital:100,incomeTarget:1000,leverage:20,adverseMovePct:1,
    feeBpsPerSide:10,winRatePct:60,averageWin:10,averageLoss:20
  });
  assert.equal(original.totalLoss,24);
  assert.equal(riskCoverageAnswer(original.capital,original.totalLoss),"covered");
  const stress=calculateRiskLab({...original,leverage:20,adverseMovePct:6});
  assert.equal(stress.totalLoss,124);
  assert.equal(riskCoverageAnswer(stress.capital,stress.totalLoss),"exceeds");
  assert.equal(riskCoverageAnswer(100,100),"covered","exactly depleted deposit is still equal to the modeled loss");
  assert.equal(riskCoverageAnswer(100,100.01),"exceeds");
  assert.equal(riskCoverageAnswer(100,0),"covered");
  for(const bad of [NaN,Infinity,-Infinity])assert.equal(riskCoverageAnswer(100,bad),null);
  assert.equal(riskCoverageAnswer(0,10),null);
  assert.equal(riskCoverageAnswer(-100,10),null);
  assert.equal(riskCoverageAnswer(100,-1),null);
});

test("Research exercise respects positive, negative and equal after-fee returns",()=>{
  assert.equal(researchComparisonAnswer(-6.17,-20.69),"model","less negative is higher");
  assert.equal(researchComparisonAnswer(-25,-2),"hold");
  assert.equal(researchComparisonAnswer(1,2),"hold");
  assert.equal(researchComparisonAnswer(2,1),"model");
  assert.equal(researchComparisonAnswer(-2,-2),"tie");
  assert.equal(researchComparisonAnswer(0,0),"tie");
  assert.equal(researchComparisonAnswer(1.0000000001,1),"tie");
  assert.equal(researchComparisonAnswer(NaN,2),null);
  assert.equal(researchComparisonAnswer(2,Infinity),null);
});

test("Practice cards are accessible, reset on calculation changes and never claim trading proof",()=>{
  const quiz=source("src/components/academy/academy-practice-cards.tsx");
  const risk=source("src/components/academy/risk-lab.tsx");
  const research=source("src/components/academy/research-lab.tsx");
  const styles=source("src/components/academy/academy-practice-cards.css");
  assert.ok(quiz.includes('aria-pressed={selected}'),"choice pressed state available to screen readers");
  assert.ok(quiz.includes('aria-live="polite"'),"feedback announced without changing focus");
  for(const locale of ["ru","en","hy"])assert.ok(quiz.includes(locale+': {'),"locale missing: "+locale);
  assert.ok(quiz.includes("sourceKind===\"synthetic\""),"must label synthetic data explicitly");
  assert.ok(quiz.includes("sourceKind===\"uploaded\""),"must not authenticate user CSV");
  assert.ok(quiz.includes("future profitability")&&quiz.includes("будущую прибыльность"),"no alpha claim");
  assert.ok(quiz.includes("interpolate(t.riskReason"),"risk feedback must incorporate computed figures");
  assert.ok(quiz.includes("interpolate(t.researchReason"),"research feedback must incorporate computed figures");
  assert.ok(risk.includes("<AcademyRiskPractice key="),"new risk values must reset the learner answer");
  assert.ok(risk.includes("capital={result.capital} totalLoss={result.totalLoss}"));
  assert.ok(risk.includes("adverseMovePct:Math.max(6,previous.adverseMovePct)"),"stress challenge adjusts actual live inputs");
  assert.ok(research.includes("<AcademyResearchPractice"));
  assert.ok(research.includes("netReturnPct={r.linkedOosReturnPct} benchmarkReturnPct={r.linkedBenchmarkReturnPct}"));
  assert.ok(research.includes("sourceKind={series.kind}"),"real data provenance must accompany feedback");
  assert.ok(styles.includes(".academy-practice__option"),"choices have scoped presentation");
  assert.ok(!styles.includes("body{")&&!styles.includes(":root{"),"must not touch chart terminal CSS");
  assert.ok(!quiz.includes("fetch(")&&!quiz.includes("supabase"),"learning check stays local");
});

test("Bond exercise follows exact repriced cash flows, including zero and reversed shocks",()=>{
  const defaults={face:1000,years:5,couponPct:5,yieldPct:5,shockBasisPoints:100};
  const risingYield=valueFixedBond(defaults);
  assert.equal(bondPriceDirectionAnswer(risingYield.price,risingYield.shockedPrice),"down");
  const fallingYield=valueFixedBond({...defaults,shockBasisPoints:-100});
  assert.equal(bondPriceDirectionAnswer(fallingYield.price,fallingYield.shockedPrice),"up");
  const sameYield=valueFixedBond({...defaults,shockBasisPoints:0});
  assert.equal(bondPriceDirectionAnswer(sameYield.price,sameYield.shockedPrice),"same");
  assert.equal(bondPriceDirectionAnswer(100,100.0000000001),"same");
  assert.equal(bondPriceDirectionAnswer(100,99.99),"down");
  assert.equal(bondPriceDirectionAnswer(100,100.01),"up");
  for(const invalid of [NaN,Infinity,-Infinity,0,-1])assert.equal(bondPriceDirectionAnswer(invalid,100),null);
});

test("Frozen order-book exercise identifies partial orders without inventing live fills",()=>{
  const asks=[{price:100.10,size:2},{price:100.20,size:3},{price:100.50,size:5}];
  const bids=[{price:100,size:2},{price:99.90,size:3},{price:99.60,size:5}];
  const original=simulateSnapshotExecution({side:"buy",quantity:6,takerFeeBps:10,bids,asks});
  assert.equal(original.remaining,0);
  assert.equal(snapshotFillAnswer(original.quantity,original.filled,original.remaining),"full");
  const stressed=simulateSnapshotExecution({side:"buy",quantity:12,takerFeeBps:10,bids,asks});
  assert.equal(stressed.filled,10);
  assert.equal(stressed.remaining,2);
  assert.equal(snapshotFillAnswer(stressed.quantity,stressed.filled,stressed.remaining),"partial");
  const sell=simulateSnapshotExecution({side:"sell",quantity:12,takerFeeBps:10,bids,asks});
  assert.equal(snapshotFillAnswer(sell.quantity,sell.filled,sell.remaining),"partial");
  assert.equal(snapshotFillAnswer(10,10,0),"full");
  assert.equal(snapshotFillAnswer(10,10,1),null,"inconsistent fills must fail closed");
  assert.equal(snapshotFillAnswer(0,0,0),null,"zero order is not an execution");
  assert.equal(snapshotFillAnswer(10,NaN,0),null);
  assert.equal(snapshotFillAnswer(10,11,-1),null);
});

test("Bond and execution lessons reset the answer when their displayed numbers change",()=>{
  const card=source("src/components/academy/academy-practice-cards.tsx");
  const bond=source("src/components/academy/bond-lab.tsx");
  const execution=source("src/components/academy/execution-lab.tsx");
  for(const name of ["AcademyBondPractice","AcademyExecutionPractice"])
    assert.ok(card.includes("export function "+name),"missing short quiz: "+name);
  for(const locale of ["ru","en","hy"]){
    assert.ok(card.includes(locale+": {"),"missing translation "+locale);
  }
  assert.ok(bond.includes("<AcademyBondPractice key="),"bond test must reset after repricing");
  assert.ok(bond.includes("price={r.price} shockedPrice={r.shockedPrice}"),"bond uses computed prices");
  assert.ok(bond.includes("shockBasisPoints:previous.shockBasisPoints>=0?-100:100"),"bond reverse shock adjusts underlying inputs");
  assert.ok(execution.includes('mode==="book"&&<AcademyExecutionPractice key='),"never quiz synthetic book from perp result");
  assert.ok(execution.includes("requested={fill.quantity} filled={fill.filled} remaining={fill.remaining}"),"book quiz reflects real modeled fills");
  assert.ok(execution.includes("onStress={()=>setQuantity(12)}"),"stress changes input quantity");
  assert.ok(card.includes("not market quotes or forecasts")&&card.includes("Real execution may differ"),"honest limitations");
  assert.ok(!card.includes("dangerouslySetInnerHTML"),"no unsafe markup");
});
