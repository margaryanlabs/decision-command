/**
 * VETO V113 — deterministic candle-only strategy research.
 *
 * No real orders, no future-candle signals, no parameter optimisation on holdout.
 * Signals use candles CLOSED before the next bar opens. Execution and funding
 * are explicitly MODELED, not observed; this cannot reproduce L2-driven VP-01.
 * Consecutive, non-overlapping chronological test windows provide exploratory
 * forward slices, NOT independently preregistered live/OOS proof.
 */
import type {Candle} from "@/data/market/market-intelligence";
import {observeDonchianResearch,validDonchianResearchVariant,type DonchianResearchVariant} from "./veto-charts-donchian-research.ts";
import {DEFAULT_VALIDATION_IDS,HISTORICAL_STRATEGY_VERSIONS,V113_ENGINE_VERSION,
 V113_RESEARCH_POLICY,canResearchDonchian,type HistoricalStrategyId} from "./veto-charts-strategy-registry.ts";

export type ValidationStrategy=HistoricalStrategyId;
export type ValidationCosts={feeBps:number;slippageBps:number;fundingBpsPer8h:number};
export type HistoricalFundingRate={time:number;rate:number};
export type ValidationFundingInput=
 | {mode:"ASSUMED"}
 | {mode:"OBSERVED_RATES";rates:readonly HistoricalFundingRate[]};
export type ValidationTrade={id:string;strategy:ValidationStrategy;fold:number;entryAt:number;
 exitAt:number;entryPrice:number;exitPrice:number;notional:number;grossUsd:number;
 feesUsd:number;slippageUsd:number;estimatedFundingUsd:number;netUsd:number;
 reason:"STOP"|"TARGET"|"TIME_EXIT"|"FOLD_END"|"RISK_EXIT";stopFirst:boolean};
export type ValidationFold={index:number;warmupBars:number;startAt:number;endAt:number;
 bars:number;startEquity:number;endEquity:number;returnPct:number;
 maxDrawdownPct:number;trades:number;halted:boolean};
export type ValidationReadout={strategy:ValidationStrategy;folds:ValidationFold[];
 trades:ValidationTrade[];meanFoldReturnPct:number;sumNetUsd:number;
 maxDrawdownPct:number;winRatePct:number|null;profitFactor:number|null;
 positiveFolds:number;closedTrades:number;worstFoldPct:number;feesUsd:number;
 slippageUsd:number;estimatedFundingUsd:number;status:"RESEARCH_ONLY"|"INSUFFICIENT_SAMPLE"};
export type ValidationReport={status:"RESEARCH_ONLY"|"INVALID_SOURCE"|"INSUFFICIENT_HISTORY"|"INVALID_FUNDING";
 engineVersion:typeof V113_ENGINE_VERSION;strategyVersions:Partial<Record<ValidationStrategy,string>>;
 testedCandidateCount:number;multipleTestingCorrection:"NOT_APPLIED";
 researchVariant:DonchianResearchVariant|null;
 reason:string;source:{symbol:string;interval:string;bars:number;firstAt:number|null;
 lastAt:number|null;spanMs:number;asOf:number};
 costs:ValidationCosts;results:ValidationReadout[];minTradesToConsider:number;
 eligibleForLive:false;independentProof:false;usesRealFunding:false;
 fundingMethod:"FLAT_ASSUMPTION"|"OBSERVED_RATE_ESTIMATE";fundingRateCount:number;
 maxDailyLossPct:3;maxDrawdownHaltPct:8};
const START:number=V113_RESEARCH_POLICY.initialEquityUsd,ALLOC=V113_RESEARCH_POLICY.allocationPct/100;
const DAY=86_400_000,EIGHT_HOURS=28_800_000,HOUR=3_600_000;
const MIN_BARS=280,MIN_CLOSES=30;
const ONE_TRADE_STOP=V113_RESEARCH_POLICY.stopPct/100,ONE_TRADE_TARGET=V113_RESEARCH_POLICY.targetPct/100;
const count=(a:readonly number[])=>a.reduce((x,y)=>x+y,0);
const finite=(x:unknown):x is number=>typeof x==="number"&&Number.isFinite(x);
export const RESEARCH_STRATEGIES:readonly ValidationStrategy[]=DEFAULT_VALIDATION_IDS;
export const VALIDATION_COST_PRESETS={
 base:{feeBps:7,slippageBps:5,fundingBpsPer8h:2},
 stress:{feeBps:12,slippageBps:15,fundingBpsPer8h:5},
 extreme:{feeBps:20,slippageBps:30,fundingBpsPer8h:10},
} as const satisfies Record<string,ValidationCosts>;
export function validateValidationCandles(
 bars:readonly Candle[],spanMs:number,asOf:number,
):{valid:boolean;closed:Candle[];reason:string}{
 if(!Number.isSafeInteger(spanMs)||spanMs<=0||!finite(asOf)||asOf<=0)
   return {valid:false,closed:[],reason:"INVALID_TIME"};
 if(!Array.isArray(bars)||bars.length>500)
   return {valid:false,closed:[],reason:"INVALID_SIZE"};
 // Never silently repair a corrupted history by sorting or deduplication.
 for(let i=0;i<bars.length;i++){
  const c=bars[i]!;
  if(!c||![c.openTime,c.closeTime,c.open,c.high,c.low,c.close,c.volume,c.trades].every(finite)||
    !Number.isSafeInteger(c.openTime)||!Number.isSafeInteger(c.closeTime)||
    c.closeTime!==c.openTime+spanMs-1||
    c.openTime%spanMs!==0||c.open<=0||c.close<=0||c.low<=0||
    c.high<Math.max(c.open,c.close)||c.low>Math.min(c.open,c.close)||
    c.volume<0||c.trades<0||
    (i>0&&c.openTime-bars[i-1]!.openTime!==spanMs)||
    c.openTime>asOf)
   return {valid:false,closed:[],reason:"CORRUPT_OR_GAPPED_OHLCV"};
 }
 const closed=bars.filter(c=>c.closeTime<asOf);
 if(closed.some((c,i)=>i&&c.openTime-closed[i-1]!.openTime!==spanMs))
   return {valid:false,closed:[],reason:"CLOSED_BAR_GAP"};
 return {valid:true,closed,reason:"OK"};
}
function signal(bars:readonly Candle[],i:number,strategy:ValidationStrategy,variant?:DonchianResearchVariant):boolean{
 if(i<40)return false;
 const history=bars.slice(0,i+1); // candle i fully closed before next bar's OPEN
 const c=history.at(-1)!;
 if(strategy==="BUY_HOLD")return true;
 if(strategy==="DONCHIAN_20")return observeDonchianResearch(history,c.closeTime+1,variant).action==="LONG";
 if(strategy==="MOMENTUM_PROXY"){
  const avg=(n:number)=>count(history.slice(-n).map(b=>b.close))/n;
  return avg(5)>avg(20)*1.001&&c.close>avg(5);
 }
 if(strategy==="REVERSION_PROXY"){
  const closes=history.slice(-20).map(b=>b.close),mean=count(closes)/closes.length;
  const stdev=Math.sqrt(count(closes.map(p=>(p-mean)**2))/closes.length);
  return stdev>0&&c.close<mean-1.2*stdev&&
    c.close>count(history.slice(-40).map(x=>x.close))/40*.85;
 }
 // The range consists of the PRECEDING 20 bars, excluding signal bar i.
 const previous=history.slice(-21,-1),range=Math.max(...previous.map(b=>b.high));
 return c.close>range*1.0005;
}
/** Every hourly rate needed in the testing horizon must exist and be ordered.
 * Unknown funding is NOT silently converted into a free zero-cost fill. */
export function verifyFundingCoverage(
 rates:readonly HistoricalFundingRate[],firstOpen:number,lastClose:number,
):{valid:boolean;reason:string;count:number}{
 const first=firstOpen+HOUR,last=Math.floor(lastClose/HOUR)*HOUR;
 if(!Number.isSafeInteger(firstOpen)||firstOpen%HOUR!==0||
    !Number.isSafeInteger(lastClose)||lastClose<firstOpen||
    !Array.isArray(rates)||rates.length>1100)
  return {valid:false,reason:"INVALID_FUNDING_RANGE",count:0};
 const expected=Math.max(0,Math.floor((last-first)/HOUR)+1);
 if(rates.length!==expected)return {valid:false,reason:"FUNDING_SOURCE_GAP",count:rates.length};
 for(let i=0;i<rates.length;i++){
  const row=rates[i];
  if(!row||!Number.isSafeInteger(row.time)||row.time!==first+i*HOUR||
     !finite(row.rate)||Math.abs(row.rate)>0.04)
   return {valid:false,reason:"INVALID_FUNDING_SOURCE",count:rates.length};
 }
 return {valid:true,reason:"OK",count:rates.length};
}
type LivePosition={entryAt:number;entryPrice:number;qty:number;entryNotional:number;
 entryFee:number;entrySlip:number;stop:number;target:number};
function backtestFold(bars:readonly Candle[],strategy:ValidationStrategy,
 costs:ValidationCosts,start:number,end:number,foldIndex:number,spanMs:number,
 fundingInput:ValidationFundingInput,variant?:DonchianResearchVariant){
 const feesRate=costs.feeBps/10000,slip=costs.slippageBps/10000;
 let cash=START,position:LivePosition|null=null,peak=START,dd=0,halted=false;
 let today=-1,dayAnchor=START,pendingRiskExit=false,baselineEntered=false;
 const trades:ValidationTrade[]=[];
 function settle(price:number,at:number,reason:ValidationTrade["reason"],both=false){
  if(!position)return;
  const p=position,fill=price*(1-slip),notional=p.qty*fill;
  const fee=notional*feesRate;
  // Funding ledger rates are observed, but payments below remain estimates:
  // true venue settlements use position size * historical ORACLE price.
  // OHLC candles alone have no contemporaneous oracle series.
  const fundingUsd=fundingInput.mode==="OBSERVED_RATES"
    ? p.entryNotional*count(fundingInput.rates.filter(r=>
        r.time>p.entryAt&&r.time<=at).map(r=>r.rate))
    : p.entryNotional*costs.fundingBpsPer8h/10000*
        Math.max(0,at-p.entryAt)/EIGHT_HOURS;
  const slipUsd=p.qty*Math.max(0,price-fill)+p.entrySlip;
  const pnl=notional-p.entryNotional-p.entryFee-fee-fundingUsd;
  cash+=notional-fee-fundingUsd;
  trades.push({id:foldIndex+"-"+trades.length,fold:foldIndex,strategy,
   entryAt:p.entryAt,exitAt:at,entryPrice:p.entryPrice,exitPrice:fill,
   notional:p.entryNotional,grossUsd:notional-p.entryNotional,
   feesUsd:p.entryFee+fee,slippageUsd:slipUsd,
   estimatedFundingUsd:fundingUsd,netUsd:pnl,reason,stopFirst:both});
  position=null;
 }
 const mark=(price:number)=>cash+(position?position.qty*price:0);
 for(let i=start;i<end;i++){
  const c=bars[i]!;
  const day=Math.floor(c.openTime/DAY);
  if(day!==today){today=day;dayAnchor=mark(c.open);}
  // Executable only at the next bar open after a CLOSED signal.
  if(position&&pendingRiskExit){settle(c.open,c.openTime,"RISK_EXIT");pendingRiskExit=false;}
  if(!position&&!halted&&
     (strategy==="BUY_HOLD"?i===start&&!baselineEntered:
       i>start&&signal(bars,i-1,strategy,variant))){
    const grossBudget=cash*ALLOC;
    const entryFill=c.open*(1+slip);
    const qty=grossBudget/(entryFill*(1+feesRate));
    const gross=qty*entryFill,fee=gross*feesRate;
    cash-=gross+fee;
    baselineEntered=true;
    position={entryAt:c.openTime,entryPrice:entryFill,qty,entryNotional:gross,
      entryFee:fee,entrySlip:qty*c.open*slip,
      stop:entryFill*(1-ONE_TRADE_STOP),target:entryFill*(1+ONE_TRADE_TARGET)};
  }
  if(position&&strategy!=="BUY_HOLD"){
    const hitStop=c.low<=position.stop,hitTarget=c.high>=position.target;
    if(hitStop||hitTarget){
      // If one OHLC bar touched both thresholds, the stop always wins.
      // Gaps through a stop fill at OPEN if worse. No synthetic mid-fill.
      const trigger=hitStop?Math.min(c.open,position.stop):position.target;
      settle(trigger,c.closeTime,hitStop?"STOP":"TARGET",hitStop&&hitTarget);
    }
  }
  const equity=mark(c.close);
  peak=Math.max(peak,equity);
  dd=Math.max(dd,peak>0?(peak-equity)/peak*100:0);
  if(!halted&&(dd>=8||(dayAnchor>0&&(dayAnchor-equity)/dayAnchor*100>=3))){
    halted=true;
    if(position)pendingRiskExit=true;
  }
 }
 // Holdout boundary is a mandatory flush, never carry a winning open trade
 // forward and claim its future result as part of this window.
 if(position)settle(bars[end-1]!.close,bars[end-1]!.closeTime,"FOLD_END");
 const endEquity=cash;
 // Include final modeled liquidation fees/funding in reported drawdown.
 // This post-fold metric does not change the frozen intrafold risk policy.
 dd=Math.max(dd,peak>0?(peak-endEquity)/peak*100:0);
 const stats:ValidationFold={index:foldIndex,warmupBars:start,startAt:bars[start]!.openTime,
  endAt:bars[end-1]!.closeTime,bars:end-start,startEquity:START,endEquity,
  returnPct:(endEquity/START-1)*100,maxDrawdownPct:dd,
  trades:trades.length,halted};
 return {stats,trades};
}
export function validateStrategies(
 candles:readonly Candle[],opts:{symbol:string;interval:"1h"|"4h";
 costs:ValidationCosts;asOf:number;funding?:ValidationFundingInput;includeDonchian?:boolean;
 researchVariant?:DonchianResearchVariant},
):ValidationReport{
 const span=opts.interval==="1h"?3_600_000:14_400_000;
 const source=validateValidationCandles(candles,span,opts.asOf);
 const record={symbol:opts.symbol,interval:opts.interval,bars:source.closed.length,
  firstAt:source.closed[0]?.openTime??null,lastAt:source.closed.at(-1)?.closeTime??null,
  spanMs:span,asOf:opts.asOf};
 const selected:readonly ValidationStrategy[]=opts.includeDonchian?[...RESEARCH_STRATEGIES,"DONCHIAN_20"]:RESEARCH_STRATEGIES;
 const base={source:record,costs:opts.costs,results:[] as ValidationReadout[],
  engineVersion:V113_ENGINE_VERSION,
  strategyVersions:Object.fromEntries(selected.map(id=>[id,HISTORICAL_STRATEGY_VERSIONS[id]+
    (id==="DONCHIAN_20"&&opts.researchVariant?
      ":research-channel"+opts.researchVariant.channelBars+"-adx"+opts.researchVariant.minimumAdx:"")])),
  researchVariant:opts.researchVariant?{...opts.researchVariant}:null,
  testedCandidateCount:selected.length-1,multipleTestingCorrection:"NOT_APPLIED" as const,
  minTradesToConsider:MIN_CLOSES,eligibleForLive:false as const,
  independentProof:false as const,usesRealFunding:false as const,
  fundingMethod:opts.funding?.mode==="OBSERVED_RATES"?"OBSERVED_RATE_ESTIMATE" as const:
    "FLAT_ASSUMPTION" as const,
  fundingRateCount:opts.funding?.mode==="OBSERVED_RATES"?opts.funding.rates.length:0,
  maxDailyLossPct:3 as const,maxDrawdownHaltPct:8 as const};
 if(!source.valid)return {...base,status:"INVALID_SOURCE",reason:source.reason};
 if(opts.researchVariant!==undefined&&(!opts.includeDonchian||!validDonchianResearchVariant(opts.researchVariant)))
  return {...base,status:"INVALID_SOURCE",reason:"UNSUPPORTED_RESEARCH_VARIANT"};
 if(opts.includeDonchian&&!canResearchDonchian(opts.symbol,opts.interval))
  return {...base,status:"INVALID_SOURCE",reason:"DONCHIAN_REQUIRES_BTC_ETH_1H"};
 const {closed}=source;
 if(closed.length<MIN_BARS)return {...base,status:"INSUFFICIENT_HISTORY",reason:"NEED_280_CONSECUTIVE_COMPLETED_BARS"};
 if(!/^(BTC|ETH|SOL|XRP|BNB|DOGE)$/.test(opts.symbol))
   return {...base,status:"INVALID_SOURCE",reason:"UNSUPPORTED_RESEARCH_ASSET"};
 const c=opts.costs;
 if(![c.feeBps,c.slippageBps,c.fundingBpsPer8h].every(finite)||
   c.feeBps<0||c.feeBps>100||c.slippageBps<0||c.slippageBps>100||
   c.fundingBpsPer8h<0||c.fundingBpsPer8h>50)
   return {...base,status:"INVALID_SOURCE",reason:"INVALID_COST_ASSUMPTIONS"};
 // Fixed, consecutive forward slices. Hyperparameters are NEVER fit to these
 // holdouts. Earlier bars are ONLY indicator warm-up, not return observations.
 const first=Math.max(200,Math.floor(closed.length*.50));
 const step=Math.floor((closed.length-first)/3);
 if(step<26)return {...base,status:"INSUFFICIENT_HISTORY",reason:"INSUFFICIENT_FORWARD_WINDOWS"};
 const boundaries=[first,first+step,first+step*2,closed.length];
 const funding=opts.funding??{mode:"ASSUMED" as const};
 if(funding.mode==="OBSERVED_RATES"){
  const coverage=verifyFundingCoverage(funding.rates,
    closed[boundaries[0]!]!.openTime,closed.at(-1)!.closeTime);
  if(!coverage.valid)return {...base,status:"INVALID_FUNDING",reason:coverage.reason};
 }
 const results=selected.map(strategy=>{
  const parts=Array.from({length:3},(_,i)=>
    backtestFold(closed,strategy,c,boundaries[i]!,boundaries[i+1]!,i+1,span,funding,opts.researchVariant));
  const folds=parts.map(x=>x.stats),trades=parts.flatMap(x=>x.trades);
  const gains=count(trades.filter(x=>x.netUsd>0).map(x=>x.netUsd));
  const losses=-count(trades.filter(x=>x.netUsd<0).map(x=>x.netUsd));
  const closedTrades=trades.length;
  return {strategy,folds,trades,closedTrades,
   meanFoldReturnPct:count(folds.map(x=>x.returnPct))/folds.length,
   sumNetUsd:count(trades.map(x=>x.netUsd)),
   maxDrawdownPct:Math.max(...folds.map(x=>x.maxDrawdownPct)),
   winRatePct:closedTrades>=5?100*trades.filter(x=>x.netUsd>0).length/closedTrades:null,
   profitFactor:closedTrades>=10&&losses>0?gains/losses:null,
   positiveFolds:folds.filter(x=>x.returnPct>0).length,
   worstFoldPct:Math.min(...folds.map(x=>x.returnPct)),
   feesUsd:count(trades.map(x=>x.feesUsd)),
   slippageUsd:count(trades.map(x=>x.slippageUsd)),
   estimatedFundingUsd:count(trades.map(x=>x.estimatedFundingUsd)),
   status:closedTrades>=MIN_CLOSES?"RESEARCH_ONLY" as const:"INSUFFICIENT_SAMPLE" as const,
  };
 });
 return {...base,status:"RESEARCH_ONLY",reason:"DESCRIPTIVE_CHRONOLOGICAL_HOLDOUT_ONLY",results};
}
