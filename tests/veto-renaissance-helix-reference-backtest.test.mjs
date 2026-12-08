import test from "node:test";
import assert from "node:assert/strict";
import {helixDatasetDigest} from "../src/domain/veto-helix-dataset-admission.mjs";
import {runHelixReferenceBacktest} from "../src/domain/veto-helix-reference-backtest.mjs";
const step=86400000,start=Date.UTC(2022,0,1),at=i=>start+i*step;
const manifest={datasetId:"fixture",revision:"1",sourceReceiptId:"source-fixture",rightsReceiptId:"rights-fixture",symbol:"BTC",venue:"BINANCE_USDM",sourceId:"Binance/klines",datasetKind:"SYNTHETIC",researchRightsDeclared:true,start,end:at(500),intervalMs:step,acquiredAt:at(501)};
const rows=Array.from({length:500},(_,i)=>({openTime:at(i),closeTime:at(i+1)-1,publishedAt:at(i+1),open:100+i,high:102+i,low:99+i,close:101+i,volume:10}));
const plan={datasetStart:start,datasetEnd:at(500),asOf:at(501),intervalMs:step,trainBars:201,validationBars:30,testBars:30,holdoutBars:60,horizonBars:5,embargoBars:5,strideBars:30};
const config={foldIndex:1,lookbackBars:1,holdingBars:2,initialUsd:1000,exposurePct:25,feeBps:10,slippageBps:10,fundingStressBpsPerBar:5};
const run=(r=rows,c=config,m=manifest,p=plan,d=helixDatasetDigest(m,r))=>runHelixReferenceBacktest(m,r,d,p,c);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
test("next-grid entry and exit, manual cost and PnL reconciliation, equal benchmark",()=>{
 const r=run();assert.ok(r);const t=r.strategy.trades[0];assert.equal(r.decisionCount,6);assert.equal(t.decisionAt,at(243));assert.equal(t.entryAt,at(244));assert.equal(t.exitAt,at(246));
 const q=250/(344*1.001),gross=2*q,fees=.001*(250+346*.999*q),slip=(344*.001+346*.001)*q,funding=.25;
 near(t.quantity,q);near(t.grossPnlUsd,gross);near(t.feesUsd,fees);near(t.slippageUsd,slip);near(t.modeledFundingDebitUsd,funding);near(t.netPnlUsd,gross-fees-slip-funding);near(t.balanceUsd,1000+t.netPnlUsd);
 assert.deepEqual(r.strategy,r.benchmark);near(r.excessReturnPct,0);near(r.strategy.endingUsd,1000+r.strategy.trades.reduce((s,t)=>s+t.netPnlUsd,0));
});
test("flat series yields cash strategy and cost-bearing benchmark, drawdown at open marks",()=>{
 const flat=rows.map(r=>({...r,open:100,close:100,high:101,low:99}));const r=run(flat);assert.ok(r);assert.equal(r.strategy.tradeCount,0);assert.equal(r.strategy.endingUsd,1000);assert.equal(r.strategy.maxDrawdownPct,0);assert.ok(r.benchmark.endingUsd<1000);assert.ok(r.benchmark.maxDrawdownPct>0);assert.equal(r.strategy.equityCurve.length,30);
});
test("later prices never affect first decision, final holdout prices never affect results",()=>{
 const a=run(),changed=rows.map((r,i)=>i>=440?{...r,open:r.open*2,close:r.close*2,low:r.low*2,high:r.high*2}:r),b=run(changed);assert.ok(a&&b);assert.deepEqual(a.strategy,b.strategy);assert.deepEqual(a.benchmark,b.benchmark);assert.notEqual(a.identity,b.identity);
 const shock=rows.map((r,i)=>i===244?{...r,open:800,high:900}:r),c=run(shock);assert.ok(c);assert.equal(c.strategy.trades[0].decisionAt,a.strategy.trades[0].decisionAt);assert.equal(c.strategy.trades[0].entryReference,800);assert.ok(c.strategy.trades[0].netPnlUsd<0);
});
test("invalid costs, horizon, unverified archival data and late publication fail closed",()=>{
 for(const patch of [{feeBps:-1},{slippageBps:NaN},{fundingStressBpsPerBar:undefined},{exposurePct:26},{holdingBars:5},{lookbackBars:30},{foldIndex:0}])assert.equal(run(rows,{...config,...patch}),null);
 assert.equal(run(rows,config,{...manifest,datasetKind:"ARCHIVED_RESEARCH"}),null);assert.equal(run(rows,config,manifest,plan,"a".repeat(64)),null);
 assert.equal(run(rows.map((r,i)=>i===242?{...r,publishedAt:at(244)}:r)),null);
});
test("immutable repeatable audit, explicit synthetic classification and no authority",()=>{
 const a=run();assert.deepEqual(a,run());assert.ok(Object.isFrozen(a)&&Object.isFrozen(a.strategy.trades[0])&&Object.isFrozen(a.strategy.equityCurve));for(const k of ["sourceAttested","datasetVerified","validatedProfitability","paperAuthorized","liveAuthorized"])assert.equal(a[k],false);
 assert.notEqual(a.identity,run(rows,{...config,feeBps:11}).identity);assert.match(a.fundingModel,/NOT_SETTLED_FUNDING/);
});
