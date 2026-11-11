/** Fixed protocol published in cd35350a BEFORE new capture. Research only.
 * Public retrospective candles cannot establish independent point-in-time OOS.
 */
import {createHash} from "node:crypto";
import {mkdirSync,readFileSync,writeFileSync,existsSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {validateValidationCandles,validateStrategies} from "../src/domain/veto-charts-v113-validation.ts";
import {observeDonchianResearch} from "../src/domain/veto-charts-donchian-research.ts";
const root=fileURLToPath(new URL("../",import.meta.url));
const protocolBytes=readFileSync(root+"docs/charts-release/research/DONCHIAN_REVIEW_PROTOCOL_20261111.json");
if(createHash("sha256").update(protocolBytes).digest("hex")!=="e8c0eb79d2605340c58f0bee3a965af2ceebbc5fd914492f8161076f86751d65")
 throw Error("FROZEN_PROTOCOL_CHANGED_CREATE_A_NEW_VERSION");
const protocol=JSON.parse(protocolBytes);
const sha=v=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const HOUR=3_600_000,start=Date.parse(protocol.captureStart),end=Date.parse(protocol.captureEndExclusive);
const directory=root+"tests/fixtures/strategy-registry-expanded/";
export function decodeExpandedCapture(capture,symbol){
 const req=capture?.request?.req;
 if(capture?.source!==protocol.source||capture.protocolId!==protocol.id||capture.protocolCommit!=="cd35350a"||req?.coin!==symbol||req.interval!=="1h"||
   req.startTime!==start||req.endTime!==end-1||!Number.isSafeInteger(capture.receivedAt)||capture.receivedAt<end||
   !Array.isArray(capture.rows)||capture.rows.length!==(end-start)/HOUR||capture.rowsSha256!==sha(capture.rows))
   throw Error("EXPANDED_SOURCE_IDENTITY_OR_COVERAGE_BLOCKED");
 const bars=capture.rows.map((r,i)=>{
  if(r?.s!==symbol||r.i!=="1h"||r.t!==start+i*HOUR||r.T!==r.t+HOUR-1||
    ![r.o,r.h,r.l,r.c,r.v].every(x=>typeof x==="string"&&x.trim()!=="")||!Number.isInteger(r.n))
    throw Error("EXPANDED_SOURCE_ROW_BLOCKED");
  return {openTime:r.t,closeTime:r.T,open:Number(r.o),high:Number(r.h),low:Number(r.l),close:Number(r.c),volume:Number(r.v),trades:r.n};
 });
 for(let i=0;i<bars.length;i+=499){
  const chunk=validateValidationCandles(bars.slice(i,i+500),HOUR,end);
  if(!chunk.valid)throw Error("EXPANDED_SOURCE_OHLCV_BLOCKED: "+chunk.reason);
 }
 return bars;
}
export async function captureExpandedHistory(){
 mkdirSync(directory,{recursive:true});
 for(const symbol of protocol.market){
  const path=directory+symbol.toLowerCase()+"-1h-20260601-20261019.json";
  if(existsSync(path))throw Error("REFUSE_TO_OVERWRITE_EXPANDED_CAPTURE");
  const request={type:"candleSnapshot",req:{coin:symbol,interval:"1h",startTime:start,endTime:end-1}};
  const response=await fetch(protocol.source,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(request),signal:AbortSignal.timeout(25000)});
  if(!response.ok)throw Error("EXPANDED_HISTORY_BLOCKED_HTTP_"+response.status);
  const rows=await response.json(),capture={source:protocol.source,protocolId:protocol.id,
   protocolCommit:"cd35350a",request,receivedAt:Date.now(),rowsSha256:sha(rows),rows};
  const bars=decodeExpandedCapture(capture,symbol);
  writeFileSync(path,JSON.stringify(capture)+"\n",{flag:"wx"});
  console.log(JSON.stringify({symbol,closedBars:bars.length,firstAt:bars[0].openTime,lastAt:bars.at(-1).closeTime,
    status:"RECORDED_RETROSPECTIVE_NOT_POINT_IN_TIME_ARCHIVE",rowsSha256:capture.rowsSha256}));
 }
}
const sum=xs=>xs.reduce((a,b)=>a+b,0),mean=xs=>sum(xs)/xs.length;
export function uncertainty(values,seedText){
 if(!values.length||values.some(x=>!Number.isFinite(x)))throw Error("INVALID_UNCERTAINTY_SAMPLE");
 // The existing education bootstrap is private and bound to a different
 // protocol (10 pairs/90%). Reuse its deterministic LCG method offline;
 // here each indivisible block is a predeclared 240h evaluation unit.
 let seed=parseInt(sha(seedText).slice(0,8),16)>>>0;
 const samples=[];
 for(let b=0;b<protocol.uncertainty.resamples;b++){
  let total=0;
  for(let i=0;i<values.length;i++){
   seed=(Math.imul(1664525,seed)+1013904223)>>>0;
   total+=values[Math.floor(seed/4294967296*values.length)];
  }
  samples.push(total/values.length);
 }
 samples.sort((a,b)=>a-b);
 const quantile=q=>{const p=(samples.length-1)*q,l=Math.floor(p);return samples[l]+(samples[Math.ceil(p)]-samples[l])*(p-l);};
 return {unitCount:values.length,mean:mean(values),exploratory95:[quantile(.025),quantile(.975)],
  resamples:protocol.uncertainty.resamples,independenceEstablished:false,
  interpretation:"DESCRIPTIVE_RESAMPLING_NOT_CONFIRMED_CONFIDENCE_COVERAGE"};
}
export function adjustedSignTest(values){
 if(!values.length||values.length>16||values.some(x=>!Number.isFinite(x)))throw Error("INVALID_SIGN_TEST_SAMPLE");
 const observed=sum(values),n=2**values.length;
 let atLeast=0;
 for(let mask=0;mask<n;mask++){
  const total=sum(values.map((x,i)=>x*((mask&(1<<i))?1:-1)));
  if(total>=observed-1e-12)atLeast++;
 }
 const p=atLeast/n;
 return {oneSidedExploratoryP:p,bonferroniP:Math.min(1,p*protocol.multipleTesting.comparisons),
  familySize:protocol.multipleTesting.comparisons,signSymmetryAndIndependenceEstablished:false,
  confirmsEdge:false};
}
function adverseOhlcBound(row,bars){
 let worst=0;
 for(const fold of row.folds){
  let balance=fold.startEquity,peak=balance;
  for(const t of row.trades.filter(t=>t.fold===fold.index)){
   const held=bars.filter(b=>b.openTime>=t.entryAt&&b.openTime<=t.exitAt);
   const qty=t.notional/t.entryPrice;
   // Full entry/exit bars and an impossible high-before-low ordering can
   // overstate exposure after a stop. This is a bound, not an equity path.
   const high=Math.max(t.entryPrice,...held.map(b=>b.high));
   const low=Math.min(t.entryPrice,...held.map(b=>b.low));
   peak=Math.max(peak,balance+qty*(high-t.entryPrice));
   const adverse=balance+qty*(low-t.entryPrice)-t.feesUsd-Math.max(0,t.estimatedFundingUsd);
   worst=Math.max(worst,(peak-adverse)/peak*100);
   balance+=t.netUsd;
   peak=Math.max(peak,balance);
   worst=Math.max(worst,(peak-balance)/peak*100);
  }
 }
 return worst;
}
export function evaluateExpandedHistory(){
 // Bind this review to the exact committed protocol file as well as its ID.
 const output={protocolId:protocol.id,protocolCommit:"cd35350a",engineVersion:null,
  protocolFileSha256:createHash("sha256").update(readFileSync(root+"docs/charts-release/research/DONCHIAN_REVIEW_PROTOCOL_20261111.json")).digest("hex"),
  status:"RETROSPECTIVE_RESEARCH_ONLY",realTrading:false,forwardPaperAdmission:"BLOCKED",
  independentOos:"MISSING_POINT_IN_TIME_ARCHIVE",winnerSelection:"NONE_ALL_CONFIGURATIONS_RETAINED",
  limitations:[...protocol.limitations,"ONLY_FOUR_240H_HOLDOUT_BLOCKS_PER_ASSET",
   "FOLD_EQUITY_RESETS_NOT_A_CONTINUOUS_ACCOUNT_RETURN_OR_FULL_LIFETIME_DRAWDOWN",
   "FUNDING_IS_FLAT_ASSUMPTION_NOT_OBSERVED_PAYMENTS",
   "OHLC_BOUND_NOT_OBSERVED_INTRABAR_EQUITY",
   "BOOTSTRAP_AND_SIGN_TEST_DEPENDENCE_ASSUMPTIONS_UNVERIFIED"],sources:[],configurations:[]};
 for(const symbol of protocol.market){
  const file=symbol.toLowerCase()+"-1h-20260601-20261019.json";
  const capture=JSON.parse(readFileSync(directory+file));
  const bars=decodeExpandedCapture(capture,symbol);
  output.sources.push({symbol,file:"tests/fixtures/strategy-registry-expanded/"+file,
   rowsSha256:capture.rowsSha256,receivedAt:capture.receivedAt,closedBars:bars.length,
   firstAt:bars[0].openTime,lastAt:bars.at(-1).closeTime});
  for(const channelBars of protocol.parameterGrid.channelBars)
   for(const minimumAdx of protocol.parameterGrid.minimumAdx)
    for(const [costName,costs] of Object.entries(protocol.costScenarios)){
     const variant={channelBars,minimumAdx},key=[symbol,channelBars,minimumAdx,costName].join(":"),units=[];
     const contextCounts={};
     for(let offset=240;offset<bars.length;offset+=240){
      const slice=bars.slice(offset-240,offset+240),asOf=slice.at(-1).closeTime+1;
      if(slice.length!==480)throw Error("INCOMPLETE_PREDECLARED_UNIT");
      const report=validateStrategies(slice,{symbol,interval:"1h",asOf,costs,includeDonchian:true,researchVariant:variant});
      if(report.status!=="RESEARCH_ONLY")throw Error("PREDECLARED_UNIT_BLOCKED:"+report.reason);
      output.engineVersion=report.engineVersion;
      const row=report.results.find(x=>x.strategy==="DONCHIAN_20"),control=report.results.find(x=>x.strategy==="BUY_HOLD");
      const at=bars[offset].openTime;
      const segment=at<Date.parse(protocol.segments.train[1])?"train":
       at<Date.parse(protocol.segments.validation[1])?"validation":"untouchedChronologicalHoldout";
      for(let i=240;i<480;i++){
       const observation=observeDonchianResearch(slice.slice(0,i+1),slice[i].closeTime+1,variant);
       contextCounts[observation.reason]=(contextCounts[observation.reason]??0)+1;
      }
      units.push({segment,startAt:at,endAt:slice.at(-1).closeTime,
       strategyVersion:report.strategyVersions.DONCHIAN_20,
       closedTrades:row.closedTrades,sumNetAcrossResetFoldsUsd:row.sumNetUsd,
       meanFoldReturnPct:row.meanFoldReturnPct,buyHoldMeanFoldReturnPct:control.meanFoldReturnPct,
       deltaVsBuyHoldPp:row.meanFoldReturnPct-control.meanFoldReturnPct,
       maxBarCloseAndFinalSettlementDrawdownPct:row.maxDrawdownPct,
       conservativeAdverseOhlcDrawdownBoundPct:adverseOhlcBound(row,slice),
       feesUsd:row.feesUsd,slippageUsd:row.slippageUsd,assumedFundingUsd:row.estimatedFundingUsd,
       gainsUsd:sum(row.trades.filter(t=>t.netUsd>0).map(t=>t.netUsd)),
       lossesUsd:-sum(row.trades.filter(t=>t.netUsd<0).map(t=>t.netUsd)),folds:row.folds});
     }
     const segments={};
     for(const segment of ["train","validation","untouchedChronologicalHoldout"]){
      const selected=units.filter(u=>u.segment===segment),trades=sum(selected.map(u=>u.closedTrades));
      const gains=sum(selected.map(u=>u.gainsUsd)),losses=sum(selected.map(u=>u.lossesUsd));
      segments[segment]={blocks:selected.length,closedTrades:trades,
       sumNetAcrossResetFoldsUsd:sum(selected.map(u=>u.sumNetAcrossResetFoldsUsd)),
       expectancyUsd:trades?sum(selected.map(u=>u.sumNetAcrossResetFoldsUsd))/trades:null,
       profitFactor:trades>=10&&losses>0?gains/losses:null,
       returnPct:uncertainty(selected.map(u=>u.meanFoldReturnPct),key+segment+"return"),
       deltaVsBuyHoldPp:uncertainty(selected.map(u=>u.deltaVsBuyHoldPp),key+segment+"delta"),
       noExposureReturnPct:0,
       maxFoldDrawdownPct:Math.max(...selected.map(u=>u.maxBarCloseAndFinalSettlementDrawdownPct)),
       conservativeAdverseOhlcDrawdownBoundPct:Math.max(...selected.map(u=>u.conservativeAdverseOhlcDrawdownBoundPct)),
       negativeBlocks:selected.filter(u=>u.sumNetAcrossResetFoldsUsd<0).length,
       haltedFolds:sum(selected.map(u=>u.folds.filter(f=>f.halted).length)),
       relativeSignTest:adjustedSignTest(selected.map(u=>u.deltaVsBuyHoldPp))};
     }
     output.configurations.push({key,symbol,variant,costName,costs,
      nominal:channelBars===20&&minimumAdx===23,contextCounts,segments,units,
      lifecycleState:"HISTORICAL_TEST",forwardPaperAdmission:"BLOCKED",canQualify:false});
    }
 }
 if(output.configurations.length!==54)throw Error("MULTIPLE_TESTING_FAMILY_MISMATCH");
 const path=root+"docs/charts-release/evidence/donchian-expanded-review-20261111.json";
 writeFileSync(path,JSON.stringify(output,null,2)+"\n");
 console.log(JSON.stringify({status:output.status,configurations:output.configurations.length,
  nominal:output.configurations.filter(c=>c.nominal).map(c=>({key:c.key,segments:c.segments})),
  output:path,forwardPaperAdmission:"BLOCKED"},null,2));
 return output;
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 if(process.argv.includes("--capture"))captureExpandedHistory().catch(e=>{console.error(e.message);process.exitCode=1;});
 else if(process.argv.includes("--evaluate"))evaluateExpandedHistory();
}
