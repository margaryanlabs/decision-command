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
import {openHelixEvidenceJournal} from "../src/domain/veto-helix-evidence-journal.mjs";
import {createHash} from "node:crypto";
const hash=x=>createHash("sha256").update(JSON.stringify(x),"utf8").digest("hex");
import {openHelixResearchRuntime} from "../src/domain/veto-helix-research-runtime.mjs";
import {readHelixCommandPage} from "../src/domain/veto-helix-command-read-model.mjs";
import {createHelixResearchGateway} from "../src/domain/veto-helix-research-gateway.mjs";
const A="11111111-1111-4111-8111-111111111111",B="22222222-2222-4222-8222-222222222222";
const req=(query="",token="a",method="GET")=>new Request("https://example.invalid/research"+query,{method,headers:token?{Authorization:"Bearer "+token}:{}});
function setup(t){const dir=mkdtempSync(join(tmpdir(),"helix-gateway-")),r=openHelixResearchRuntime(join(dir,"state.sqlite"));t.after(async()=>{await r.shutdown({mode:"CANCEL"});rmSync(dir,{recursive:true,force:true});});let reads=0;const deps={enabled:true,allowedOwners:[A],verifyUser:async q=>q.headers.get("authorization")==="Bearer a"?{id:A}:q.headers.get("authorization")==="Bearer b"?{id:B}:null,readPage:(owner,options)=>{reads++;return readHelixCommandPage(r,owner,options);}};return {r,deps,get reads(){return reads;}};}
test("disabled and missing dependencies deny before authentication",async t=>{const h=setup(t);const g=createHelixResearchGateway({...h.deps,enabled:false,verifyUser:()=>{throw Error("must not call");}});assert.equal((await g(req())).status,404);assert.equal((await createHelixResearchGateway({enabled:true})(req())).status,404);assert.equal(h.reads,0);});
test("method, query and owner spoof rejected before source read",async t=>{const h=setup(t),g=createHelixResearchGateway(h.deps);for(const q of ["?owner="+B,"?limit=17","?limit=1&limit=2","?after=bad%20id","?path=/tmp/db"]){assert.equal((await g(req(q))).status,400);}assert.equal((await g(req("","a","POST"))).status,405);assert.equal(h.reads,0);});
test("missing or invalid bearer and nonadmitted owner fail closed",async t=>{const h=setup(t),g=createHelixResearchGateway(h.deps);assert.equal((await g(req("",""))).status,401);assert.equal((await g(req("","invalid"))).status,401);assert.equal((await g(req("","b"))).status,403);assert.equal(h.reads,0);});
test("actual owner-scoped runtime page, bounded results and no cache",async t=>{const h=setup(t),g=createHelixResearchGateway(h.deps);h.r.create(A,"a",request,"a");h.r.create(A,"z",request,"z");h.r.create(B,"secret",request,"s");await h.r.dispatch(A,"a").result;const response=await g(req("?limit=1"));assert.equal(response.status,200);assert.equal(response.headers.get("cache-control"),"private, no-store");assert.equal(response.headers.get("vary"),"Authorization");const {page}=await response.json();assert.equal(page.ownerId,A);assert.equal(page.items[0].jobId,"a");assert.ok(page.items[0].result.computedRuns>0);assert.equal(page.nextCursor,"a");assert.equal(page.requestOwnerVerified,true);assert.equal(page.liveAuthorized,false);assert.equal(Object.hasOwn(page.items[0].result,"report"),false);assert.equal((await (await g(req("?after=a"))).json()).page.items[0].jobId,"z");});
test("wrong owner page and permission escalation rejected; extra fields stripped",async t=>{const h=setup(t);h.r.create(A,"a",request,"a");const original=readHelixCommandPage(h.r,A).page;for(const page of [{...original,ownerId:B},{...original,paperAuthorized:true}]){const g=createHelixResearchGateway({...h.deps,readPage:()=>({status:"READ",page})});assert.equal((await g(req())).status,503);}const g=createHelixResearchGateway({...h.deps,readPage:()=>({status:"READ",page:{...original,secret:"never",items:[{...original.items[0],request:"never"}]}})});const data=await (await g(req())).json();assert.equal(Object.hasOwn(data.page,"secret"),false);assert.equal(Object.hasOwn(data.page.items[0],"request"),false);});
test("source and verifier failure returns bounded unavailable response",async t=>{const h=setup(t);for(const overrides of [{verifyUser:()=>{throw Error("private");}},{readPage:()=>{throw Error("private");}},{readPage:()=>({status:"BLOCKED"})}]){const g=createHelixResearchGateway({...h.deps,...overrides});const r=await g(req());assert.equal(r.status,503);assert.equal((await r.text()).includes("private"),false);}});

test("gateway rejects contradictory job states and evidence digests",async t=>{
 const h=setup(t);h.r.create(A,"a",request,"a");
 const original=readHelixCommandPage(h.r,A).page,item=original.items[0];
 const read=async change=>createHelixResearchGateway({...h.deps,
  readPage:()=>({status:"READ",page:{...original,items:[{...item,...change}]}})})(req());
 for(const change of [
  {evidenceStatus:"OBSERVED_ONLY",evidenceSha256:null},
  {evidenceStatus:"ABSENT",evidenceSha256:"a".repeat(64)},
  {evidenceStatus:"INTEGRITY_ERROR",evidenceSha256:null},
  {diagnosis:"TERMINAL"},
  {diagnosis:"LOCAL_SETTLEMENT_PENDING",jobStatus:"RUNNING",localPending:false},
  {diagnosis:"UNTRACKED_LEASE_WAIT_OR_RECONCILE",jobStatus:"RUNNING",localPending:true},
  {diagnosis:"ORPHANED_NO_REPLAY"},
  {diagnosis:"STAGED_EXPLICIT_CREATE_REQUIRED"}
 ]){const response=await read(change);assert.equal(response.status,503);assert.equal((await response.json()).code,"SOURCE_INVALID");}
 assert.equal((await read({})).status,200);
});
