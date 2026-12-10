import test from "node:test";
import assert from "node:assert/strict";
import {helixDatasetDigest,admitHelixExperiment} from "../src/domain/veto-helix-dataset-admission.mjs";
const step=86400000,start=Date.UTC(2022,0,1),at=i=>start+i*step;
const manifest={datasetId:"fixture",revision:"1",sourceReceiptId:"source-fixture",rightsReceiptId:"rights-fixture",symbol:"BTC",venue:"BINANCE_USDM",sourceId:"Binance/klines",datasetKind:"SYNTHETIC",researchRightsDeclared:true,start,end:at(500),intervalMs:step,acquiredAt:at(501)};
const rows=Array.from({length:500},(_,i)=>({openTime:at(i),closeTime:at(i+1)-1,publishedAt:at(i+1),open:100+i,high:102+i,low:99+i,close:101+i,volume:10}));
const plan={datasetStart:start,datasetEnd:at(500),asOf:at(501),intervalMs:step,trainBars:201,validationBars:30,testBars:30,holdoutBars:60,horizonBars:5,embargoBars:5,strideBars:30};
const sha=helixDatasetDigest(manifest,rows),admit=(m=manifest,r=rows,d=sha,p=plan)=>admitHelixExperiment(m,r,d,p);
const patch=(i,changes)=>rows.map((r,j)=>j===i?{...r,...changes}:r);
test("canonical digest binds content, metadata and plan identity",()=>{
 assert.match(sha,/^[a-f0-9]{64}$/);const a=admit();assert.ok(a);assert.equal(a.contentIntegrityMatched,true);assert.equal(admit().identity,a.identity);
 assert.notEqual(helixDatasetDigest({...manifest,revision:"2"},rows),sha);assert.notEqual(helixDatasetDigest(manifest,patch(5,{volume:11})),sha);
 assert.equal(admit(manifest,patch(5,{volume:11})),null);assert.equal(admit({...manifest,revision:"2"}),null);assert.equal(admit(manifest,rows,"a".repeat(64)),null);
 assert.notEqual(admit(manifest,rows,sha,{...plan,strideBars:31}).identity,a.identity);
});
test("rejects malformed, incomplete, future, rightsless and unaligned data",()=>{
 for(const r of [rows.slice(1),[...rows.slice(0,-1),rows[0]],patch(5,{publishedAt:at(5)}),patch(5,{publishedAt:at(502)}),patch(5,{closeTime:at(6)}),patch(5,{low:0}),patch(5,{high:1}),patch(5,{volume:-1}),patch(5,{open:Infinity})])assert.equal(helixDatasetDigest(manifest,r),null);
 for(const m of [{...manifest,researchRightsDeclared:false},{...manifest,rightsReceiptId:""},{...manifest,venue:"UNKNOWN"},{...manifest,start:start+1}])assert.equal(helixDatasetDigest(m,rows),null);
 assert.equal(admit(manifest,rows,sha,{...plan,asOf:at(500)}),null);assert.equal(admit(manifest,rows,sha,{...plan,datasetEnd:at(499)}),null);
});
test("development access enforces exact phase and excludes embargo, future and holdout",()=>{
 const a=admit();assert.ok(a);const read=a.readDevelopmentHistory;
 assert.deepEqual(read(1,"train",at(0)),[]);assert.deepEqual(read(1,"train",at(3)),rows.slice(0,3));
 const w=a.plan.folds[0].validation;assert.deepEqual(read(1,"validation",w.start+2*step),rows.slice(206,208));
 for(const [f,p,t] of [[1,"holdout",at(441)],[1,"train",at(196)],[1,"train",at(3)+1],[1,"validation",at(205)],[0,"train",at(3)],[1,"developmentTest",at(440)]])assert.equal(read(f,p,t),null);
 assert.equal("rows" in a,false);assert.equal("readHoldout" in a,false);
});
test("late declared publication fails closed until observable",()=>{
 const late=patch(1,{publishedAt:at(4)}),d=helixDatasetDigest(manifest,late),a=admit(manifest,late,d);assert.ok(a);
 assert.equal(a.readDevelopmentHistory(1,"train",at(2)),null);assert.equal(a.readDevelopmentHistory(1,"train",at(3)),null);assert.equal(a.readDevelopmentHistory(1,"train",at(4)).length,4);
});
test("snapshot is immutable; integrity never implies source verification or execution",()=>{
 const mutable=rows.map(r=>({...r})),m={...manifest},a=admit(m,mutable);assert.ok(a);mutable[0].close=999;m.symbol="ETH";
 const prefix=a.readDevelopmentHistory(1,"train",at(1));assert.equal(prefix[0].close,101);assert.equal(a.manifest.symbol,"BTC");assert.ok(Object.isFrozen(a)&&Object.isFrozen(prefix)&&Object.isFrozen(prefix[0])&&Object.isFrozen(a.manifest));
 for(const k of ["sourceAttested","rightsVerified","publicationClocksVerified","datasetVerified","modelFrozen","validationExecuted","validatedProfitability","paperAuthorized","liveAuthorized"])assert.equal(a[k],false);
});
