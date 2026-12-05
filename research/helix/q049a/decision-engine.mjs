// Q049A: integrated read-only research decision. NOT an execution adapter.
// Keep V1, worker, V15 and frozen Q046 receipts unchanged.
import {evaluateHelixResearch,HELIX_PROTOCOL} from "../../../src/domain/veto-helix-research.ts";
import {adaptiveObservation} from "../q044d/adaptive-selector.mjs";
import {causalAtr,ratchetStop} from "../q044e/dynamic-stop.mjs";
import {fuseReference} from "../q044b/fusion.mjs";
import {modeledMark} from "../q047a/preflight.mjs";
const H=3600000,M=60000,D=86400000,SCOPE="BINANCE_USDM:BTCUSDT";
const stamp=x=>Number.isSafeInteger(x)&&x>=1e12&&x<=4102444800000;
const pos=x=>typeof x==="number"&&Number.isFinite(x)&&x>0;
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{8,128}$/.test(x);
const out=(reason,extra={})=>({policy:"HELIX_INTEGRATED_RESEARCH_Q049A",scope:SCOPE,executionDecision:"WAIT",reason,review:"NONE",original:null,adaptive:null,fusion:null,mark:null,proposal:null,...extra,sourceAuthenticated:false,alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false,executionAuthorized:false,actualFill:false});
const sides=["LONG","SHORT"];
const originalCandidate=v=>["CANDIDATE_LONG","CANDIDATE_SHORT"].includes(v.state)&&sides.includes(v.side);
export function planResearchTick(input,helixRiskReference){
 try{
  if(!input||input.classification!=="HYPOTHETICAL_RESEARCH_TICK"||input.scope!==SCOPE||input.sourceAuthenticated!==false||input.actualBook!==false||!stamp(input.now)||input.now%M!==0)return out("INPUT_CLASSIFICATION_VETO");
  const {now,frame,quote,run,rows,crisisInput,context,report,core,control}=input;
  if(!run||!id(run.runId)||!id(run.ownerId)||run.symbol!=="BTC"||run.source!=="BINANCE_USDM_CAPTURED_BOOK"||!["RUNNING","PAUSED","RISK_HALTED"].includes(run.status)||!Number.isSafeInteger(run.sequence)||run.sequence<0||!Number.isSafeInteger(run.lastTickAt)||run.lastTickAt<0||run.lastTickAt>=now||!pos(run.initialUsd)||!pos(run.highWaterUsd)||!pos(run.dayStartEquityUsd)||!Number.isSafeInteger(run.dayUtc)||run.dayUtc<0||run.dayUtc>Math.floor(now/D)||!Number.isFinite(run.balanceUsd)||run.balanceUsd<0||!(run.open===null||run.open&&sides.includes(run.open.side)&&id(run.open.decisionId)&&pos(run.open.entry)&&pos(run.open.stop)&&pos(run.open.quantity)&&stamp(run.open.openedAt)&&run.open.openedAt<=run.lastTickAt))return out("RUN_CONTEXT_VETO");
  const quoteOK=quote&&quote.scope===SCOPE&&quote.at===now&&stamp(quote.sourceAt)&&quote.sourceAt<=now&&now-quote.sourceAt<=20000&&pos(quote.bid)&&pos(quote.ask)&&quote.ask>quote.bid&&Number.isFinite(quote.bidDepthUsd)&&quote.bidDepthUsd>=0&&Number.isFinite(quote.askDepthUsd)&&quote.askDepthUsd>=0;
  if(!quoteOK)return out("BOOK_UNAVAILABLE",{review:run.open?"OPERATOR_PROTECTIVE_REVIEW":"NONE"});
  const mark=modeledMark(run,quote);
  if(mark.status!=="MODELED_MARK")return out("MARK_UNAVAILABLE",{review:run.open?"OPERATOR_PROTECTIVE_REVIEW":"NONE"});
  const opening=run.dayUtc===Math.floor(now/D)?run.dayStartEquityUsd:mark.equity;
  const high=Math.max(run.highWaterUsd,mark.equity);
  const riskHalt=mark.equity<=0||opening<=0||(opening-mark.equity)/opening*100>=1.5||(high-mark.equity)/high*100>=6;
  const p=run.open,ref=p?(p.side==="LONG"?quote.bid:quote.ask):null;
  // Protective review must not depend on strategy, fusion or kill-switch availability.
  if(p&&(riskHalt||run.status==="RISK_HALTED"||(p.side==="LONG"?ref<=p.stop:ref>=p.stop)||now-p.openedAt>=72*H)){
   return out("PROTECTIVE_REVIEW_PRIORITY",{mark,review:"PROTECTIVE_EXIT_REVIEW",proposal:null});
  }
  if(riskHalt)return out("CAPITAL_DRAWDOWN_VETO",{mark});
  if(!control||control.scope!==SCOPE||control.ownerId!==run.ownerId||control.runId!==run.runId||control.sequence!==run.sequence||!stamp(control.observedAt)||control.observedAt>now||now-control.observedAt>20000||typeof control.killSwitch!=="boolean"||control.liveDisabled!==true)return out("CONTROL_UNAVAILABLE",{mark});
  if(control.killSwitch||run.status!=="RUNNING")return out(control.killSwitch?"KILL_SWITCH_ACTIVE":"RUN_NOT_ACTIVE",{mark});
  if(!frame||frame.symbol!=="BTC"||frame.instrument!=="PERPETUAL"||frame.asOf!==now||!stamp(frame.observedAt)||frame.observedAt>now||now-frame.observedAt>120000||frame.book?.observedAt!==quote.sourceAt||frame.book?.bid!==quote.bid||frame.book?.ask!==quote.ask||frame.book?.depthUsd!==quote.bidDepthUsd+quote.askDepthUsd||frame.costs?.feeBpsPerSide!==7||frame.costs?.adverseSlippageBpsPerSide!==3)return out("FRAME_QUOTE_OR_COST_MISMATCH",{mark});
  if(quote.bidDepthUsd<HELIX_PROTOCOL.minimumBookDepthUsd/2||quote.askDepthUsd<HELIX_PROTOCOL.minimumBookDepthUsd/2)return out("SIDE_DEPTH_VETO",{mark});
  const original=evaluateHelixResearch({...frame,equityUsd:mark.equity});
  const detail={mark,original};
  if(original.state==="WITHHELD")return out("ORIGINAL_SOURCE_VETO",detail);
  // A single pinned upstream report must belong to this run and exact market.
  if(context?.instrumentId!=="BTCUSDT"||context.venue!=="binance"||context.marketType!=="perpetual"||context.quoteCurrency!=="USDT"||context.contractSpecId!=="linear-v1"||context.actorKey!==run.ownerId||context.sessionEpoch!==run.runId||context.strategyVersion!=="HELIX_RESEARCH_V1"||context.executionMode!=="SHADOW")return out("FUSION_SCOPE_VETO",detail);
  const fusion=fuseReference({context,report,core,cutoff:now,maxAgeMs:20000,helixRiskReference});
  detail.fusion=fusion;
  if(fusion.reason!=="RESEARCH_REFERENCE_ONLY")return out("FUSION_UNAVAILABLE",detail);
  if(!p&&originalCandidate(original))return out("ORIGINAL_CANDIDATE_REVIEW",{...detail,review:"ENTRY_REVIEW",proposal:{kind:"ORIGINAL_REVIEW",side:original.side,entry:original.entryReference,stop:original.invalidation,riskBudgetUsd:original.riskBudgetUsd,maxNotionalUsd:original.maximumNotionalUsd,evidenceTime:original.evidenceTime}});
  // Rebuild the last three labels instead of accepting caller-provided stable regime.
  const cutoff=now-M;
  if(cutoff%H===0){
   if(!Array.isArray(rows)||rows.length>10000)return out("HOURLY_CONTEXT_UNAVAILABLE",detail);
   let previous=null;
   for(let t=cutoff-2*H;t<=cutoff;t+=H){
    detail.adaptive=adaptiveObservation({rows,crisisInput,cutoff:t,previous});
    previous=detail.adaptive.regimeState;
   }
  }
  if(p){
   if(!detail.adaptive||["VETO"].includes(detail.adaptive.mode)||detail.adaptive.reason==="REQUIRED_CONTEXT_UNAVAILABLE")return out("POSITION_MONITOR_ONLY",{...detail,review:"MONITOR"});
   const stop=ratchetStop({side:p.side,stop:p.stop,referenceOpen:ref,rows,cutoff});
   if(stop.state==="RATCHET")return out("STOP_AMEND_RESEARCH_ONLY",{...detail,review:"STOP_AMEND_REVIEW",proposal:{kind:"STOP_REVIEW",oldStop:p.stop,newStop:stop.stop,side:p.side,quantity:p.quantity,reservationRelease:false,mutationAuthorized:false}});
   return out("POSITION_MONITOR_ONLY",{...detail,review:"MONITOR"});
  }
  const a=detail.adaptive;
  if(!a||!["LONG_RESEARCH","SHORT_RESEARCH"].includes(a.mode)||!["REGIME_UNCERTAIN","NO_CONFIRMED_ENTRY","ENTRY_REFERENCE_TOO_DISTANT"].includes(original.reason))return out("NO_ADAPTIVE_CANDIDATE",detail);
  const z=causalAtr(rows,cutoff),hs=frame.fourHour,last=hs.at(-1),tail=hs.slice(-14);
  const atr4=tail.reduce((sum,x,i)=>sum+Math.max(x.high-x.low,Math.abs(x.high-hs[hs.length-15+i].close),Math.abs(x.low-hs[hs.length-15+i].close)),0)/14;
  const v=atr4/last.close,mid=(quote.bid+quote.ask)/2,cost=original.modeledRoundTripCostBps;
  if(z.state!=="RESEARCH"||!Number.isFinite(v)||v<HELIX_PROTOCOL.minimumVolFraction||v>HELIX_PROTOCOL.maximumVolFraction||Math.abs(mid-z.close)>.5*z.atr||!Number.isFinite(cost)||cost<0||cost>HELIX_PROTOCOL.maxCostBps)return out("ADAPTIVE_POLICY_VETO",detail);
  const side=a.mode==="LONG_RESEARCH"?"LONG":"SHORT",stop=mid+(side==="LONG"?-1:1)*HELIX_PROTOCOL.stopAtr*z.atr,budget=mark.equity*HELIX_PROTOCOL.maxRiskPct/100,notional=Math.min(mark.equity*HELIX_PROTOCOL.maxGrossExposurePct/100,budget/(Math.abs(stop-mid)/mid+cost/10000));
  if(!pos(stop)||!pos(budget)||!pos(notional))return out("ADAPTIVE_RISK_VETO",detail);
  // This is deliberately NOT a HELIX_RESEARCH_V1 candidate shape.
  return out("ADAPTIVE_CANDIDATE_REVIEW",{...detail,review:"ENTRY_REVIEW",proposal:{kind:"ADAPTIVE_REVIEW",side,entry:mid,stop,riskBudgetUsd:budget,maxNotionalUsd:notional,evidenceTime:z.latestBarEnd}});
 }catch{return out("RESEARCH_EVALUATION_FAILED");}
}
