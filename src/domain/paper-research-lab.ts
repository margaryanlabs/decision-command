/**
 * VETO / STRATEGY RESEARCH LAB
 * Descriptive, retention-bounded diagnostics on recorded owner-only PAPER fills.
 *
 * Never a backtest of a newly generated trade strategy. Never an alpha ranking.
 * Server CLOSE realized_pnl_delta already includes entry + exit modeled fees.
 * Additional bps stress is deducted ON TOP of recorded net P&L.
 */
import {buildReplayTrades,type ReplayFill} from "@/domain/paper-trade-replay";

export type ResearchRun={
 id:string;symbol:string;strategy:string;status:string;initial:number;
 fills:ReplayFill[];last_tick?:string|null;
};
export type ResearchTrade={
 id:string;openAt:number;closeAt:number;entryGrossUsd:number;
 exitGrossUsd:number;feesUsd:number;netUsd:number;returnPct:number;
 holdingMinutes:number;entryReason:string;exitReason:string;
};
export type ResearchSlice={
 count:number;sumUsd:number;meanReturnPct:number|null;
 medianReturnPct:number|null;winRatePct:number|null;
 profitFactor:number|null;maxClosedDrawdownUsd:number|null;
 bestPct:number|null;worstPct:number|null;
};
export type ResearchCohort={
 runId:string;strategy:string;symbol:string;status:string;
 trades:ResearchTrade[];stats:ResearchSlice;
 early:ResearchSlice|null;later:ResearchSlice|null;
 splitIndex:number|null;splitAt:number|null;
 validationEligible:boolean;
 quality:{sourceFills:number;matched:number;rejected:number;truncated:boolean;
    openPositions:number;earliest:number|null;latest:number|null};
 evidence:"NO_CLOSED_TRADES"|"VERY_EARLY"|"SMALL_SAMPLE"|"LATER_PERIOD_DIAGNOSTIC";
};
export type ResearchStress={
 extraBps:number;sourceCount:number;baselineUsd:number;stressedUsd:number;
 baselineMeanPct:number|null;stressedMeanPct:number|null;changesSign:boolean;
};
const valid=(n:number)=>typeof n==="number"&&Number.isFinite(n);
const sum=(nums:readonly number[])=>nums.reduce((a,b)=>a+b,0);
const average=(nums:readonly number[])=>nums.length?sum(nums)/nums.length:null;
const median=(nums:readonly number[])=>{
 if(!nums.length)return null;
 const s=[...nums].sort((a,b)=>a-b);const mid=Math.floor(s.length/2);
 return s.length%2?s[mid]!:(s[mid-1]!+s[mid]!)/2;
};
export function computeResearchSlice(trades:readonly ResearchTrade[]):ResearchSlice{
 const n=trades.length;let top=0,equity=0,maxDD=0;
 for(const trade of trades){
   equity+=trade.netUsd;top=Math.max(top,equity);
   maxDD=Math.max(maxDD,top-equity);
 }
 const wins=trades.filter(t=>t.netUsd>0).length;
 const winUsd=sum(trades.filter(t=>t.netUsd>0).map(t=>t.netUsd));
 const lossUsd=-sum(trades.filter(t=>t.netUsd<0).map(t=>t.netUsd));
 const rets=trades.map(t=>t.returnPct);
 return {
  count:n,sumUsd:sum(trades.map(t=>t.netUsd)),
  meanReturnPct:average(rets),medianReturnPct:median(rets),
  winRatePct:n>=5?(wins/n)*100:null,
  profitFactor:n>=10&&lossUsd>0?winUsd/lossUsd:null,
  maxClosedDrawdownUsd:n?maxDD:null,
  bestPct:n?Math.max(...rets):null,worstPct:n?Math.min(...rets):null,
 };
}
export function analyzeResearchRun(run:ResearchRun,now:number):ResearchCohort{
 // The dashboard deliberately caps the latest 100 fill rows per owner/run.
 // A returned 100-row window can start mid-position; no orphan is invented.
 const raw=Array.isArray(run.fills)?run.fills:[];
 const cycles=buildReplayTrades(raw,now,100);
 const closed=cycles.filter(t=>t.status==="CLOSED"&&t.exit!==null);
 const open=cycles.filter(t=>t.status==="OPEN").length;
 const trades:ResearchTrade[]=closed.flatMap(t=>{
  const entry=t.entry,exit=t.exit;
  if(!exit)return [];
  const buyQty=Number(entry.qty),exitQty=Number(exit.qty);
  const buyNotional=Number(entry.notional_usd),outNotional=Number(exit.notional_usd);
  const buyFee=Number(entry.fee_usd),exitFee=Number(exit.fee_usd);
  const pnl=Number(exit.realized_pnl_delta);
  const capital=buyNotional+buyFee;
  const withinQty=Math.abs(buyQty-exitQty)<=Math.max(1e-8,buyQty*1e-5);
  // Mismatched partial-fill pairs are not safely representable as one episode.
  if(![buyQty,exitQty,buyNotional,outNotional,buyFee,exitFee,pnl,capital].every(valid)||
    buyQty<=0||exitQty<=0||buyNotional<=0||outNotional<=0||
    buyFee<0||exitFee<0||capital<=0||!withinQty||
    !(t.end!==null&&t.end>t.start))return [];
  return [{id:t.id,openAt:t.start,closeAt:t.end,
    entryGrossUsd:buyNotional,exitGrossUsd:outNotional,
    feesUsd:buyFee+exitFee,netUsd:pnl,returnPct:pnl/capital*100,
    holdingMinutes:(t.end-t.start)/60000,
    entryReason:entry.reason,exitReason:exit.reason}];
 }).sort((a,b)=>a.closeAt-b.closeAt||a.id.localeCompare(b.id));
 const n=trades.length,stats=computeResearchSlice(trades);
 // Chronological LATER-PERIOD readout, NOT validated out-of-sample:
 // user may have chosen/tuned the model after seeing the same history.
 const eligible=n>=30;
 const cut=eligible?Math.floor(n*.7):null;
 const early=cut!==null?computeResearchSlice(trades.slice(0,cut)):null;
 const later=cut!==null?computeResearchSlice(trades.slice(cut)):null;
 return {
  runId:run.id,strategy:run.strategy,symbol:run.symbol,status:run.status,
  trades,stats,early,later,splitIndex:cut,
  splitAt:cut!==null?trades[cut]!.closeAt:null,validationEligible:eligible,
  quality:{sourceFills:raw.length,matched:n,
    rejected:Math.max(0,closed.length-n),truncated:raw.length>=100,
    openPositions:open,earliest:n?trades[0]!.closeAt:null,
    latest:n?trades[n-1]!.closeAt:null},
  evidence:n===0?"NO_CLOSED_TRADES":n<10?"VERY_EARLY":
    n<30?"SMALL_SAMPLE":"LATER_PERIOD_DIAGNOSTIC",
 };
}
/** Sensitivity to ADDITIONAL modeled fees/slippage across BOTH executed legs. */
export function researchCostStress(
 cohort:ResearchCohort,extraBps:number,
):ResearchStress|null{
 if(!valid(extraBps)||extraBps<0||extraBps>100)return null;
 const t=cohort.trades, extra=extraBps/10000;
 const baselineUsd=sum(t.map(x=>x.netUsd));
 const stressedUsd=sum(t.map(x=>x.netUsd-extra*(x.entryGrossUsd+x.exitGrossUsd)));
 const baselineMeanPct=average(t.map(x=>x.returnPct));
 const stressedMeanPct=average(t.map(x=>(x.netUsd-extra*(x.entryGrossUsd+x.exitGrossUsd))/
     (x.entryGrossUsd+x.feesUsd/2)*100));
 // The stress return is indicative only; exact entry fee is not carried in
 // this small summary. Net dollar effects are exact per retained notional.
 return {extraBps,sourceCount:t.length,baselineUsd,stressedUsd,
   baselineMeanPct,stressedMeanPct,
   changesSign:t.length>0&&baselineUsd>0&&stressedUsd<=0};
}
export type ResearchDistributionBucket={
 label:string;min:number;max:number;count:number;
};
export function distributionOfTradeReturns(trades:readonly ResearchTrade[]):ResearchDistributionBucket[]{
 const bounds=[Number.NEGATIVE_INFINITY,-3,-1,-.25,0,.25,1,3,Number.POSITIVE_INFINITY];
 const names=["< −3%","−3 to −1%","−1 to −0.25%","−0.25 to 0%","0 to 0.25%","0.25 to 1%","1 to 3%","> 3%"];
 return names.map((label,i)=>({label,min:bounds[i]!,max:bounds[i+1]!,
   count:trades.filter(t=>t.returnPct>bounds[i]!&&t.returnPct<=bounds[i+1]!).length}));
}
/** No leaderboard from non-overlapping experiments. */
export function sharedResearchEligibility(cohorts:readonly ResearchCohort[]):{
 aligned:boolean;reason:string;overlapFrom:number|null;overlapTo:number|null;
}{
 if(cohorts.length<2)return {aligned:false,reason:"NEED_MULTIPLE_RUNS",overlapFrom:null,overlapTo:null};
 if(cohorts.some(c=>c.symbol!==cohorts[0]!.symbol))
   return {aligned:false,reason:"DIFFERENT_ASSETS",overlapFrom:null,overlapTo:null};
 if(cohorts.some(c=>c.stats.count===0))
   return {aligned:false,reason:"MISSING_CLOSED_TRADES",overlapFrom:null,overlapTo:null};
 const start=Math.max(...cohorts.map(c=>c.quality.earliest!));
 const end=Math.min(...cohorts.map(c=>c.quality.latest!));
 if(start>=end)return {aligned:false,reason:"NON_OVERLAPPING_WINDOWS",overlapFrom:null,overlapTo:null};
 return {aligned:true,reason:"DESCRIPTIVE_ONLY",overlapFrom:start,overlapTo:end};
}
