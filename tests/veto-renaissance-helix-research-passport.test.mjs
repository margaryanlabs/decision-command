import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {helixDatasetDigest} from "../src/domain/veto-helix-dataset-admission.mjs";
import {createHelixResearchPassport,replayHelixResearchPassport} from "../src/domain/veto-helix-research-passport.mjs";
const step=86400000,start=Date.UTC(2022,0,1),at=i=>start+i*step;
const manifest={datasetId:"fixture",revision:"1",sourceReceiptId:"source-fixture",rightsReceiptId:"rights-fixture",symbol:"BTC",venue:"BINANCE_USDM",sourceId:"Binance/klines",datasetKind:"SYNTHETIC",researchRightsDeclared:true,start,end:at(500),intervalMs:step,acquiredAt:at(501)};
const rows=Array.from({length:500},(_,i)=>({openTime:at(i),closeTime:at(i+1)-1,publishedAt:at(i+1),open:100+i,high:102+i,low:99+i,close:101+i,volume:10}));
const plan={datasetStart:start,datasetEnd:at(500),asOf:at(501),intervalMs:step,trainBars:201,validationBars:30,testBars:30,holdoutBars:60,horizonBars:5,embargoBars:5,strideBars:30};
const policy={lookbackBars:1,holdingBars:2,initialUsd:1000,exposurePct:25,scenarios:[{feeBps:1,slippageBps:1,fundingStressBpsPerBar:0},{feeBps:100,slippageBps:100,fundingStressBpsPerBar:100}]};
const descriptor={researchId:"fixture-study",revision:1,hypothesis:"Rising closes may survive modeled costs",declaredImplementationSha:"a".repeat(40),createdAt:at(502)};
const sha=helixDatasetDigest(manifest,rows),hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const make=(r=rows,m=manifest,d=sha,p=plan,c=policy,desc=descriptor)=>createHelixResearchPassport(m,r,d,p,c,desc);
const replay=(p,r=rows,m=manifest,d=sha,code=descriptor.declaredImplementationSha)=>replayHelixResearchPassport(p,m,r,d,code);
test("passport binds actual robustness result, declared version and canonical inputs",()=>{
 const p=make();assert.ok(p);assert.equal(p.status,"COMPLETE");assert.equal(p.report.computedRuns,12);assert.equal(p.dataset.sha256,sha);assert.equal(p.reportSha256,hash(p.report));const {passportSha256,...body}=p;assert.equal(passportSha256,hash(body));assert.deepEqual(make(),p);assert.ok(replay(JSON.parse(JSON.stringify(p))));assert.ok(Object.isFrozen(p)&&Object.isFrozen(p.descriptor)&&Object.isFrozen(p.policy.scenarios[0])&&Object.isFrozen(p.report.scenarios[0].cells));
});
test("negative and incomplete results remain visible and replayable",()=>{
 const p=make();assert.equal(p.report.scenarios[1].summary.negativeFolds,6);
 const late=rows.map((b,i)=>i===242?{...b,publishedAt:at(244)}:b),d=helixDatasetDigest(manifest,late),q=make(late,manifest,d);assert.equal(q.status,"INCOMPLETE");assert.equal(q.report.computedRuns,10);assert.equal(q.report.scenarios[0].summary,null);assert.ok(replay(q,late,manifest,d));
});
test("tampering rejected even with recalculated unkeyed hashes",()=>{
 const p=JSON.parse(JSON.stringify(make()));p.report.scenarios[0].summary.meanReturnPct=12345;p.reportSha256=hash(p.report);const {passportSha256,...body}=p;p.passportSha256=hash(body);assert.equal(replay(p),false);
 const q={...make(),liveAuthorized:true};assert.equal(replay(q),false);assert.equal(replay({...make(),extra:"unbound"}),false);
});
test("independent expected dataset and declared code must match; policy and revision affect identity",()=>{
 const p=make(),changed=rows.map((r,i)=>i===499?{...r,volume:11}:r);assert.equal(replay(p,changed),false);assert.equal(replay(p,rows,manifest,"b".repeat(64)),false);assert.equal(replay(p,rows,manifest,sha,"b".repeat(40)),false);
 assert.notEqual(make(rows,manifest,sha,plan,{...policy,lookbackBars:2}).passportSha256,p.passportSha256);assert.notEqual(make(rows,manifest,sha,plan,policy,{...descriptor,revision:2}).passportSha256,p.passportSha256);
});
test("malformed descriptor and unsupported experiment fail closed; no authority claims",()=>{
 for(const patch of [{revision:0},{hypothesis:" "},{researchId:""},{declaredImplementationSha:"main"},{createdAt:at(500)}])assert.equal(make(rows,manifest,sha,plan,policy,{...descriptor,...patch}),null);
 assert.equal(make(rows,manifest,sha,plan,{...policy,scenarios:[]}),null);assert.equal(replay(null),false);
 const p=make();for(const k of ["holdoutEvaluated","implementationAttested","sourceAttested","rightsVerified","datasetVerified","modelFrozen","validatedProfitability","paperAuthorized","liveAuthorized"])assert.equal(p[k],false);
});
