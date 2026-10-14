/**
 * VETO / PAPER VALIDATION VERDICT
 *
 * Conservative, descriptive-only gate on owner-scoped, retention-bounded
 * actual server paper CLOSE receipts. No win-rate magic, alpha certification,
 * independent sample claim, synthetic bars, or automatic trade authority.
 *
 * These diagnostics do NOT preregister or independently validate a strategy.
 * Passing descriptive gates is never permission to trade real money.
 */
import {researchCostStress,type ResearchCohort,type ResearchTrade} from "./paper-research-lab.ts";

export type ValidationGateId=
 "SOURCE_INTEGRITY"|"TRADE_SAMPLE"|"TIME_COVERAGE"|"NET_RESULT"|
 "EXECUTION_STRESS"|"LATER_PERIOD"|"PROSPECTIVE_PROOF";
export type ValidationGateState="PASS"|"FAIL"|"PENDING";
export type ValidationGate={
 id:ValidationGateId;state:ValidationGateState;
 actual:number|null;required:number|null;
};
export type ValidationVerdict=
 "NO_TRADES"|"INTEGRITY_BLOCKED"|"EARLY_SAMPLE"|"NEGATIVE_PAPER"|
 "COST_FRAGILE"|"LATER_PERIOD_WEAK"|"DESCRIPTIVE_ONLY";
export type PaperValidationReadout={
 verdict:ValidationVerdict;
 eligibleForRealCapital:false;
 hasIndependentProof:false;
 gates:ValidationGate[];
 closedCount:number;uniqueCloseDays:number;spanDays:number;
 lossStreak:number;lossTradePct:number|null;
 largestWinningTradeSharePct:number|null;
 netUsd:number|null;meanNetReturnPct:number|null;
 extra30BpsNetUsd:number|null;breakEvenExtraBpsPerLeg:number|null;
 laterPeriodNetUsd:number|null;
 sourceCapped:boolean;
};
const MIN_CLOSES=30;
const MIN_DAYS=7;
const STRESS_BPS=30;
const DAY=86_400_000;
const finite=(n:unknown):n is number=>typeof n==="number"&&Number.isFinite(n);
const sum=(list:readonly number[])=>list.reduce((a,b)=>a+b,0);
const gate=(id:ValidationGateId,state:ValidationGateState,
 actual:number|null=null,required:number|null=null):ValidationGate=>
 ({id,state,actual,required});
function validTrade(t:ResearchTrade,now:number):boolean{
 const numbers=[t.openAt,t.closeAt,t.entryGrossUsd,t.entryFeeUsd,t.exitGrossUsd,
   t.feesUsd,t.netUsd,t.returnPct,t.holdingMinutes];
 return typeof t.id==="string"&&t.id.length>0&&numbers.every(finite)&&
  t.openAt>0&&t.closeAt>t.openAt&&t.closeAt<=now+5000&&
  t.entryGrossUsd>0&&t.exitGrossUsd>0&&
  t.entryFeeUsd>=0&&t.feesUsd>=t.entryFeeUsd&&
  t.holdingMinutes>0&&
  Math.abs(t.returnPct-t.netUsd/(t.entryGrossUsd+t.entryFeeUsd)*100)<1e-6;
}
export function evaluatePaperValidation(cohort:ResearchCohort,now:number):PaperValidationReadout{
 const source=cohort.quality;
 const trades=cohort.trades;
 const closed=trades.length;
 const dates=trades.map(t=>t.closeAt);
 const uniqueDays=new Set(dates.map(t=>Math.floor(t/DAY))).size;
 const spanDays=closed>1?Math.floor((dates[closed-1]!-dates[0]!)/DAY):0;
 const malformed= !finite(now)||now<=0||closed>50||
  source.sourceFills<0||source.sourceFills>100||
  source.rejected>0||source.matched!==closed||source.sourceFills<closed*2||
  cohort.stats.count!==closed||
  new Set(trades.map(t=>t.id)).size!==closed||
  trades.some((t,i)=>!validTrade(t,now)||
    (i>0&&t.closeAt<trades[i-1]!.closeAt));
 const integrityOk=!malformed&&!source.truncated;
 const enoughTrades=closed>=MIN_CLOSES;
 const timeCovered=uniqueDays>=MIN_DAYS&&spanDays>=MIN_DAYS;
 const observedNet=closed?sum(trades.map(t=>t.netUsd)):null;
 const netPositive=observedNet!==null&&observedNet>0;
 const stress=closed&&integrityOk?researchCostStress(cohort,STRESS_BPS):null;
 const stressed=stress?.stressedUsd??null;
 const costPassed=stressed!==null&&stressed>0;
 const later=cohort.later?.sumUsd??null;
 const laterPositive=cohort.validationEligible&&later!==null&&later>0;
 let lossStreak=0,current=0,losses=0;
 for(const t of trades){
   if(t.netUsd<0){current++;losses++;lossStreak=Math.max(lossStreak,current);}
   else current=0;
 }
 const gains=trades.filter(t=>t.netUsd>0).map(t=>t.netUsd);
 const grossGains=sum(gains);
 const grossNotional=sum(trades.map(t=>t.entryGrossUsd+t.exitGrossUsd));
 const breakEven=observedNet!==null&&observedNet>0&&grossNotional>0?
   observedNet/grossNotional*10000:observedNet!==null?0:null;
 const gates:ValidationGate[]=[
  gate("SOURCE_INTEGRITY",!closed&&!source.sourceFills?"PENDING":integrityOk?"PASS":"FAIL",
    source.rejected,0),
  gate("TRADE_SAMPLE",enoughTrades?"PASS":"PENDING",closed,MIN_CLOSES),
  gate("TIME_COVERAGE",timeCovered?"PASS":"PENDING",spanDays,MIN_DAYS),
  gate("NET_RESULT",!closed?"PENDING":netPositive?"PASS":"FAIL",observedNet,0),
  gate("EXECUTION_STRESS",!closed||!enoughTrades?"PENDING":costPassed?"PASS":"FAIL",stressed,0),
  gate("LATER_PERIOD",!enoughTrades?"PENDING":laterPositive?"PASS":"FAIL",later,0),
  // Historical dashboard alone cannot furnish an independently frozen
  // prospective protocol or durable lifetime ledger. Always explicit.
  gate("PROSPECTIVE_PROOF","PENDING"),
 ];
 let verdict:ValidationVerdict;
 if(malformed||(closed>0&&source.truncated))verdict="INTEGRITY_BLOCKED";
 else if(closed===0)verdict="NO_TRADES";
 else if(!enoughTrades||!timeCovered)verdict="EARLY_SAMPLE";
 else if(!netPositive)verdict="NEGATIVE_PAPER";
 else if(!costPassed)verdict="COST_FRAGILE";
 else if(!laterPositive)verdict="LATER_PERIOD_WEAK";
 else verdict="DESCRIPTIVE_ONLY";
 return {
  verdict,eligibleForRealCapital:false,hasIndependentProof:false,gates,
  closedCount:closed,uniqueCloseDays:uniqueDays,spanDays,
  lossStreak,lossTradePct:closed?losses/closed*100:null,
  largestWinningTradeSharePct:grossGains>0?Math.max(...gains)/grossGains*100:null,
  netUsd:observedNet,
  meanNetReturnPct:cohort.stats.meanReturnPct,
  extra30BpsNetUsd:stressed,
  breakEvenExtraBpsPerLeg:breakEven,
  laterPeriodNetUsd:later,sourceCapped:source.truncated,
 };
}
