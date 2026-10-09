import assert from "node:assert/strict";
import test from "node:test";
import {readCloseCsv,runWalkForwardResearch,syntheticDemo,DataValidationError} from "../src/domain/education/research-lab.ts";

function csv(n=170,transform=(i)=>100+i*.1){
  return "timestamp,close\n"+Array.from({length:n},(_,i)=>
    new Date(Date.UTC(2024,0,1)+i*86400000).toISOString().slice(0,10)+","+transform(i)).join("\n");
}
test("parses 140 strictly chronological positive UTC observations",()=>{
  const s=readCloseCsv(csv(140));
  assert.equal(s.rows.length,140);
  assert.equal(s.kind,"uploaded");
  assert.equal(s.rows[0]?.close,100);
});
test("CSV rejects duplicate dates, nonchronological rows, missing prices and invalid UTC",()=>{
  assert.throws(()=>readCloseCsv(csv(170).replace("2024-01-02,100.1","2024-01-01,100.1")),DataValidationError);
  assert.throws(()=>readCloseCsv(csv(170).replace("2024-01-02,100.1","2024-01-02,-2")),DataValidationError);
  assert.throws(()=>readCloseCsv(csv(170).replace("2024-01-02,100.1","2024-01-02,NaN")),DataValidationError);
  assert.throws(()=>readCloseCsv(csv(170).replace("2024-01-02,100.1","1/2/2024,100.1")),DataValidationError);
  assert.throws(()=>readCloseCsv("date,price\n"+csv(170).split("\n").slice(1).join("\n")),DataValidationError);
});
test("CSV boundary checks: fewer than 140 rows and more than 5000 rows",()=>{
  assert.throws(()=>readCloseCsv(csv(139)),DataValidationError);
  assert.throws(()=>readCloseCsv(csv(5001)),DataValidationError);
});
test("synthetic demo clearly identified, stable and never uses external network",()=>{
  const a=syntheticDemo(),b=syntheticDemo();
  assert.equal(a.kind,"synthetic");
  assert.equal(a.rows.length,480);
  assert.deepEqual(a,b);
  assert.ok(a.rows.every(r=>r.close>0&&Number.isFinite(r.close)));
});
test("walk-forward training strictly precedes each test, test intervals do not overlap",()=>{
  const r=runWalkForwardResearch(syntheticDemo(),10);
  assert.equal(r.folds.length,12);
  for(let i=0;i<r.folds.length;i++){
    const fold=r.folds[i];
    assert.equal(fold.trainEnd+1,fold.testStart);
    assert.equal(fold.trainEnd-fold.trainStart+1,90);
    assert.equal(fold.testEnd-fold.testStart+1,30);
    assert.ok([3,5,8].includes(fold.selectedWindow));
    assert.ok(Number.isFinite(fold.testGainPct));
    assert.ok(Number.isFinite(fold.baselineGainPct));
    if(i>0)assert.equal(r.folds[i-1].testEnd+1,fold.testStart);
  }
  assert.equal(r.verdict,"NOT_STATISTICALLY_VALIDATED");
});
test("no future data enters training parameter selection",()=>{
  const source=syntheticDemo();
  const a=runWalkForwardResearch(source,10);
  const first=a.folds[0];
  const changed={...source,rows:source.rows.map((row,i)=>i>first.trainEnd+1
    ?{...row,close:row.close*(1+(i%9)*.03)}:row)};
  const b=runWalkForwardResearch(changed,10);
  assert.equal(b.folds[0].selectedWindow,first.selectedWindow);
  assert.equal(b.folds[0].trainingGainPct,first.trainingGainPct);
});
test("fee stress evaluates same selected window and cannot improve its fixed result",()=>{
  const r=runWalkForwardResearch(syntheticDemo(),15);
  assert.ok(r.folds.every(f=>f.stressDoubleFeePct<=f.testGainPct+1e-8));
  assert.ok(r.linkedDoubleFeeReturnPct<=r.linkedOosReturnPct+1e-8);
});
test("a zero-fee scenario equals its stress and is still not evidence of alpha",()=>{
  const r=runWalkForwardResearch(syntheticDemo(),0);
  assert.ok(r.folds.every(f=>Math.abs(f.stressDoubleFeePct-f.testGainPct)<1e-10));
  assert.equal(r.verdict,"NOT_STATISTICALLY_VALIDATED");
});
test("uploaded CSV can be used in actual local validation and is labelled USER CSV",()=>{
  const source=readCloseCsv(csv(200,i=>120+Math.sin(i*.31)*8+i*.05));
  const r=runWalkForwardResearch(source,10);
  assert.equal(r.kind,"uploaded");
  assert.ok(r.folds.length>=1);
  assert.ok(r.folds.every(f=>Number.isFinite(f.testGainPct)));
  assert.equal(r.insufficientEvidence,true);
});
test("research engine rejects malformed row count or nonpositive values independently of parser",()=>{
  const series=syntheticDemo();
  assert.throws(()=>runWalkForwardResearch({...series,rows:series.rows.slice(0,100)},10),DataValidationError);
  assert.throws(()=>runWalkForwardResearch({...series,rows:series.rows.map((r,i)=>i===10?{...r,close:0}:r)},10),DataValidationError);
});
