import assert from "node:assert/strict";
import test from "node:test";
import {syntheticDemo,readCloseCsv,DataValidationError} from "../src/domain/education/research-lab.ts";
import {runQuantVolatilityProtocol,formatQuantResearchMemo,QUANT_PROTOCOL} from "../src/domain/education/quant-volatility-protocol.ts";

test("quant protocol uses only training-era dispersion for its fixed median threshold",()=>{
  const data=syntheticDemo();
  const original=runQuantVolatilityProtocol(data,20);
  const boundary=Math.floor(data.rows.length*.60);
  const changed={...data,rows:data.rows.map((r,i)=>i<=boundary?r:{...r,close:r.close*(i%2?1.12:.84)})};
  const altered=runQuantVolatilityProtocol(changed,20);
  assert.equal(original.trainBoundary,boundary);
  assert.equal(original.trainingThresholdPercent,altered.trainingThresholdPercent);
  assert.equal(original.samples[0].regime,altered.samples[0].regime);
  assert.equal(original.samples[0].trailingVolPercent,altered.samples[0].trailingVolPercent);
  assert.notEqual(original.samples[0].nextAbsoluteReturnPercent,altered.samples[0].nextAbsoluteReturnPercent);
  assert.equal(original.methodology,"PAST_ONLY_FIXED_TRAIN_MEDIAN_NEXT_ABS_RETURN");
});

test("each OOS volatility label at t refers to the strictly next bar t+1",()=>{
  const source=syntheticDemo();
  const r=runQuantVolatilityProtocol(source,20);
  assert.equal(r.trainObservations,Math.floor(source.rows.length*.6));
  assert.equal(r.testObservations,source.rows.length-1-r.trainBoundary);
  assert.equal(r.samples[0].featureTime,source.rows[r.trainBoundary].time);
  assert.equal(r.samples[0].labelTime,source.rows[r.trainBoundary+1].time);
  assert.equal(r.samples.at(-1).labelTime,source.rows.at(-1).time);
  assert.ok(r.samples.every((s,i)=>s.labelTime-s.featureTime===r.candleIntervalMs));
  assert.equal(r.validation,"NOT_STATISTICALLY_VALIDATED");
  assert.equal(r.dataAuthenticity,"NOT_VERIFIED");
  assert.equal(r.lookback,20);
});

test("fitting and descriptive resampling are deterministic for the same inputs",()=>{
  const a=runQuantVolatilityProtocol(syntheticDemo(),20);
  const b=runQuantVolatilityProtocol(syntheticDemo(),20);
  assert.deepEqual(a,b);
  assert.equal(a.bootstrapAssumption,"CIRCULAR_BLOCK_BOOTSTRAP_10_OOS_PAIRS");
  assert.equal(QUANT_PROTOCOL.bootstrapSeed,42);
  const n=a.high.count+a.low.count;
  assert.equal(n,a.testObservations);
  assert.ok(a.samples.every(s=>["HIGH","LOW"].includes(s.regime)));
  if(a.verdict==="DESCRIPTIVE_ONLY"){
    assert.ok(Number.isFinite(a.meanDifferencePercentPoints));
    if(a.blockResampledExploratoryRange90){
      assert.ok(a.blockResampledExploratoryRange90.lower<=a.blockResampledExploratoryRange90.upper);
      assert.ok(a.blockResampledExploratoryRange90.validReplicates<=400);
    }
  }
});

test("flat synthetic prices yield honest insufficient-groups verdict, never fake statistical certainty",()=>{
  const start=Date.UTC(2024,0,1),rows=Array.from({length:200},(_,i)=>({time:start+i*86400000,close:100}));
  const report=runQuantVolatilityProtocol({kind:"synthetic",label:"FLAT",rows},40);
  assert.equal(report.trainingThresholdPercent,0);
  assert.equal(report.high.count,0);
  assert.equal(report.low.count,report.testObservations);
  assert.equal(report.meanDifferencePercentPoints,null);
  assert.equal(report.blockResampledExploratoryRange90,null);
  assert.equal(report.verdict,"INSUFFICIENT_GROUPS");
});

test("quant protocol requires finite positive series and perfectly regular UTC candle cadence",()=>{
  const demo=syntheticDemo();
  assert.throws(()=>runQuantVolatilityProtocol({...demo,rows:demo.rows.slice(0,100)},20),DataValidationError);
  assert.throws(()=>runQuantVolatilityProtocol(demo,11),DataValidationError);
  assert.throws(()=>runQuantVolatilityProtocol({...demo,rows:demo.rows.map((r,i)=>i===8?{...r,close:-1}:r)},20),DataValidationError);
  assert.throws(()=>runQuantVolatilityProtocol({...demo,rows:demo.rows.map((r,i)=>i===20?{...r,time:r.time+3600000}:r)},20),/Irregular or missing bars/);
  assert.throws(()=>runQuantVolatilityProtocol({...demo,rows:demo.rows.map((r,i)=>i===20?{...r,time:r.time+86400000}:r)},20),DataValidationError);
  const input=readCloseCsv("timestamp,close\n"+Array.from({length:160},(_,i)=>new Date(Date.UTC(2024,0,1+i)).toISOString().slice(0,10)+","+(100+i*.2)).join("\n"));
  const report=runQuantVolatilityProtocol(input,10);
  assert.equal(report.provenance,"uploaded");
});

test("memo declares provenance, no significance, and holdout-reuse disclosure",()=>{
  const result=runQuantVolatilityProtocol(syntheticDemo(),20);
  const first=formatQuantResearchMemo(result,false,"No causal conclusion");
  assert.match(first,/Exchange provenance authenticated: NO/);
  assert.match(first,/NOT_STATISTICALLY_VALIDATED/);
  assert.match(first,/NEVER INDEPENDENTLY VERIFIED/);
  assert.match(first,/No live trading authority/);
  const repeated=formatQuantResearchMemo(result,true,"changed a parameter");
  assert.match(repeated,/Holdout reuse or repeated examination: YES/);
  assert.ok(repeated.includes("changed a parameter"));
  assert.ok(formatQuantResearchMemo(result,true,"x".repeat(6000)).length<6000);
});
