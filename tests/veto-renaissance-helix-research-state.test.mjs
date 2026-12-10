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
import {openHelixResearchStateStore} from "../src/domain/veto-helix-research-state.mjs";
import {DatabaseSync} from "node:sqlite";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
const owner="owner1",job="logical1",base=at(502);
const create={commandId:"create",at:base,action:"CREATE",requestSha256:hash(request),datasetSha256:request.expectedDatasetSha256,planSha256:request.expectedPlanSha256};
const claim={commandId:"claim",at:base+1,action:"CLAIM",workerJobId:"worker1",leaseId:"lease1",leaseUntil:base+10000};
const append=(db,r,c)=>db.apply(r.ownerId,r.jobId,r.version,r.headSha256,c);
function setup(t){const dir=mkdtempSync(join(tmpdir(),"helix-state-")),path=join(dir,"state.sqlite");t.after(()=>rmSync(dir,{recursive:true,force:true}));return path;}
function init(db){const a=db.apply(owner,job,0,null,create);assert.equal(a.status,"RECORDED");return a.record;}
const fakeTerminal=(status,workerJobId="worker1",requestSha256=create.requestSha256)=>{const body={schema:"HELIX_RESEARCH_JOB_RECEIPT_V1",jobId:workerJobId,requestSha256,status,reason:"FIXTURE_ONLY",report:null,reportSha256:null,networkIsolationVerified:false,osSandboxVerified:false,holdoutAccessGranted:false,paperAuthorized:false,liveAuthorized:false};return {...body,receiptSha256:hash(body)};};
test("durable SQLite reopen, CAS across connections and idempotent commands",t=>{
 const path=setup(t),db=openHelixResearchStateStore(path),other=openHelixResearchStateStore(path);const a=init(db);assert.equal(db.apply(owner,job,0,null,create).status,"DUPLICATE");assert.equal(db.apply(owner,job,0,null,{...create,planSha256:"b".repeat(64)}).reason,"COMMAND_ID_CONFLICT");const b=append(db,a,claim);assert.equal(b.status,"RECORDED");assert.equal(append(other,a,{...claim,commandId:"competing",leaseId:"other"}).reason,"VERSION_CONFLICT");assert.equal(append(other,a,claim).status,"DUPLICATE");assert.equal(other.read(owner,job).headSha256,b.record.headSha256);db.close();other.close();const reopened=openHelixResearchStateStore(path);assert.deepEqual(reopened.read(owner,job),b.record);assert.equal(reopened.read("other",job),null);assert.ok(Object.isFrozen(b.record.events[0]));reopened.close();
});
test("actual orchestrator receipt persists, binds request and cannot retry completed job",async t=>{
 const db=openHelixResearchStateStore(setup(t));t.after(()=>db.close());const a=init(db),b=append(db,a,claim).record,o=createHelixResearchOrchestrator(),jr=o.submit("worker1",request);const receipt=await jr.result;assert.equal(receipt.status,"COMPLETED");const finish={commandId:"finish",at:base+2,action:"FINISH",leaseId:"lease1",receipt};assert.equal(append(db,b,{...finish,leaseId:"wrong"}).reason,"TRANSITION_NOT_ADMITTED");const r=append(db,b,finish);assert.equal(r.status,"RECORDED");assert.equal(r.record.state.status,"COMPLETED");assert.equal(r.record.state.lastReceiptSha256,receipt.receiptSha256);assert.deepEqual(db.read(owner,job).events[2].command.receipt,receipt);assert.equal(append(db,r.record,{commandId:"retry",at:base+3,action:"RETRY"}).reason,"TRANSITION_NOT_ADMITTED");
});
test("explicit retry lineage, rejects reused worker or lease and stale writes",t=>{
 const db=openHelixResearchStateStore(setup(t));t.after(()=>db.close());const a=init(db),b=append(db,a,claim).record,c=append(db,b,{commandId:"fail",at:base+2,action:"FINISH",leaseId:"lease1",receipt:fakeTerminal("FAILED")}).record;assert.equal(c.state.status,"FAILED");const d=append(db,c,{commandId:"retry",at:base+3,action:"RETRY"}).record;assert.equal(d.state.attempt,2);assert.equal(d.state.requestSha256,create.requestSha256);assert.equal(append(db,d,{...claim,commandId:"reused",at:base+4}).reason,"TRANSITION_NOT_ADMITTED");const e=append(db,d,{...claim,commandId:"claim2",at:base+4,workerJobId:"worker2",leaseId:"lease2"}).record;assert.equal(append(db,e,{commandId:"late",at:base+5,action:"FINISH",leaseId:"lease1",receipt:fakeTerminal("FAILED")}).reason,"TRANSITION_NOT_ADMITTED");assert.deepEqual(e.state.usedWorkerIds,["worker1","worker2"]);assert.equal(e.events.length,5);
});
test("expired orphan fails closed and cancellation requires matching terminal receipt",t=>{
 const db=openHelixResearchStateStore(setup(t));t.after(()=>db.close());const a=init(db),b=append(db,a,claim).record;assert.equal(append(db,b,{commandId:"early",at:base+2,action:"EXPIRE"}).reason,"TRANSITION_NOT_ADMITTED");const c=append(db,b,{commandId:"cancel",at:base+2,action:"CANCEL"}).record;assert.equal(c.state.status,"STOPPING");assert.equal(append(db,c,{commandId:"fail",at:base+3,action:"FINISH",leaseId:"lease1",receipt:fakeTerminal("FAILED")}).reason,"TRANSITION_NOT_ADMITTED");const d=append(db,c,{commandId:"expire",at:claim.leaseUntil,action:"EXPIRE"}).record;assert.equal(d.state.status,"ORPHANED");assert.equal(append(db,d,{commandId:"retry",at:claim.leaseUntil+1,action:"RETRY"}).reason,"TRANSITION_NOT_ADMITTED");assert.equal(append(db,d,{commandId:"late",at:claim.leaseUntil+1,action:"FINISH",leaseId:"lease1",receipt:fakeTerminal("CANCELLED")}).reason,"TRANSITION_NOT_ADMITTED");
});
test("owner namespace, no authority, wrong receipts and tampered on-disk chain",t=>{
 const path=setup(t),db=openHelixResearchStateStore(path);const a=init(db),b=append(db,a,claim).record;assert.equal(db.apply("other",job,b.version,b.headSha256,{commandId:"cancel",at:base+2,action:"CANCEL"}).reason,"VERSION_CONFLICT");assert.equal(db.apply("other",job,0,null,create).status,"RECORDED");const finish={commandId:"fail",at:base+2,action:"FINISH",leaseId:"lease1",receipt:fakeTerminal("FAILED","worker2")};assert.equal(append(db,b,finish).reason,"TRANSITION_NOT_ADMITTED");assert.equal(append(db,b,{...finish,receipt:{...fakeTerminal("FAILED"),paperAuthorized:true}}).reason,"TRANSITION_NOT_ADMITTED");for(const k of ["authenticationVerified","workerAttested","holdoutAccessGranted","paperAuthorized","liveAuthorized"])assert.equal(b[k],false);db.close();const raw=new DatabaseSync(path);raw.prepare("UPDATE research_jobs SET head=? WHERE owner=? AND job=?").run("b".repeat(64),owner,job);raw.close();const corrupt=openHelixResearchStateStore(path);assert.throws(()=>corrupt.read(owner,job),/CORRUPT_STATE/);assert.equal(append(corrupt,b,{commandId:"cancel",at:base+2,action:"CANCEL"}).reason,"STORAGE_OR_INTEGRITY_ERROR");assert.equal(corrupt.read("other",job).version,1);corrupt.close();
});
