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
test("complete matrix covers every fold and matches underlying reference runs",()=>{
 const r=run();assert.ok(r);assert.equal(r.status,"COMPLETE");assert.equal(r.expectedRuns,12);assert.equal(r.computedRuns,12);
 for(const [i,s] of r.scenarios.entries()){
  assert.deepEqual(s.cells.map(c=>c.foldIndex),[1,2,3,4,5,6]);
  for(const c of s.cells){const ref=runHelixReferenceBacktest(manifest,rows,r.datasetSha256,plan,{...config,...costs[i],foldIndex:c.foldIndex});assert.equal(c.referenceIdentity,ref.identity);assert.equal(c.strategy.returnPct,ref.strategy.returnPct);assert.equal(c.excessReturnPct,ref.excessReturnPct);assert.match(c.resultSha256,/^[a-f0-9]{64}$/);}
  near(s.summary.meanReturnPct,s.cells.reduce((a,c)=>a+c.strategy.returnPct,0)/6);
  assert.equal(s.summary.worstReturnPct,Math.min(...s.cells.map(c=>c.strategy.returnPct)));
 }
});
test("cost stress retains negative outcomes and paired changes; independent capital not compounded",()=>{
 const r=run();assert.equal(r.scenarios[0].summary.positiveFolds,6);assert.equal(r.scenarios[1].summary.negativeFolds,6);assert.ok(r.comparisons[0].pairs.every(p=>p.returnDeltaPct<0));
 near(r.comparisons[0].meanReturnDeltaPct,r.scenarios[1].summary.meanReturnPct-r.scenarios[0].summary.meanReturnPct);
 assert.equal(r.portfolioReturnPct,null);assert.equal(r.selectedStrategy,null);assert.equal(r.statisticalSignificance,null);
});
test("one unavailable fold is retained and suppresses affected aggregate and comparison",()=>{
 const late=rows.map((b,i)=>i===242?{...b,publishedAt:at(244)}:b),r=run(late);assert.ok(r);assert.equal(r.status,"INCOMPLETE");assert.equal(r.expectedRuns,12);assert.equal(r.computedRuns,10);
 for(const s of r.scenarios){assert.equal(s.cells[0].status,"UNAVAILABLE");assert.equal(s.summary,null);assert.equal(s.cells.length,6);}
 assert.equal(r.comparisons[0].pairs[0].returnDeltaPct,null);assert.equal(r.comparisons[0].meanReturnDeltaPct,null);
});
test("flat no-trade results stay visible and holdout mutation leaves numerical diagnostics unchanged",()=>{
 const flat=rows.map(b=>({...b,open:100,close:100,high:101,low:99})),r=run(flat);assert.equal(r.scenarios[0].summary.noTradeFolds,6);assert.equal(r.scenarios[0].summary.flatFolds,6);
 const a=run(),b=run(rows.map((x,i)=>i>=440?{...x,open:x.open*2,close:x.close*2,high:x.high*2,low:x.low*2}:x));assert.notEqual(a.identity,b.identity);assert.deepEqual(a.scenarios.map(s=>s.summary),b.scenarios.map(s=>s.summary));assert.deepEqual(a.comparisons,b.comparisons);
});
test("rejects invalid and nonmonotone cost schedules, unsupported inputs and excess work",()=>{
 for(const c of [{scenarios:[costs[0]]},{scenarios:[costs[0],costs[0]]},{scenarios:[costs[1],costs[0]]},{scenarios:[costs[0],{...costs[1],feeBps:0}]},{scenarios:[costs[0],{...costs[1],feeBps:NaN}]},{holdingBars:5},{exposurePct:26}])assert.equal(run(rows,{...config,...c}),null);
 assert.equal(run(rows,config,{...manifest,datasetKind:"ARCHIVED_RESEARCH"}),null);assert.equal(run(rows,config,manifest,plan,"a".repeat(64)),null);
 const bigRows=Array.from({length:1500},(_,i)=>({...rows[0],openTime:at(i),closeTime:at(i+1)-1,publishedAt:at(i+1)}));assert.equal(run(bigRows,config,{...manifest,end:at(1500),acquiredAt:at(1501)},{...plan,datasetEnd:at(1500),asOf:at(1501)}),null);
});
test("report is deterministic, immutable and never authorizes execution",()=>{
 const a=run();assert.deepEqual(a,run());assert.ok(Object.isFrozen(a)&&Object.isFrozen(a.scenarios[0].cells[0].strategy.costs)&&Object.isFrozen(a.comparisons[0].pairs));for(const k of ["holdoutEvaluated","validatedProfitability","paperAuthorized","liveAuthorized"])assert.equal(a[k],false);
 assert.notEqual(a.identity,run(rows,{...config,lookbackBars:2}).identity);
});
