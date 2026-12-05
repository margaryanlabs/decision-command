/**
 * HELIX / Deterministic forward PAPER execution policy v1.
 *
 * Inputs must be assembled by a trusted server and stored transactionally.
 * This module makes NO orders, creates NO Supabase records, and does not
 * attest the source. It is not a demo PnL generator or a live trading engine.
 *
 * P&L is modeled 1x linear-perpetual notional, not margin/liquidation behavior.
 * Funding is recognized ONLY from an explicit settled exchange observation.
 * Postgres advisory/row locks and scheduler replay guards remain required.
 */
import type {HelixResearchVerdict,HelixSide} from "./veto-helix-research.ts";
import {HELIX_PROTOCOL} from "./veto-helix-research.ts";
import {validPaperSide,positivePaperClock,checkedFundingAmounts} from "./veto-helix-paper-input.ts";

export type HelixPaperStatus="RUNNING"|"PAUSED"|"RISK_HALTED";
export type HelixPaperPosition={
  decisionId:string;side:HelixSide;openedAt:number;entry:number;
  quantity:number;stop:number;entryFeeUsd:number;fundingUsd:number;
};
export type HelixPaperRun={
  runId:string;ownerId:string;symbol:"BTC"|"ETH"|"SOL";
  status:HelixPaperStatus;initialUsd:number;balanceUsd:number;
  highWaterUsd:number;dayStartEquityUsd:number;dayUtc:number;
  sequence:number;lastTickAt:number;lastEntryEvidenceAt:number;
  open:HelixPaperPosition|null;
  lastFundingAt:number;
  source:"BINANCE_USDM_CAPTURED_BOOK";
};
export type HelixPaperQuote={
  at:number;sourceAt:number;bid:number;ask:number;bidDepthUsd:number;askDepthUsd:number;
};
export type HelixPaperFill={
  kind:"OPEN"|"CLOSE";at:number;decisionId:string;side:HelixSide;
  referenceBid:number;referenceAsk:number;modeledPrice:number;
  quantity:number;notionalUsd:number;feeUsd:number;
  grossPnlUsd:number|null;fundingUsd:number|null;netPnlUsd:number|null;
  reason:string;source:"PAPER_MODEL";
};
export type HelixPaperTickResult={
  state:"RECORDED"|"DUPLICATE"|"BLOCKED";
  action:"WAIT"|"OPEN"|"CLOSE"|"RISK_HALT"|"MARK";
  reason:string;next:HelixPaperRun;
  fill:HelixPaperFill|null;
  estimatedEquityUsd:number|null;
  sourceIndependentlyAttested:false;
  liveTradingEligible:false;
};
export type HelixPaperRiskBounds={
  riskPerTradePct:number;
  dailyStopPct:number;
  peakDrawdownPct:number;
  grossExposurePct:number;
  maximumHoldingHours:number;
  maxSpreadBps:number;
  minimumBookDepthUsd:number;
  direction:"BOTH"|"LONG_ONLY"|"SHORT_ONLY";
};
export const HELIX_PAPER_POLICY=Object.freeze({
  maxTickAgeMs:20_000,maxSpreadBps:12,requiredDepthUsd:100_000,
  maximumDailyDrawdownPct:1.5,maximumPeakDrawdownPct:6,
  maximumPositionNotionalPct:25,
  // Cautious paper assumptions, not authenticated per-account exchange fee quotes.
  assumedTakerFeeBps:7,assumedAdverseSlippageBps:3,
  minimumPositionUsd:20,
  maximumPositionHours:72,
  maxQuoteMoveFromEntryFraction:0.35,
} as const);
const finite=(x:unknown):x is number=>typeof x==="number"&&Number.isFinite(x);
const positive=(x:unknown):x is number=>finite(x)&&x>0;
const validId=(x:unknown):x is string=>typeof x==="string"&&/^[A-Za-z0-9_-]{8,128}$/.test(x);
const utcDay=(at:number)=>Math.floor(at/86_400_000);
const directional=(side:HelixSide)=>side==="LONG"?1:-1;
function quoteOk(q:HelixPaperQuote,run:HelixPaperRun,
  limits:HelixPaperRiskBounds|null):string|null{
  if(!q||!Number.isSafeInteger(q.at)||q.at<=0||!positivePaperClock(q.sourceAt)||
    q.sourceAt>q.at||q.at-q.sourceAt>HELIX_PAPER_POLICY.maxTickAgeMs||
    ![q.bid,q.ask,q.bidDepthUsd,q.askDepthUsd].every(finite)||
    q.bid<=0||q.ask<=q.bid||q.bidDepthUsd<=0||q.askDepthUsd<=0)
    return "UNTRUSTED_OR_STALE_BOOK";
  // A fresh but illiquid/wide-spread quote must NEVER veto a protective
  // exit of an already open Paper position. It is modeled at the observed
  // adverse bid/ask, never at the ideal stop. Thin books veto NEW entries.
  if(run.open)return null;
  const spread=(q.ask-q.bid)*10_000/((q.ask+q.bid)/2);
  const requiredDepthUsd=Math.max(HELIX_PAPER_POLICY.requiredDepthUsd,
    limits?.minimumBookDepthUsd??HELIX_PAPER_POLICY.requiredDepthUsd);
  // Never accept one-sided book liquidity for a NEW position: e.g. an
  // apparently liquid ask with $1 bid cannot support a protective LONG exit.
  // The book is aggregated and still not a guarantee of executable depth.
  if(spread>Math.min(HELIX_PAPER_POLICY.maxSpreadBps,
                   limits?.maxSpreadBps??HELIX_PAPER_POLICY.maxSpreadBps) ||
     q.bidDepthUsd+q.askDepthUsd<requiredDepthUsd ||
     q.bidDepthUsd<requiredDepthUsd/2 ||
     q.askDepthUsd<requiredDepthUsd/2)
    return "LIQUIDITY_OR_SPREAD_VETO";
  // Never block protective exits just because the quote gaps through a stop.
  // Caller can separately classify this as a market-stress incident.
  return null;
}
function modelPrice(q:HelixPaperQuote,side:HelixSide,open:boolean):number{
  const buying=(side==="LONG")===open;
  const px=buying?q.ask:q.bid;
  return px*(buying?1:-1)*HELIX_PAPER_POLICY.assumedAdverseSlippageBps/10_000+px;
}
function markEquity(run:HelixPaperRun,q:HelixPaperQuote):number{
  if(!run.open)return run.balanceUsd;
  const p=run.open,px=modelPrice(q,p.side,false);
  const fee=px*p.quantity*HELIX_PAPER_POLICY.assumedTakerFeeBps/10_000;
  return run.balanceUsd+(px-p.entry)*p.quantity*directional(p.side)-fee;
}
function boundedRun(run:HelixPaperRun):boolean{
  if(!run||!validId(run.runId)||!validId(run.ownerId)||
    !["BTC","ETH","SOL"].includes(run.symbol)||run.source!=="BINANCE_USDM_CAPTURED_BOOK"||
    !["RUNNING","PAUSED","RISK_HALTED"].includes(run.status)||
    !positive(run.initialUsd)||!positive(run.highWaterUsd)||
    !finite(run.balanceUsd)||run.balanceUsd<0||!positive(run.dayStartEquityUsd)||
    !Number.isSafeInteger(run.sequence)||run.sequence<0||
    !Number.isSafeInteger(run.lastTickAt)||run.lastTickAt<0||
    !Number.isSafeInteger(run.lastEntryEvidenceAt)||run.lastEntryEvidenceAt<0||
    !Number.isSafeInteger(run.lastFundingAt)||run.lastFundingAt<0||
    !Number.isSafeInteger(run.dayUtc)||run.dayUtc<0)return false;
  const p=run.open;
  return !p||(
    validId(p.decisionId)&&["LONG","SHORT"].includes(p.side)&&
    Number.isSafeInteger(p.openedAt)&&p.openedAt>0&&positive(p.entry)&&
    positive(p.quantity)&&positive(p.stop)&&
    finite(p.entryFeeUsd)&&p.entryFeeUsd>=0&&finite(p.fundingUsd));
}
function returnResult(run:HelixPaperRun,state:HelixPaperTickResult["state"],
  action:HelixPaperTickResult["action"],reason:string,next:HelixPaperRun=run,
  fill:HelixPaperFill|null=null,equity:number|null=null):HelixPaperTickResult{
  return {state,action,reason,next,fill,estimatedEquityUsd:equity,
    sourceIndependentlyAttested:false,liveTradingEligible:false};
}
function closePaper(run:HelixPaperRun,q:HelixPaperQuote,reason:string,
  halt:boolean,day:number,openingEquity:number,prevHigh:number):HelixPaperTickResult{
  const p=run.open!;
  const exit=modelPrice(q,p.side,false);
  const fee=exit*p.quantity*HELIX_PAPER_POLICY.assumedTakerFeeBps/10_000;
  const gross=(exit-p.entry)*p.quantity*directional(p.side);
  // Entry fee already debited from run.balanceUsd; net receipt reports both.
  const net=gross-p.entryFeeUsd-fee+p.fundingUsd;
  const rawBalance=run.balanceUsd+gross-fee;
  const exhausted=rawBalance<0;
  const balance=Math.max(0,rawBalance);
  const finalReason=exhausted?"PAPER_EQUITY_EXHAUSTED | "+reason:reason;
  const fill:HelixPaperFill={kind:"CLOSE",at:q.at,decisionId:p.decisionId,side:p.side,
    referenceBid:q.bid,referenceAsk:q.ask,modeledPrice:exit,
    quantity:p.quantity,notionalUsd:exit*p.quantity,feeUsd:fee,
    grossPnlUsd:gross,fundingUsd:p.fundingUsd,netPnlUsd:net,
    reason:finalReason,source:"PAPER_MODEL"};
  const next:HelixPaperRun={...run,balanceUsd:balance,open:null,
    status:halt||exhausted?"RISK_HALTED":run.status,highWaterUsd:Math.max(prevHigh,balance),
    sequence:run.sequence+1,lastTickAt:q.at,dayUtc:day,dayStartEquityUsd:openingEquity};
  return returnResult(run,"RECORDED","CLOSE",reason,next,fill,balance);
}
/**
 * Server Paper coordinator must validate run ownership, strategy protocol and
 * trustworthiness of the source before calling. Verdict.paperAuthorized=false
 * is deliberate: this simulator has a separate internal paper policy only.
 */
export function advanceHelixPaper(run:HelixPaperRun,q:HelixPaperQuote,
  verdict:HelixResearchVerdict|null,decisionId:string|null,
  risk:HelixPaperRiskBounds|null=null):HelixPaperTickResult{
  const riskOk=!risk||(
    Number.isFinite(risk.riskPerTradePct)&&risk.riskPerTradePct>0&&
    risk.riskPerTradePct<=0.25&&Number.isFinite(risk.dailyStopPct)&&
    risk.dailyStopPct>0&&risk.dailyStopPct<=1.5&&
    Number.isFinite(risk.peakDrawdownPct)&&risk.peakDrawdownPct>0&&
    risk.peakDrawdownPct<=6&&Number.isFinite(risk.grossExposurePct)&&
    risk.grossExposurePct>0&&risk.grossExposurePct<=25&&
    Number.isFinite(risk.maximumHoldingHours)&&
    risk.maximumHoldingHours>0&&risk.maximumHoldingHours<=72&&
    Number.isFinite(risk.maxSpreadBps)&&risk.maxSpreadBps>0&&
    risk.maxSpreadBps<=12&&Number.isFinite(risk.minimumBookDepthUsd)&&
    risk.minimumBookDepthUsd>=100000&&
    ["BOTH","LONG_ONLY","SHORT_ONLY"].includes(risk.direction));
  const activeRisk=riskOk?risk:null;
  if(!boundedRun(run))return returnResult(run,"BLOCKED","RISK_HALT","CORRUPT_RUN_STATE");
  if(!q||!Number.isSafeInteger(q.at)||q.at<=0)return returnResult(run,"BLOCKED","WAIT","INVALID_TICK");
  if(q.at<=run.lastTickAt)return returnResult(run,"DUPLICATE","WAIT","NON_MONOTONIC_OBSERVATION");
  const badQuote=quoteOk(q,run,activeRisk);
  if(badQuote)return returnResult(run,"BLOCKED","WAIT",badQuote);
  const equity=markEquity(run,q);
  if(!finite(equity))return returnResult(run,"BLOCKED","RISK_HALT","NONFINITE_MARK_EQUITY");
  const day=utcDay(q.at),openingEquity=day===run.dayUtc?run.dayStartEquityUsd:equity;
  const high=Math.max(run.highWaterUsd,equity);
  const dailyLoss=(openingEquity-equity)/openingEquity*100;
  const peakLoss=(high-equity)/high*100;
  const halt=dailyLoss>=Math.min(HELIX_PAPER_POLICY.maximumDailyDrawdownPct,
    activeRisk?.dailyStopPct??HELIX_PAPER_POLICY.maximumDailyDrawdownPct)||
    peakLoss>=Math.min(HELIX_PAPER_POLICY.maximumPeakDrawdownPct,
      activeRisk?.peakDrawdownPct??HELIX_PAPER_POLICY.maximumPeakDrawdownPct);
  const p=run.open;
  // Protective exits have priority over the strategy, and fill at observed
  // adverse bid/ask, never at the idealized stop level after a price gap.
  if(p){
    const exitQuote=p.side==="LONG"?q.bid:q.ask;
    const hitStop=p.side==="LONG"?exitQuote<=p.stop:exitQuote>=p.stop;
    const expired=q.at-p.openedAt>=Math.min(HELIX_PAPER_POLICY.maximumPositionHours,
      activeRisk?.maximumHoldingHours??HELIX_PAPER_POLICY.maximumPositionHours)*3_600_000;
    const alreadyHalted=run.status==="RISK_HALTED";
    if(hitStop||halt||expired||alreadyHalted){
      // A top-20-level aggregate is NOT proof of executable liquidity.
      // Still, if the entire observed relevant book side has LESS value
      // than the modeled position, full execution would be demonstrably
      // impossible at this snapshot. Never mint a fictional full fill.
      const closeSideDepthUsd=p.side==="LONG"?q.bidDepthUsd:q.askDepthUsd;
      const requiredExitNotionalUsd=(p.side==="LONG"?q.bid:q.ask)*p.quantity;
      if(!finite(requiredExitNotionalUsd)||requiredExitNotionalUsd<=0||
         closeSideDepthUsd<requiredExitNotionalUsd){
        return returnResult(run,"BLOCKED","RISK_HALT",
          "PROTECTIVE_EXIT_UNFILLABLE_DEPTH",run,null,equity);
      }
      return closePaper(run,q,
        hitStop?"STOP_AT_OBSERVED_BOOK":halt?"DRAWDOWN_POLICY_EXIT":
          alreadyHalted?"RISK_HALT_PROTECTIVE_EXIT":"TIME_LIMIT_EXIT",
        halt||alreadyHalted,day,openingEquity,high);
    }
  }
  if(halt){
    const next:HelixPaperRun={...run,status:"RISK_HALTED",dayUtc:day,
      dayStartEquityUsd:openingEquity,highWaterUsd:high,
      lastTickAt:q.at,sequence:run.sequence+1};
    return returnResult(run,"RECORDED","RISK_HALT","DRAWDOWN_POLICY",next,null,equity);
  }
  // A malformed account risk input cannot grant entry; protective CLOSE
  // above stays available under the global hard ceiling policy.
  if(!riskOk&&!p){
    const next={...run,lastTickAt:q.at,sequence:run.sequence+1,
      dayUtc:day,dayStartEquityUsd:openingEquity,highWaterUsd:high};
    return returnResult(run,"RECORDED","WAIT","INVALID_BOUND_RISK_MANDATE",
      next,null,equity);
  }
  // Paused runs still pass through protective close above but never open.
  if(run.status!=="RUNNING"||p){
    const next={...run,lastTickAt:q.at,sequence:run.sequence+1,dayUtc:day,
      dayStartEquityUsd:openingEquity,highWaterUsd:high};
    return returnResult(run,"RECORDED","MARK",p?"POSITION_MONITORED":"RUN_NOT_TRADING",
      next,null,equity);
  }
  if(!verdict||!["CANDIDATE_LONG","CANDIDATE_SHORT"].includes(verdict.state)||
    verdict.version!=="HELIX_RESEARCH_V1"||
    verdict.liveAuthorized!==false||verdict.paperAuthorized!==false||
    verdict.validatedProfitability!==false||
    !validPaperSide(verdict.side)||!validId(decisionId)||!positive(verdict.entryReference)||
    !positive(verdict.invalidation)||!positive(verdict.maximumNotionalUsd)||
    !positive(verdict.riskBudgetUsd)||
     typeof verdict.evidenceTime!=="number"||!Number.isSafeInteger(verdict.evidenceTime)||
    verdict.evidenceTime<=run.lastEntryEvidenceAt||
    verdict.evidenceTime>q.sourceAt||q.sourceAt-verdict.evidenceTime>4*3_600_000+120_000){
    const next={...run,lastTickAt:q.at,sequence:run.sequence+1,dayUtc:day,
      dayStartEquityUsd:openingEquity,highWaterUsd:high};
    return returnResult(run,"RECORDED","WAIT","NO_VERIFIED_ENTRY_CANDIDATE",next,null,equity);
  }
  const side=verdict.side;
  if((activeRisk?.direction==="LONG_ONLY"&&side!=="LONG")||
     (activeRisk?.direction==="SHORT_ONLY"&&side!=="SHORT")){
    const next={...run,lastTickAt:q.at,sequence:run.sequence+1,
      dayUtc:day,dayStartEquityUsd:openingEquity,highWaterUsd:high};
    return returnResult(run,"RECORDED","WAIT","OWNER_DIRECTION_FILTER",
      next,null,equity);
  }
  if(side==="LONG"&&verdict.state!=="CANDIDATE_LONG"||
     side==="SHORT"&&verdict.state!=="CANDIDATE_SHORT"||
     side==="LONG"&&verdict.invalidation>=q.bid||
     side==="SHORT"&&verdict.invalidation<=q.ask){
    const next={...run,lastTickAt:q.at,sequence:run.sequence+1,dayUtc:day,
      dayStartEquityUsd:openingEquity,highWaterUsd:high};
    return returnResult(run,"RECORDED","WAIT","STOP_OR_SIDE_CONFLICT",next,null,equity);
  }
  const entry=modelPrice(q,side,true);
  if(Math.abs(entry/verdict.entryReference-1)>.005){
    const next={...run,lastTickAt:q.at,sequence:run.sequence+1,dayUtc:day,
      dayStartEquityUsd:openingEquity,highWaterUsd:high};
    return returnResult(run,"RECORDED","WAIT","ENTRY_MOVED_AFTER_RESEARCH",next,null,equity);
  }
  const maximumNotional=Math.min(
    verdict.maximumNotionalUsd,
    equity*Math.min(HELIX_PAPER_POLICY.maximumPositionNotionalPct,
      activeRisk?.grossExposurePct??HELIX_PAPER_POLICY.maximumPositionNotionalPct)/100);
  const stopCostFraction=Math.abs(entry-verdict.invalidation)/entry+
    2*(HELIX_PAPER_POLICY.assumedTakerFeeBps+
      HELIX_PAPER_POLICY.assumedAdverseSlippageBps)/10_000;
  const hardRiskCap=equity*Math.min(HELIX_PROTOCOL.maxRiskPct,
    activeRisk?.riskPerTradePct??HELIX_PROTOCOL.maxRiskPct)/100;
  const notional=Math.min(maximumNotional,
    Math.min(verdict.riskBudgetUsd,hardRiskCap)/stopCostFraction);
  if(!finite(notional)||notional<HELIX_PAPER_POLICY.minimumPositionUsd){
    const next={...run,lastTickAt:q.at,sequence:run.sequence+1,dayUtc:day,
      dayStartEquityUsd:openingEquity,highWaterUsd:high};
    return returnResult(run,"RECORDED","WAIT","RISK_BUDGET_TOO_SMALL",next,null,equity);
  }
  const qty=notional/entry,fee=notional*HELIX_PAPER_POLICY.assumedTakerFeeBps/10_000;
  if(!positive(qty)||!finite(fee)||run.balanceUsd<=fee){
    return returnResult(run,"BLOCKED","WAIT","MODELED_ENTRY_UNAFFORDABLE");
  }
  const fill:HelixPaperFill={kind:"OPEN",at:q.at,decisionId:decisionId!,
    side,referenceBid:q.bid,referenceAsk:q.ask,modeledPrice:entry,
    quantity:qty,notionalUsd:notional,feeUsd:fee,grossPnlUsd:null,
    fundingUsd:null,netPnlUsd:null,reason:verdict.reason,source:"PAPER_MODEL"};
  const next:HelixPaperRun={...run,balanceUsd:run.balanceUsd-fee,
    open:{decisionId:decisionId!,side,openedAt:q.at,entry,quantity:qty,
      stop:verdict.invalidation,entryFeeUsd:fee,fundingUsd:0},
    sequence:run.sequence+1,lastTickAt:q.at,dayUtc:day,
    lastEntryEvidenceAt:verdict.evidenceTime,
    dayStartEquityUsd:openingEquity,highWaterUsd:high};
  return returnResult(run,"RECORDED","OPEN","PAPER_ENTRY_MODELED",next,fill,run.balanceUsd-fee);
}
/** Separate recorded funding settlement. No event means no invented cashflow. */
export function applyHelixPaperFunding(run:HelixPaperRun,input:{
  eventId:string;settledAt:number;observedAt:number;
  markPrice:number;fundingRate:number;
}):HelixPaperTickResult{
  if(!boundedRun(run)||!run.open)return returnResult(run,"BLOCKED","WAIT","NO_VALID_OPEN_POSITION");
  const p=run.open;
  const {eventId,settledAt,observedAt,markPrice,fundingRate}=input??{} as typeof input;
  if(!validId(eventId)||!Number.isSafeInteger(settledAt)||
    !Number.isSafeInteger(observedAt)||settledAt<=p.openedAt||
    settledAt<=run.lastFundingAt||settledAt>observedAt||
    observedAt-settledAt>4*3_600_000||
    !positive(markPrice)||!finite(fundingRate)||Math.abs(fundingRate)>0.01)
    return returnResult(run,"BLOCKED","WAIT","UNVERIFIED_FUNDING_SETTLEMENT");
  // The modeled exchange settlement is a cashflow, not a change of entry.
  const cashflow=-directional(p.side)*markPrice*p.quantity*fundingRate;
  const amounts=checkedFundingAmounts(run.balanceUsd,p.fundingUsd,cashflow);
  if(!amounts)
    return returnResult(run,"BLOCKED","WAIT","FUNDING_REQUIRES_RISK_REVIEW");
  const next={...run,balanceUsd:amounts.balanceUsd,
    open:{...p,fundingUsd:amounts.fundingUsd},lastFundingAt:settledAt};
  return returnResult(run,"RECORDED","MARK","MODELED_FUNDING_SETTLED",next,
    null,amounts.balanceUsd);
}
