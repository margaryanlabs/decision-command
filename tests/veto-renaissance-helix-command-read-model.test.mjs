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
function setup(t){const dir=mkdtempSync(join(tmpdir(),"helix-command-")),path=join(dir,"state.sqlite"),r=openHelixResearchRuntime(path);t.after(async()=>{await r.shutdown({mode:"CANCEL"});rmSync(dir,{recursive:true,force:true});});return r;}
test("local command page counts only current page; no raw request or fabricated results",t=>{const r=setup(t);r.create("owner","a",request,"a");r.create("owner","b",request,"b");r.create("other","c",request,"c");const p=readHelixCommandPage(r,"owner",{limit:1}).page;assert.equal(p.countScope,"CURRENT_PAGE_ONLY");assert.deepEqual(p.counts,{staged:0,queued:1,active:0,attention:0,terminal:0});assert.equal(p.nextCursor,"a");assert.equal(p.items[0].result,null);assert.equal(Object.hasOwn(p.items[0],"events"),false);assert.equal(p.authenticationVerified,false);assert.equal(p.paperAuthorized,false);assert.equal(readHelixCommandPage(r,"owner",{after:"a"}).page.items[0].jobId,"b");assert.equal(readHelixCommandPage(r,"absent").page.items.length,0);});
test("actual synthetic computation exposes bounded receipt-backed run counts only",async t=>{const r=setup(t);r.create("owner","a",request,"a");const j=r.dispatch("owner","a");assert.equal(readHelixCommandPage(r,"owner").page.counts.active,1);await j.result;const p=readHelixCommandPage(r,"owner").page;assert.equal(p.counts.terminal,1);const result=p.items[0].result;assert.ok(result);assert.equal(result.computedRuns,result.expectedRuns);assert.ok(result.expectedRuns>0);assert.equal(result.classification,"SYNTHETIC_DEVELOPMENT_GRID_DIAGNOSTICS");assert.equal(Object.hasOwn(result,"report"),false);assert.equal(p.validatedProfitability,false);});
test("changed state during projection is flagged, never exposed as a verified result",t=>{const r=setup(t);r.create("owner","a",request,"a");const p=readHelixCommandPage({listJobs:r.listJobs,inspect:()=>({status:"MATCHED",record:{headSha256:"b".repeat(64)}})},"owner").page;assert.equal(p.items[0].diagnosis,"REFRESH_REQUIRED");assert.equal(p.items[0].result,null);assert.equal(p.counts.attention,1);});
test("closed runtime and invalid owner are unavailable, not empty successful pages",async t=>{const r=setup(t);assert.equal(readHelixCommandPage(r,"bad owner").status,"BLOCKED");await r.shutdown();assert.deepEqual(readHelixCommandPage(r,"owner"),{status:"BLOCKED",reason:"RUNTIME_CLOSED",page:null});});

test("inventory owner cannot be relabelled and mismatched records cannot be certified",t=>{
 const r=setup(t);r.create("owner","a",request,"a");r.create("other","b",request,"b");
 const wrong=readHelixCommandPage({listJobs:()=>r.listJobs("other"),inspect:r.inspect},"owner");
 assert.deepEqual(wrong,{status:"BLOCKED",reason:"INVENTORY_OWNER_MISMATCH",page:null});
 const x=r.inspect("owner","a");
 for(const patch of [{ownerId:"other"},{jobId:"b"},{version:x.record.version+1},{state:{...x.record.state,status:"COMPLETED"}}]){
  const p=readHelixCommandPage({listJobs:r.listJobs,inspect:()=>({...x,record:{...x.record,...patch}})},"owner").page;
  assert.equal(p.items[0].diagnosis,"REFRESH_REQUIRED");
  assert.equal(p.items[0].result,null);assert.equal(p.counts.attention,1);
 }
});
