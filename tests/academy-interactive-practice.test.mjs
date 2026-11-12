import test from "node:test";
import assert from "node:assert/strict";
import { riskCoverageAnswer, researchComparisonAnswer } from "../src/lib/academy-practice-checks.ts";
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
