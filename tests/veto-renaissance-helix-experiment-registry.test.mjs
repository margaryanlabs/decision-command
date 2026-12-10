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
import {buildHelixExperimentRegistry,replayHelixExperimentRegistry} from "../src/domain/veto-helix-experiment-registry.mjs";
import {createHash} from "node:crypto";
const family={familyId:"family-1",declaredImplementationSha:"a".repeat(40)};
const makeAttempt=(i,c=grid,patch={})=>({attemptId:"attempt-"+i,hypothesisId:"h1",hypothesis:"Past close momentum",declaredAt:at(502)+i,action:"RUN",cancelReason:null,config:c,planSha256:declare(rows,c)?.planSha256,...patch});
const attempts=[makeAttempt(1),makeAttempt(2,{...grid,lookbacks:[2,3]},{hypothesisId:"h2",hypothesis:"Alternative lookback"}),makeAttempt(3,grid,{action:"CANCEL_BEFORE_RUN",cancelReason:"USER_CANCELLED"})];
const build=(ts=attempts,r=rows,m=manifest,p=plan,f=family,d=helixDatasetDigest(m,r))=>buildHelixExperimentRegistry(m,r,d,p,f,ts);
const hash=x=>createHash("sha256").update(JSON.stringify(x),"utf8").digest("hex");
const replay=(r,ts=attempts,d=r.registrySha256)=>replayHelixExperimentRegistry(r,manifest,rows,helixDatasetDigest(manifest,rows),plan,family,ts,d);
test("complete declared family counts distinct overlapping candidate-cost policies, repeats and cancellations",()=>{
 const r=build();assert.ok(r);assert.deepEqual(r.accounting,{declaredAttempts:3,declaredHypotheses:2,declaredDistinctPlans:2,repeatedPlanAttempts:1,declaredDistinctCandidateCostPolicies:12,submittedDistinctCandidateCostPolicies:12,declaredReferenceRuns:144,submittedReferenceRuns:96,computedReferenceRuns:96,uncomputedSubmittedRuns:0,declaredCancelledAttempts:1,negativeMeanSummaryOccurrences:8,unknownMeanSummaryOccurrences:0});
 assert.equal(r.records[2].report,null);assert.equal(r.records[2].status,"DECLARED_CANCELLED");assert.equal(r.records[2].priorMatchingPlanAttempts,1);assert.equal(r.records[1].previousSha256,r.records[0].recordSha256);
 for(const x of r.records.slice(0,2))assert.deepEqual(x.report,evaluate(rows,x.plan.policy));
});
test("cancelled-only policy is declared but not submitted; exact repeat is not a new unique policy",()=>{
 const r=build([makeAttempt(1),makeAttempt(2),makeAttempt(3,{...grid,lookbacks:[3,4]},{action:"CANCEL_BEFORE_RUN",cancelReason:"RESOURCE_LIMIT"})]);assert.ok(r);assert.equal(r.accounting.declaredDistinctCandidateCostPolicies,16);assert.equal(r.accounting.submittedDistinctCandidateCostPolicies,8);assert.equal(r.accounting.repeatedPlanAttempts,1);assert.equal(r.accounting.computedReferenceRuns,96);
});
test("incomplete actual run preserves negative and unavailable accounting",()=>{
 const late=rows.map((b,i)=>i===242?{...b,publishedAt:at(245)}:b),p=declare(late),r=build([makeAttempt(1,grid,{planSha256:p.planSha256})],late);assert.ok(r);assert.equal(r.records[0].status,"INCOMPLETE");assert.equal(r.accounting.computedReferenceRuns,40);assert.equal(r.accounting.uncomputedSubmittedRuns,8);assert.equal(r.accounting.unknownMeanSummaryOccurrences,8);
});
test("chain replay detects edits even after recomputing unkeyed digests and independently binds declarations",()=>{
 const r=build(),q=JSON.parse(JSON.stringify(r));assert.ok(replay(q));assert.ok(Object.isFrozen(r)&&Object.isFrozen(r.records[0].report));let prior=q.familySha256;q.records[0].hypothesis="edited";for(const x of q.records){x.previousSha256=prior;const {recordSha256,...body}=x;x.recordSha256=prior=hash(body);}q.headSha256=prior;const {registrySha256,...body}=q;q.registrySha256=hash(body);assert.equal(replay(q),false);assert.equal(replay(r,attempts,"b".repeat(64)),false);assert.equal(replay(r,attempts.slice(0,2)),false);
 assert.equal(build(attempts.slice(0,2)).headSha256,r.records[1].recordSha256);
});
test("invalid declarations, duplicate IDs, changed hypothesis, wrong plan and budget fail closed",()=>{
 for(const ts of [[],[attempts[0],attempts[0]],[attempts[0],makeAttempt(2,grid,{hypothesis:"changed"})],[makeAttempt(1,grid,{declaredAt:at(500)})],[makeAttempt(1,grid,{planSha256:"a".repeat(64)})],[makeAttempt(1,grid,{action:"CANCEL_BEFORE_RUN"})],[makeAttempt(2),makeAttempt(1)],Array.from({length:5},(_,i)=>makeAttempt(i+1))])assert.equal(build(ts),null);
 assert.equal(build(attempts,rows,manifest,plan,{...family,declaredImplementationSha:"main"}),null);
});
test("deterministic family, no significance or external coverage claims",()=>{
 const r=build();assert.deepEqual(r,build());for(const k of ["externalTrialCoverageVerified","independentPreregistration","implementationAttested","holdoutEvaluated","validatedProfitability","paperAuthorized","liveAuthorized"])assert.equal(r[k],false);for(const k of ["multipleTestingAdjustedSignificance","selectedStrategy"])assert.equal(r[k],null);
});
