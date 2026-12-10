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
import {runHelixResearchWorker} from "../src/domain/veto-helix-research-worker.mjs";
const request={operation:"SYNTHETIC_SENSITIVITY",manifest,rows,expectedDatasetSha256:helixDatasetDigest(manifest,rows),planInput:plan,config:grid,expectedPlanSha256:declare().planSha256};
test("actual subprocess matches direct synthetic sensitivity and grants no authority",()=>{
 const r=runHelixResearchWorker(request);assert.equal(r.status,"COMPUTED",JSON.stringify(r));assert.deepEqual(r.report,evaluate());assert.equal(r.report.computedRuns,48);for(const k of ["networkIsolationVerified","osSandboxVerified","holdoutAccessGranted","paperAuthorized","liveAuthorized"])assert.equal(r[k],false);
});
test("wrong digests and unavailable experiments fail closed",()=>{
 for(const q of [{...request,expectedPlanSha256:"a".repeat(64)},{...request,expectedDatasetSha256:"a".repeat(64)}]){const r=runHelixResearchWorker(q);assert.equal(r.status,"BLOCKED");assert.equal(r.reason,"EXPERIMENT_NOT_ADMITTED");assert.equal(r.report,null);}
});
test("nonallowlisted operations, archive data, code and paths are not admitted",()=>{
 for(const q of [{...request,operation:"HOLDOUT"},{...request,manifest:{...manifest,datasetKind:"ARCHIVED_RESEARCH"}},{...request,code:"anything"},{...request,path:"/tmp"}])assert.equal(runHelixResearchWorker(q).reason,"INVALID_REQUEST");
});
test("bounded input and process timeout without partial report",()=>{
 const oversized={...request,manifest:{...manifest,extra:"x".repeat(4*1024*1024)}};assert.equal(runHelixResearchWorker(oversized).reason,"INPUT_LIMIT");const r=runHelixResearchWorker(request,{timeoutMs:1});assert.equal(r.reason,"TIMEOUT");assert.equal(r.report,null);assert.equal(runHelixResearchWorker(request,{timeoutMs:15001}).reason,"INVALID_REQUEST");
});
test("incomplete report retains unavailable runs; inherited Node options are ignored",()=>{
 const late=rows.map((b,i)=>i===242?{...b,publishedAt:at(245)}:b),q={...request,rows:late,expectedDatasetSha256:helixDatasetDigest(manifest,late),expectedPlanSha256:declare(late).planSha256};const old=process.env.NODE_OPTIONS;try{process.env.NODE_OPTIONS="--require=/nonexistent-veto-worker-module";const r=runHelixResearchWorker(q);assert.equal(r.status,"COMPUTED",JSON.stringify(r));assert.equal(r.report.status,"INCOMPLETE");assert.equal(r.report.computedRuns,40);}finally{if(old===undefined)delete process.env.NODE_OPTIONS;else process.env.NODE_OPTIONS=old;}
});
