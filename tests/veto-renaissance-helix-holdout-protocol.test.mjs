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
import {prepareHelixHoldout,replayHelixHoldoutCommitment} from "../src/domain/veto-helix-holdout-protocol.mjs";
const request={attemptId:"attempt-1",candidateIndex:1,scenarioIndex:2,declaredFreezeAt:at(503),criteria:{minNetReturnPct:0,minExcessReturnPct:0,maxOpenMarkDrawdownPct:10,minTrades:1}};
const registry=build(),dataSha=helixDatasetDigest(manifest,rows);
const prepare=(q=request,ts=attempts,r=rows,m=manifest,d=dataSha,reg=registry.registrySha256)=>prepareHelixHoldout(m,r,d,plan,family,ts,reg,q);
const verify=(c,q=request,expected=c.commitmentSha256)=>replayHelixHoldoutCommitment(c,manifest,rows,dataSha,plan,family,attempts,registry.registrySha256,q,expected);
test("commitment binds exactly one computed candidate, scenario, registry and holdout boundary",()=>{
 const c=prepare();assert.ok(c);assert.equal(c.registrySha256,registry.registrySha256);assert.equal(c.selection.recordSha256,registry.records[0].recordSha256);assert.equal(c.selection.candidateReportSha256,registry.records[0].report.candidates[0].reportSha256);assert.deepEqual(c.policy,{lookbackBars:1,holdingBars:1,initialUsd:1000,exposurePct:25,...costs[1]});assert.equal(c.window.start,at(440));assert.equal(c.window.end,at(500));assert.equal(c.window.decisionEndExclusive,at(495));assert.equal(c.maximumDecisionOpportunities,18);assert.equal(c.status,"BLOCKED");
});
test("no final data, execution permission or model freeze even with forged authority fields",()=>{
 const c=prepare({...request,independentFreeze:true,holdoutAccessGranted:true,modelFrozen:true});assert.ok(c);for(const k of ["holdoutAccessGranted","holdoutEvaluated","modelFrozen","independentFreeze","externalTrialCoverageVerified","validatedProfitability","paperAuthorized","liveAuthorized"])assert.equal(c[k],false);assert.equal(c.blockers.length,5);for(const k of ["rows","readHoldout","result","permissionToken"])assert.equal(k in c,false);
});
test("negative development outcome can be committed without selecting a winner",()=>{
 assert.equal(registry.records[0].report.candidates[0].report.scenarios[1].summary.negativeFolds,6);assert.ok(prepare());assert.notEqual(prepare({...request,scenarioIndex:1}).commitmentSha256,prepare().commitmentSha256);
});
test("rejects cancelled, incomplete, unknown candidates and impossible criteria",()=>{
 for(const patch of [{attemptId:"attempt-3"},{attemptId:"unknown"},{candidateIndex:0},{candidateIndex:99},{scenarioIndex:3},{declaredFreezeAt:attempts.at(-1).declaredAt},{criteria:{...request.criteria,minTrades:19}},{criteria:{...request.criteria,maxOpenMarkDrawdownPct:NaN}}])assert.equal(prepare({...request,...patch}),null);
 const late=rows.map((b,i)=>i===242?{...b,publishedAt:at(245)}:b),sha=helixDatasetDigest(manifest,late),ts=[makeAttempt(1,grid,{planSha256:declare(late).planSha256})],r=build(ts,late);assert.equal(r.accounting.uncomputedSubmittedRuns,8);assert.equal(prepare(request,ts,late,manifest,sha,r.registrySha256),null);
});
test("replay detects tampering with recomputed digest, changed policy and truncated registry",()=>{
 const c=prepare(),q=JSON.parse(JSON.stringify(c));assert.ok(verify(q));q.criteria.minTrades=2;const {commitmentSha256,...body}=q;q.commitmentSha256=hash(body);assert.equal(verify(q,request,q.commitmentSha256),false);assert.equal(verify(c,{...request,scenarioIndex:1}),false);assert.equal(prepare(request,attempts.slice(0,2)),null);assert.equal(verify(c,request,"b".repeat(64)),false);
});
test("deterministic immutable commitment; changed holdout bytes require new registry commitment",()=>{
 const c=prepare();assert.deepEqual(c,prepare());assert.ok(Object.isFrozen(c)&&Object.isFrozen(c.selection)&&Object.isFrozen(c.criteria)&&Object.isFrozen(c.blockers));const changed=rows.map((b,i)=>i===499?{...b,volume:11}:b);assert.equal(prepare(request,attempts,changed,manifest,helixDatasetDigest(manifest,changed)),null);assert.equal(prepare(request,attempts,rows,manifest,dataSha,"b".repeat(64)),null);
});
