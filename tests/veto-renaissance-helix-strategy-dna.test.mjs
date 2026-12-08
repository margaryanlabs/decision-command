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
import {deriveHelixStrategyDna} from "../src/domain/veto-helix-strategy-dna.mjs";
const dna=(p,r=rows,m=manifest,d=sha,code=descriptor.declaredImplementationSha)=>deriveHelixStrategyDna(p,m,r,d,code);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} != ${b}`);
test("DNA uses actual complete fold receipts, normalized costs, dispersion and opportunity counts",()=>{
 const p=make(),d=dna(p);assert.ok(d);assert.equal(d.status,"COMPLETE");assert.equal(d.passportSha256,p.passportSha256);
 for(const [i,s] of p.report.scenarios.entries()){
  const a=d.profiles[i],m=a.metrics,rs=s.cells.map(c=>c.strategy.returnPct),avg=rs.reduce((a,b)=>a+b,0)/rs.length;
  near(m.meanFoldReturnPct,avg);near(m.foldReturnPopulationDispersionPct,Math.sqrt(rs.reduce((a,x)=>a+(x-avg)**2,0)/rs.length));
  assert.equal(m.tradeCount,s.cells.reduce((a,c)=>a+c.strategy.tradeCount,0));assert.equal(m.decisionOpportunities,s.cells.reduce((a,c)=>a+c.decisionCount,0));near(m.tradeOpportunityFraction,m.tradeCount/m.decisionOpportunities);
  for(const [field,key] of [["meanFeesPctOfStartingCapital","feesUsd"],["meanSlippagePctOfStartingCapital","slippageUsd"],["meanAssumedFundingDebitPctOfStartingCapital","modeledFundingDebitUsd"]])near(m[field],s.cells.reduce((a,c)=>a+c.strategy.costs[key]/policy.initialUsd*100,0)/s.cells.length);
  assert.equal(m.worstOpenMarkDrawdownPct,s.summary.worstOpenMarkDrawdownPct);
 }
});
test("paired stress retains sign reversals and exact percentage-point change",()=>{
 const p=make(),d=dna(p);assert.equal(d.profiles[0].metrics.positiveFoldFraction,1);assert.equal(d.profiles[1].metrics.negativeFoldFraction,1);const s=d.stress[0];assert.equal(s.metrics.positiveToNonPositiveFoldCount,6);assert.equal(s.metrics.fractionFoldsWithLowerReturn,1);near(s.metrics.meanReturnChangePercentagePoints,p.report.comparisons[0].meanReturnDeltaPct);near(s.metrics.worstReturnChangePercentagePoints,Math.min(...p.report.comparisons[0].pairs.map(x=>x.returnDeltaPct)));
});
test("incomplete runs suppress metrics instead of discarding unknown folds",()=>{
 const late=rows.map((b,i)=>i===242?{...b,publishedAt:at(244)}:b),hash=helixDatasetDigest(manifest,late),p=make(late,manifest,hash),d=dna(p,late,manifest,hash);assert.ok(d);assert.equal(d.status,"INCOMPLETE");for(const s of d.profiles){assert.equal(s.metrics,null);assert.deepEqual(s.coverage,{expectedFolds:6,computedFolds:5,unavailableFolds:1});}assert.equal(d.stress[0].computedPairs,5);assert.equal(d.stress[0].metrics,null);
});
test("flat cash has zero dispersion and trading costs, not a fabricated score",()=>{
 const flat=rows.map(b=>({...b,open:100,close:100,high:101,low:99})),sha=helixDatasetDigest(manifest,flat),d=dna(make(flat,manifest,sha),flat,manifest,sha);assert.ok(d);for(const s of d.profiles){const m=s.metrics;assert.equal(m.flatFoldFraction,1);assert.equal(m.noTradeFoldFraction,1);assert.equal(m.tradeOpportunityFraction,0);assert.equal(m.foldReturnPopulationDispersionPct,0);assert.equal(m.meanFeesPctOfStartingCapital,0);}for(const k of ["empiricalMarketExposure","sharpe","sortino","tailRisk","statisticalSignificance","compositeScore","portfolioReturnPct"])assert.equal(d[k],null);
});
test("replay rejects altered reports even with recomputed hashes, wrong data or code",()=>{
 const p=JSON.parse(JSON.stringify(make()));p.report.scenarios[0].summary.meanReturnPct=999;p.reportSha256=hash(p.report);const {passportSha256,...body}=p;p.passportSha256=hash(body);assert.equal(dna(p),null);assert.equal(dna(make(),rows,manifest,sha,"b".repeat(40)),null);assert.equal(dna(make(),rows,manifest,"b".repeat(64)),null);assert.equal(dna(null),null);
});
test("DNA deterministic, immutable, bound to revision; never grants execution",()=>{
 const p=make(),d=dna(p);assert.deepEqual(d,dna(JSON.parse(JSON.stringify(p))));const {dnaSha256,...body}=d;assert.equal(dnaSha256,hash(body));assert.ok(Object.isFrozen(d)&&Object.isFrozen(d.profiles[0].metrics)&&Object.isFrozen(d.stress[0].metrics));assert.notEqual(dna(make(rows,manifest,sha,plan,policy,{...descriptor,revision:2})).dnaSha256,dnaSha256);for(const k of ["holdoutEvaluated","implementationAttested","datasetVerified","validatedProfitability","paperAuthorized","liveAuthorized"])assert.equal(d[k],false);
});
