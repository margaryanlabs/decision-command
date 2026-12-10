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
import {openHelixResearchStateStore} from "../src/domain/veto-helix-research-state.mjs";
import {createHelixResearchDispatch} from "../src/domain/veto-helix-research-dispatch.mjs";
import {openHelixResearchCustody,createHelixResearchRecovery} from "../src/domain/veto-helix-research-custody.mjs";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {DatabaseSync} from "node:sqlite";
function setup(t){
 const dir=mkdtempSync(join(tmpdir(),"helix-custody-")),path=join(dir,"state.sqlite");
 let db,c,now=Date.now();
 function reopen(){db?.close();c?.close();db=openHelixResearchStateStore(path);c=openHelixResearchCustody(path);const d=createHelixResearchDispatch({store:db,orchestrator:createHelixResearchOrchestrator(),clock:()=>now});return createHelixResearchRecovery({custody:c,dispatch:d});}
 const r=reopen();t.after(()=>{db.close();c.close();rmSync(dir,{recursive:true,force:true});});
 return {r,reopen,path,get custody(){return c},expire:r=>{now=r.state.leaseUntil;}};
}
test("real durable state and custody survive reopen; worker dispatch requires explicit command",async t=>{
 const h=setup(t);assert.equal(h.custody.put("owner","job","create",request).status,"RECORDED");
 const r=h.reopen();assert.equal(r.inspect("owner","job").status,"STAGED");assert.equal(r.dispatch("owner","job").reason,"STAGED");
 assert.equal(r.resumeCreation("owner","job","wrong").reason,"CUSTODY_COMMAND_MISMATCH");
 assert.equal(r.resumeCreation("owner","job","create").status,"RECORDED");
 assert.equal(r.create("owner","job",request,"create").status,"DUPLICATE");
 assert.equal(r.create("owner","job",{...request,config:{...grid,initialUsd:999}},"create").reason,"CUSTODY_CONFLICT");
 const next=h.reopen();assert.equal(next.inspect("owner","job").record.state.status,"QUEUED");
 const j=next.dispatch("owner","job");assert.equal(j.status,"DISPATCHED");assert.equal((await j.result).record.state.status,"COMPLETED");
 assert.equal(h.reopen().inspect("owner","job").record.state.status,"COMPLETED");
});
test("expired active worker cannot be replayed from custody",async t=>{
 const h=setup(t),r=h.r;r.create("owner","job",request,"c");const j=r.dispatch("owner","job");assert.equal(j.status,"DISPATCHED");
 h.expire(j.record);assert.equal(r.reconcile("owner","job").record.state.status,"ORPHANED");await j.result;
 const next=h.reopen();assert.equal(next.retry("owner","job").reason,"ORPHAN_REQUIRES_TERMINATION_EVIDENCE");assert.equal(next.dispatch("owner","job").reason,"NOT_QUEUED");
});
test("tampered custody blocks dispatch and owner namespace stays separate",t=>{
 const h=setup(t),r=h.r;r.create("owner","job",request,"c");assert.equal(r.inspect("other","job").status,"NOT_FOUND");
 const raw=new DatabaseSync(h.path);raw.prepare("UPDATE research_requests SET payload=? WHERE owner=? AND job=?").run("{}","owner","job");raw.close();
 assert.equal(r.dispatch("owner","job").reason,"RECOVERY_STORAGE_OR_INTEGRITY_ERROR");
});
