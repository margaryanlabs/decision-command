import test from "node:test";
import assert from "node:assert/strict";
import {helixDatasetDigest} from "../src/domain/veto-helix-dataset-admission.mjs";
import {runHelixReferenceBacktest} from "../src/domain/veto-helix-reference-backtest.mjs";
import {runHelixRobustness} from "../src/domain/veto-helix-robustness.mjs";
const step=86400000,start=Date.UTC(2022,0,1),at=i=>start+i*step;
const manifest={datasetId:"fixture",revision:"1",sourceReceiptId:"source-fixture",rightsReceiptId:"rights-fixture",symbol:"BTC",venue:"BINANCE_USDM",sourceId:"Binance/klines",datasetKind:"SYNTHETIC",researchRightsDeclared:true,start,end:at(500),intervalMs:step,acquiredAt:at(501)};
const rows=Array.from({length:500},(_,i)=>({openTime:at(i),closeTime:at(i+1)-1,publishedAt:at(i+1),open:100+i,high:102+i,low:99+i,close:101+i,volume:10}));
const plan={datasetStart:start,datasetEnd:at(500),asOf:at(501),intervalMs:step,trainBars:201,validationBars:30,testBars:30,holdoutBars:60,horizonBars:5,embargoBars:5,strideBars:30};
const costs=[{feeBps:1,slippageBps:1,fundingStressBpsPerBar:0},{feeBps:100,slippageBps:100,fundingStressBpsPerBar:100}];
const config={lookbackBars:1,holdingBars:2,initialUsd:1000,exposurePct:25,scenarios:costs};
const run=(r=rows,c=config,m=manifest,p=plan,d=helixDatasetDigest(m,r))=>runHelixRobustness(m,r,d,p,c);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10);
import {planHelixSensitivity,runHelixSensitivity} from "../src/domain/veto-helix-sensitivity.mjs";
const grid={lookbacks:[1,2],holdings:[1,2],initialUsd:1000,exposurePct:25,scenarios:costs};
const declare=(r=rows,c=grid,m=manifest,p=plan,d=helixDatasetDigest(m,r))=>planHelixSensitivity(m,r,d,p,c);
const evaluate=(r=rows,c=grid,m=manifest,p=plan,d=helixDatasetDigest(m,r),id=declare(r,c,m,p,d)?.planSha256)=>runHelixSensitivity(m,r,d,p,c,id);
test("declared Cartesian grid runs all 48 cells using actual robustness engine",()=>{
 const p=declare(),r=evaluate();assert.ok(p&&r);assert.equal(r.status,"COMPLETE");assert.equal(r.expectedRuns,48);assert.equal(r.computedRuns,48);assert.deepEqual(p.candidates,[{lookbackBars:1,holdingBars:1},{lookbackBars:1,holdingBars:2},{lookbackBars:2,holdingBars:1},{lookbackBars:2,holdingBars:2}]);
 for(const c of r.candidates){const actual=runHelixRobustness(manifest,rows,p.datasetSha256,plan,{lookbackBars:c.lookbackBars,holdingBars:c.holdingBars,initialUsd:grid.initialUsd,exposurePct:grid.exposurePct,scenarios:costs});assert.deepEqual(c.report,actual);assert.match(c.reportSha256,/^[a-f0-9]{64}$/);}
});
test("surfaces retain negative candidates and compute actual range without ranking",()=>{
 const r=evaluate();assert.ok(r);assert.equal(r.surfaces[1].descriptors.negativeMeanCandidates,4);assert.equal(r.surfaces[0].descriptors.positiveMeanCandidates,4);
 for(const s of r.surfaces){const v=s.cells.map(c=>c.summary.meanReturnPct);near(s.descriptors.meanReturnRangePercentagePoints,Math.max(...v)-Math.min(...v));}
 for(const k of ["selectedStrategy","multipleTestingAdjustedSignificance","overfittingEstablished"])assert.equal(r[k],null);
});
test("incomplete candidate windows stay in report and suppress surface descriptors",()=>{
 const late=rows.map((b,i)=>i===242?{...b,publishedAt:at(245)}:b),r=evaluate(late);assert.ok(r);assert.equal(r.status,"INCOMPLETE");assert.equal(r.candidates.length,4);assert.equal(r.computedRuns,40);for(const s of r.surfaces){assert.equal(s.cells.length,4);assert.equal(s.descriptors,null);}
});
test("expected grid digest binds data, cost policy and candidate axes",()=>{
 const p=declare();assert.equal(evaluate(rows,{...grid,lookbacks:[1,3]},manifest,plan,p.datasetSha256,p.planSha256),null);assert.equal(evaluate(rows,grid,manifest,plan,p.datasetSha256,"a".repeat(64)),null);
 const future=rows.map((b,i)=>i>=440?{...b,volume:200}:b),r=evaluate(future),a=evaluate();assert.ok(r);assert.notEqual(r.plan.planSha256,a.plan.planSha256);assert.deepEqual(r.surfaces,a.surfaces);
});
test("invalid grids, sparse arrays, invalid costs and total work budget fail closed",()=>{
 for(const patch of [{lookbacks:[1]},{lookbacks:[2,1]},{lookbacks:[1,1]},{lookbacks:[1,,3]},{holdings:[1,5]},{lookbacks:[1,2,3,4],holdings:[1,2,3,4]},{scenarios:[costs[1],costs[0]]},{scenarios:[costs[0],{...costs[1],feeBps:NaN}]}])assert.equal(declare(rows,{...grid,...patch}),null);
 assert.equal(declare(rows,grid,{...manifest,datasetKind:"ARCHIVED_RESEARCH"}),null);
});
test("deterministic immutable report and no authority",()=>{
 const r=evaluate();assert.deepEqual(r,evaluate());assert.ok(Object.isFrozen(r)&&Object.isFrozen(r.plan.candidates[0])&&Object.isFrozen(r.surfaces[0].cells));assert.equal(r.plan.independentFreeze,false);for(const k of ["holdoutEvaluated","validatedProfitability","paperAuthorized","liveAuthorized"])assert.equal(r[k],false);
});
