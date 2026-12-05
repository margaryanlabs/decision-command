// Q049C: single-run hypothetical simulation only; NEVER import into runtime.
import {planResearchTick} from "../q049a/decision-engine.mjs";
import {advanceMarkedPaper} from "../q049b/marked-transition.mjs";
import {applyHelixPaperFunding} from "../../../src/domain/veto-helix-paper-simulator.ts";
import {reserveOracle,stopAmendOracle} from "../q047c/transaction-oracle.mjs";
const SCOPE="BINANCE_USDM:BTCUSDT",U=1000000,H=3600000,M=60000;
const pos=x=>typeof x==="number"&&Number.isFinite(x)&&x>0;
const int=x=>Number.isSafeInteger(x)&&x>=0;
const stamp=x=>int(x)&&x>=1e12&&x<=4102444800000;
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{8,128}$/.test(x);
const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const result=(reason,extra={})=>({classification:"UNIFIED_OFFLINE_SIMULATION_Q049C",executionDecision:"WAIT",reason,action:"WAIT",next:null,modeledFill:null,equity:null,plan:null,...extra,sourceAuthenticated:false,databaseCommitted:false,actualFill:false,paperAuthorized:false,liveAuthorized:false,executionAuthorized:false,validatedProfitability:false});
function validState(s){
 const r=s?.run,b=s?.budget;
 if(s?.classification!=="SYNTHETIC_SINGLE_RUN_STATE"||!r||!b||!id(r.runId)||!id(r.ownerId)||r.symbol!=="BTC"||r.source!=="BINANCE_USDM_CAPTURED_BOOK"||r.ownerId!==b.ownerId||!int(r.sequence)||!int(b.revision)||!Number.isSafeInteger(r.sequence+1)||!Number.isSafeInteger(b.revision+1)||!int(r.lastTickAt)||!int(s.fundingObservedAt)||typeof b.entriesEnabled!=="boolean"||b.maxPositions!==1||!int(b.maxAllocated)||b.maxAllocated<20*U||b.maxAllocated>25000*U||!int(b.maxRisk)||b.maxRisk<=0||b.maxRisk>250*U||!Array.isArray(b.reservations))return false;
 if(r.open===null)return b.reservations.length===0;
 const p=r.open,z=b.reservations[0];
 return !!p&&id(p.decisionId)&&["LONG","SHORT"].includes(p.side)&&pos(p.entry)&&pos(p.quantity)&&pos(p.stop)&&b.reservations.length===1&&z?.ownerId===r.ownerId&&z.runId===r.runId&&z.decisionId===p.decisionId&&int(z.allocated)&&z.allocated===Math.ceil(p.entry*p.quantity*U)&&z.allocated<=b.maxAllocated&&int(z.risk)&&z.risk<=b.maxRisk&&z.risk>=Math.ceil((Math.max(0,p.side==="LONG"?p.entry-p.stop:p.stop-p.entry)*p.quantity+p.entry*p.quantity*.002)*U);
}
const boundOK=r=>r&&pos(r.riskPerTradePct)&&r.riskPerTradePct<=.25&&pos(r.dailyStopPct)&&r.dailyStopPct<=1.5&&pos(r.peakDrawdownPct)&&r.peakDrawdownPct<=6&&pos(r.grossExposurePct)&&r.grossExposurePct<=25&&pos(r.maximumHoldingHours)&&r.maximumHoldingHours<=72&&pos(r.maxSpreadBps)&&r.maxSpreadBps<=12&&pos(r.minimumBookDepthUsd)&&r.minimumBookDepthUsd>=100000&&["BOTH","LONG_ONLY","SHORT_ONLY"].includes(r.direction);
const cas=(s,req)=>req?.expectedSequence===s.run.sequence&&req.expectedRevision===s.budget.revision;
export function simulateTick(s,req,helixRiskReference){
 try{
  if(!validState(s))return result("STATE_OR_RESERVATION_VETO");
  if(!cas(s,req))return result("CAS_CONFLICT");
  const o=req.observation,q=o?.quote,r=s.run,b=s.budget;
  if(o?.classification!=="HYPOTHETICAL_RESEARCH_TICK"||o.scope!==SCOPE||o.actualBook!==false||o.sourceAuthenticated!==false||!stamp(o.now)||o.now%M!==0||o.now<=r.lastTickAt||o.now<s.fundingObservedAt)return result("OBSERVATION_VETO");
  if(!q||q.scope!==SCOPE||q.at!==o.now)return result("BOOK_UNAVAILABLE",{action:r.open?"OPERATOR_REVIEW":"WAIT"});
  const coverage=req.fundingCoverage;
  if(coverage?.kind!=="SYNTHETIC_FIXTURE_NO_UNMODELED_SETTLEMENT"||coverage.from!==r.lastTickAt||coverage.through!==o.now)return result("FUNDING_FIXTURE_COVERAGE_VETO",{action:r.open?"OPERATOR_REVIEW":"WAIT"});
  const risk=boundOK(req.risk)?req.risk:null;
  const passive=advanceMarkedPaper(r,q,null,null,risk);
  const done=(x,reason,budget=b,plan=null)=>result(reason,{action:x.action,next:{...s,run:x.next,budget},modeledFill:x.fill,equity:x.estimatedEquityUsd,plan});
  if(passive.state!=="RECORDED")return result(passive.reason,{action:passive.action==="RISK_HALT"||r.open?"OPERATOR_REVIEW":"WAIT",equity:passive.estimatedEquityUsd});
  if(passive.action==="CLOSE")return done(passive,"MODELED_PROTECTIVE_CLOSE",{...b,revision:b.revision+1,reservations:[]});
  if(passive.action==="RISK_HALT")return done(passive,"MODELED_RISK_HALT");
  if(!risk)return done(passive,"RISK_MANDATE_VETO");
  // Ignore externally supplied run/verdict. Recompute proposal for exact state.
  const plan=planResearchTick({...o,run:r},helixRiskReference);
  if(r.open){
   if(plan.reason!=="STOP_AMEND_RESEARCH_ONLY"||plan.proposal?.kind!=="STOP_REVIEW")return done(passive,plan.reason,b,plan);
   const p=plan.proposal,evidence=o.core?.records?.[0]?.contentSha256;
   if(!hash(evidence))return done(passive,"STOP_EVIDENCE_REFERENCE_VETO",b,plan);
   const z=stopAmendOracle(b,r,{ownerId:r.ownerId,runId:r.runId,decisionId:r.open.decisionId,expectedRunSequence:r.sequence,expectedRevision:b.revision,oldStop:p.oldStop,newStop:p.newStop,evidenceHash:evidence,evidenceAt:o.now-M-H},q,o.now);
   if(z.reason!=="HYPOTHETICAL_STOP_AMENDMENT_ONLY")return done(passive,z.reason,b,plan);
   return done({...passive,action:"STOP_AMEND",next:{...passive.next,open:{...passive.next.open,stop:p.newStop}}},"MODELED_STOP_AMEND",{...b,revision:z.nextRevision},plan);
  }
  if(plan.review!=="ENTRY_REVIEW"||!["ORIGINAL_REVIEW","ADAPTIVE_REVIEW"].includes(plan.proposal?.kind))return done(passive,plan.reason,b,plan);
  const p=plan.proposal;
  if(!id(req.decisionId))return done(passive,"DECISION_ID_VETO",b,plan);
  // This private conversion is local-only. Never expose or dispatch the verdict.
  const v={version:"HELIX_RESEARCH_V1",state:p.side==="LONG"?"CANDIDATE_LONG":"CANDIDATE_SHORT",side:p.side,reason:p.kind,entryReference:p.entry,invalidation:p.stop,riskBudgetUsd:p.riskBudgetUsd,maximumNotionalUsd:p.maxNotionalUsd,evidenceTime:p.evidenceTime,paperAuthorized:false,liveAuthorized:false,validatedProfitability:false};
  const x=advanceMarkedPaper(r,q,v,req.decisionId,risk);
  if(x.state!=="RECORDED"||x.action!=="OPEN")return x.state==="RECORDED"?done(x,x.reason,b,plan):done(passive,x.reason,b,plan);
  const reserved=reserveOracle(b,{ownerId:r.ownerId,runId:r.runId,runSequence:r.sequence,expectedRunSequence:req.expectedSequence,expectedRevision:req.expectedRevision,runFlat:true,equityUsd:r.balanceUsd,position:x.next.open});
  if(reserved.reason!=="HYPOTHETICAL_RESERVATION_ONLY")return done(passive,reserved.reason,b,plan);
  return done(x,"MODELED_OPEN",reserved.nextBudget,plan);
 }catch{return result("SIMULATION_FAILED");}
}
export function settleFixtureFunding(s,req){
 try{
  if(!validState(s))return result("STATE_OR_RESERVATION_VETO");
  if(!cas(s,req))return result("CAS_CONFLICT");
  const r=s.run,f=req.event;
  if(req.classification!=="SYNTHETIC_FUNDING_FIXTURE"||req.scope!==SCOPE||req.sourceAuthenticated!==false||!r.open||!f||!stamp(f.settledAt)||!stamp(f.observedAt)||f.eventId!=="fixture_funding_"+f.settledAt||f.settledAt<=r.lastTickAt||f.observedAt<=Math.max(r.lastTickAt,s.fundingObservedAt))return result("FUNDING_FIXTURE_VETO");
  const x=applyHelixPaperFunding(r,f);
  if(x.state!=="RECORDED")return result(x.reason);
  return result("MODELED_FUNDING_SETTLED",{action:"FUNDING",next:{...s,run:{...x.next,sequence:r.sequence+1},fundingObservedAt:f.observedAt},cashflowUsd:x.next.balanceUsd-r.balanceUsd});
 }catch{return result("FUNDING_SIMULATION_FAILED");}
}
