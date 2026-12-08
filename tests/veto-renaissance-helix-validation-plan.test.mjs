import test from "node:test";
import assert from "node:assert/strict";
import {planHelixValidation} from "../src/domain/veto-helix-validation-plan.ts";
const step=86_400_000,start=Date.UTC(2022,0,1),at=i=>start+i*step;
const input={datasetStart:start,datasetEnd:at(500),asOf:at(501),intervalMs:step,trainBars:201,validationBars:30,testBars:30,holdoutBars:60,horizonBars:5,embargoBars:5,strideBars:30};
test("rolling development folds keep final holdout separate with exact embargo and label cutoff",()=>{
 const p=planHelixValidation(input);assert.ok(p);assert.equal(p.folds.length,6);assert.equal(p.reservedHoldout.start,at(440));assert.equal(p.reservedHoldout.decisionCount,55);assert.equal(p.unusedDevelopmentTailBars,14);
 for(const [i,f] of p.folds.entries()){
  assert.equal(f.train.start,at(i*30));assert.equal(f.validation.start-f.train.end,5*step);assert.equal(f.developmentTest.start-f.validation.end,5*step);
  assert.ok(f.developmentTest.end+5*step<=p.reservedHoldout.start);
  if(i)assert.ok(p.folds[i-1].developmentTest.end<=f.developmentTest.start);
  for(const w of [f.train,f.validation,f.developmentTest,p.reservedHoldout]){assert.equal(w.decisionEndExclusive,w.end-5*step);assert.equal(w.decisionCount,(w.decisionEndExclusive-w.start)/step);assert.ok(w.decisionEndExclusive-step+5*step<w.end);}
 }
});
test("schedule alone grants no verification, model freeze, return claim or execution",()=>{
 const p=planHelixValidation(input);for(const k of ["datasetVerified","modelFrozen","validationExecuted","validatedProfitability","paperAuthorized","liveAuthorized"])assert.equal(p[k],false);
 assert.ok(Object.isFrozen(p)&&Object.isFrozen(p.folds)&&Object.isFrozen(p.folds[0])&&Object.isFrozen(p.folds[0].train)&&Object.isFrozen(p.reservedHoldout));
 assert.deepEqual(planHelixValidation({...input}),p);
});
test("rejects future, malformed, unaligned, unsupported and unsafe schedules",()=>{
 for(const patch of [{asOf:at(499)},{datasetStart:start+1},{datasetEnd:at(500)+1},{intervalMs:1000},{trainBars:NaN},{strideBars:Infinity},{horizonBars:0},{embargoBars:4},{strideBars:29},{testBars:5},{holdoutBars:5},{datasetEnd:at(20001),asOf:at(20001)}])assert.equal(planHelixValidation({...input,...patch}),null,JSON.stringify(patch));
 assert.equal(planHelixValidation(null),null);
});
test("refuses fewer than two complete folds, preserves exact boundary, supports four-hour grid",()=>{
 assert.equal(planHelixValidation({...input,datasetEnd:at(365)}),null);
 const p=planHelixValidation({...input,datasetEnd:at(366)});assert.ok(p);assert.equal(p.folds.length,2);assert.equal(p.unusedDevelopmentTailBars,0);
 const h4=14_400_000;const q=planHelixValidation({...input,intervalMs:h4,datasetEnd:start+500*h4,asOf:start+501*h4});assert.ok(q);assert.equal(q.folds.length,6);assert.equal(q.reservedHoldout.start,start+440*h4);
});
test("overlarge fold count fails closed instead of returning a partial experiment",()=>{
 assert.equal(planHelixValidation({...input,datasetEnd:at(20000),asOf:at(20000)}),null);
});
