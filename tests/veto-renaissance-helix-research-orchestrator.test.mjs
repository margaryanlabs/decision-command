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
import {createHelixResearchOrchestrator} from "../src/domain/veto-helix-research-orchestrator.mjs";
import {createHash} from "node:crypto";
const hash=x=>createHash("sha256").update(JSON.stringify(x),"utf8").digest("hex");
test("actual async worker equals sync report; immutable receipt and duplicate guard",async()=>{
 const o=createHelixResearchOrchestrator(),j=o.submit("job1",request);assert.ok(j.accepted);assert.equal(o.snapshot().active,1);assert.equal(o.submit("job1",request).reason,"DUPLICATE_JOB_ID");const r=await j.result;assert.equal(r.status,"COMPLETED");assert.deepEqual(r.report,evaluate());assert.equal(r.reportSha256,hash(r.report));const {receiptSha256,...body}=r;assert.equal(receiptSha256,hash(body));assert.equal(o.receipt("job1"),r);assert.ok(Object.isFrozen(r)&&Object.isFrozen(r.report.candidates[0]));assert.equal(o.snapshot().active,0);assert.equal(o.cancel("job1"),false);for(const k of ["networkIsolationVerified","osSandboxVerified","holdoutAccessGranted","paperAuthorized","liveAuthorized"])assert.equal(r[k],false);
});
test("FIFO, two concurrent slots, queued cancellation and running cancellation release only on close",async()=>{
 const o=createHelixResearchOrchestrator({concurrency:2});const a=o.submit("a",request),b=o.submit("b",request),c=o.submit("c",request),d=o.submit("d",request);assert.equal(o.snapshot().active,2);assert.equal(o.snapshot().queued,2);assert.equal(o.cancel("c"),true);assert.equal((await c.result).status,"CANCELLED");assert.equal(o.cancel("a"),true);assert.equal(o.snapshot().active,2);assert.equal(o.snapshot().jobs[0].status,"STOPPING");assert.equal(o.cancel("a"),false);const ar=await a.result;assert.equal(ar.status,"CANCELLED");assert.equal(ar.report,null);assert.equal((await b.result).status,"COMPLETED");assert.equal((await d.result).status,"COMPLETED");assert.equal(o.snapshot().active,0);assert.equal(o.snapshot().queued,0);
});
test("queue deadline and running deadline do not produce partial output",async()=>{
 const o=createHelixResearchOrchestrator();const a=o.submit("a",request),b=o.submit("b",request,{timeoutMs:1});assert.equal((await b.result).status,"TIMED_OUT");assert.equal(o.receipt("b").report,null);await a.result;const c=o.submit("c",request,{timeoutMs:1});assert.equal((await c.result).status,"TIMED_OUT");assert.equal(o.receipt("c").reason,"DEADLINE_EXCEEDED");assert.equal(o.snapshot().active,0);
});
test("incomplete and invalid-digest jobs retained; requests snapshotted before queued execution",async()=>{
 const o=createHelixResearchOrchestrator(),a=o.submit("a",{...request,expectedPlanSha256:"a".repeat(64)});const late=rows.map((b,i)=>i===242?{...b,publishedAt:at(245)}:b),q={...request,rows:late,expectedDatasetSha256:helixDatasetDigest(manifest,late),expectedPlanSha256:declare(late).planSha256};const b=o.submit("b",q);late[0].open=999;const ar=await a.result,br=await b.result;assert.equal(ar.status,"FAILED");assert.equal(ar.reason,"EXPERIMENT_NOT_ADMITTED");assert.equal(br.status,"INCOMPLETE");assert.equal(br.report.computedRuns,40);assert.equal(br.requestSha256,b.requestSha256);assert.equal(o.snapshot().jobs.length,2);
});
test("invalid requests rejected, bounded lifetime journal never silently evicts receipts",async()=>{
 const o=createHelixResearchOrchestrator();assert.throws(()=>createHelixResearchOrchestrator({concurrency:3}));assert.equal(o.submit("x",{...request,operation:"HOLDOUT"}).accepted,false);assert.equal(o.submit("x",{...request,code:"anything"}).accepted,false);assert.equal(o.submit("x",{...request,manifest:{...manifest,extra:"x".repeat(4*1024*1024)}}).reason,"INPUT_LIMIT");assert.equal(o.submit("x",request,{timeoutMs:15001}).reason,"INVALID_REQUEST");assert.equal(o.cancel("unknown"),false);
 const jobs=Array.from({length:8},(_,i)=>o.submit("j"+i,request));for(const j of jobs)assert.ok(j.accepted);for(const j of jobs)o.cancel(j.jobId);const rs=await Promise.all(jobs.map(j=>j.result));assert.ok(rs.every(r=>r.status==="CANCELLED"));assert.equal(o.submit("overflow",request).reason,"JOURNAL_CAPACITY");assert.equal(o.receipt("j0"),rs[0]);assert.equal(o.snapshot().jobs.length,8);
});
