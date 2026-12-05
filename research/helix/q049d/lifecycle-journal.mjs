// Q049D: offline full-lifecycle journal; caller must persist/attest separately.
import {canonical,digest} from "../q047d/journal.mjs";
import {simulateTick,settleFixtureFunding} from "../q049c/unified-simulator.mjs";
const MAX=128,SCOPE="BINANCE_USDM:BTCUSDT",M=60000,D=86400000;
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{8,128}$/.test(x);
const hex=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const int=x=>Number.isSafeInteger(x)&&x>=0;
const stamp=x=>int(x)&&x>=1e12&&x<=4102444800000;
const pos=x=>typeof x==="number"&&Number.isFinite(x)&&x>0;
const copy=x=>JSON.parse(canonical(x)),same=(a,b)=>canonical(a)===canonical(b);
const hash=(domain,x)=>digest("Q049D_"+domain,x);
const out=(reason,extra={})=>({status:"WAIT",reason,...extra,actualFill:false,sourceAuthenticated:false,databaseCommitted:false,paperAuthorized:false,liveAuthorized:false,executionAuthorized:false});
const mandate=r=>r&&pos(r.riskPerTradePct)&&r.riskPerTradePct<=.25&&pos(r.dailyStopPct)&&r.dailyStopPct<=1.5&&pos(r.peakDrawdownPct)&&r.peakDrawdownPct<=6&&pos(r.grossExposurePct)&&r.grossExposurePct<=25&&pos(r.maximumHoldingHours)&&r.maximumHoldingHours<=72&&pos(r.maxSpreadBps)&&r.maxSpreadBps<=12&&pos(r.minimumBookDepthUsd)&&r.minimumBookDepthUsd>=100000&&["BOTH","LONG_ONLY","SHORT_ONLY"].includes(r.direction);
function genesisOK(g){
 const s=g?.simulation,r=s?.run,b=s?.budget;
 return g?.classification==="Q049D_OFFLINE_GENESIS"&&g.halt===null&&g.lastCommandAt===r?.lastTickAt&&g.lastKind==="GENESIS"&&mandate(g.risk)&&s?.classification==="SYNTHETIC_SINGLE_RUN_STATE"&&r?.source==="BINANCE_USDM_CAPTURED_BOOK"&&r.symbol==="BTC"&&r.status==="RUNNING"&&id(r.ownerId)&&id(r.runId)&&r.open===null&&r.sequence===0&&r.lastFundingAt===0&&r.lastEntryEvidenceAt===0&&s.fundingObservedAt===0&&stamp(r.lastTickAt)&&r.dayUtc===Math.floor(r.lastTickAt/D)&&pos(r.initialUsd)&&r.balanceUsd===r.initialUsd&&r.highWaterUsd===r.initialUsd&&r.dayStartEquityUsd===r.initialUsd&&b?.ownerId===r.ownerId&&b.revision===0&&b.entriesEnabled===true&&b.maxPositions===1&&int(b.maxAllocated)&&b.maxAllocated>=20000000&&b.maxAllocated<=25000000000&&int(b.maxRisk)&&b.maxRisk>0&&b.maxRisk<=250000000&&Array.isArray(b.reservations)&&b.reservations.length===0;
}
export function createLifecycle(s,risk){
 try{
  const genesis=copy({classification:"Q049D_OFFLINE_GENESIS",simulation:s,risk,halt:null,lastCommandAt:s.run.lastTickAt,lastKind:"GENESIS"});
  if(!genesisOK(genesis))return out("GENESIS_VETO");
  const anchor=hash("GENESIS",genesis);
  return out("OFFLINE_GENESIS",{journal:{genesis,anchor,events:[],head:{hash:anchor,state:copy(genesis)}}});
 }catch{return out("GENESIS_VETO");}
}
function transition(state,c,helixRiskReference){
 const s=state.simulation,r=s.run,b=s.budget,req=c?.request;
 if(!id(c?.requestId)||!["TICK","FUNDING"].includes(c.kind)||!req||c.ownerId!==r.ownerId||c.runId!==r.runId||req.expectedSequence!==r.sequence||req.expectedRevision!==b.revision)return {reason:"COMMAND_OR_CAS_VETO"};
 const at=c.kind==="TICK"?req.observation?.now:req.event?.observedAt;
 if(!stamp(at)||at<state.lastCommandAt||at===state.lastCommandAt&&!(state.lastKind==="FUNDING"&&c.kind==="TICK"))return {reason:"COMMAND_CLOCK_VETO"};
 if(c.kind==="TICK"){
  const o=req.observation;
  if(o?.classification!=="HYPOTHETICAL_RESEARCH_TICK"||o.scope!==SCOPE||o.actualBook!==false||o.sourceAuthenticated!==false||at%M!==0||at<=r.lastTickAt||at<s.fundingObservedAt||!same(req.risk,state.risk))return {reason:"TICK_SCOPE_OR_MANDATE_VETO"};
 }else if(req.classification!=="SYNTHETIC_FUNDING_FIXTURE"||req.scope!==SCOPE||req.sourceAuthenticated!==false)return {reason:"FUNDING_SCOPE_VETO"};
 const x=c.kind==="TICK"?simulateTick(s,req,helixRiskReference):settleFixtureFunding(s,req);
 let next=x.next,halt=state.halt,action=x.action;
 if(!next&&r.open&&c.kind==="TICK"&&x.action==="OPERATOR_REVIEW"){
  // Latch without consuming market/funding clocks or releasing reserve.
  if(!Number.isSafeInteger(r.sequence+1))return {reason:"SEQUENCE_OVERFLOW"};
  next={...s,run:{...r,status:"RISK_HALTED",sequence:r.sequence+1}};
  halt=halt??{reason:x.reason,at};
  action="LATCH_HALT";
 }
 if(!next)return {reason:x.reason};
 if(next.run.sequence!==r.sequence+1||next.run.ownerId!==r.ownerId||next.run.runId!==r.runId||next.budget.ownerId!==b.ownerId)return {reason:"TRANSITION_IDENTITY_VETO"};
 if(next.run.status==="RISK_HALTED"&&!halt)halt={reason:x.reason,at};
 if(halt&&next.run.status!=="RISK_HALTED")return {reason:"HALT_REGRESSION_VETO"};
 const summary={action,reason:x.reason,modeledFill:x.modeledFill??null,equity:x.equity??null,cashflowUsd:x.cashflowUsd??null,planReason:x.plan?.reason??null};
 return {reason:"OK",state:{...state,simulation:next,halt,lastCommandAt:at,lastKind:c.kind},summary};
}
function eventFor(prev,ordinal,c,step){
 const body={ordinal,previousHash:prev,requestId:c.requestId,commandHash:hash("COMMAND",c),summary:copy(step.summary),stateAfter:copy(step.state)};
 return {...body,eventHash:hash("EVENT",body)};
}
// Commands are separate immutable-by-hash archive records. Recovery requires
// all of them, not just an asserted hash or a saved state.
export function recoverLifecycle(journal,commands,expectedAnchor,expectedHead,helixRiskReference){
 try{
  if(typeof helixRiskReference!=="function"||!hex(expectedAnchor)||!hex(expectedHead)||!journal||!genesisOK(journal.genesis)||journal.anchor!==expectedAnchor||hash("GENESIS",journal.genesis)!==expectedAnchor||!Array.isArray(journal.events)||!Array.isArray(commands)||journal.events.length!==commands.length||commands.length>MAX)return out("ANCHOR_OR_ARCHIVE_VETO");
  let state=copy(journal.genesis),prev=expectedAnchor;const ids=new Set(),events=[];
  for(let i=0;i<commands.length;i++){
   const c=copy(commands[i]),e=journal.events[i];
   if(!c||ids.has(c.requestId))return out("DUPLICATE_REQUEST",{ordinal:i+1});
   if(!e||e.commandHash!==hash("COMMAND",c))return out("COMMAND_HASH_MISMATCH",{ordinal:i+1});
   const step=transition(state,c,helixRiskReference);
   if(step.reason!=="OK")return out("REPLAY_TRANSITION_VETO",{ordinal:i+1,detail:step.reason});
   const expected=eventFor(prev,i+1,c,step);
   if(!same(e,expected))return out("EVENT_MISMATCH",{ordinal:i+1});
   ids.add(c.requestId);events.push(expected);prev=expected.eventHash;state=step.state;
  }
  if(journal.head?.hash!==prev||!same(journal.head.state,state))return out("RUN_HEAD_MISMATCH");
  if(prev!==expectedHead)return out("EXPECTED_HEAD_MISMATCH");
  return out("STRUCTURAL_RECOVERY_ONLY",{journal:{genesis:copy(journal.genesis),anchor:expectedAnchor,events,head:{hash:prev,state:copy(state)}},checked:events.length});
 }catch{return out("INVALID_ARCHIVE_JSON");}
}
export function appendLifecycle(journal,commands,command,expectedAnchor,expectedHead,helixRiskReference){
 const verified=recoverLifecycle(journal,commands,expectedAnchor,expectedHead,helixRiskReference);
 if(verified.reason!=="STRUCTURAL_RECOVERY_ONLY")return verified;
 try{
  const j=verified.journal,c=copy(command);
  if(!id(c?.requestId))return out("COMMAND_VETO");
  const prior=j.events.find(e=>e.requestId===c.requestId);
  if(prior)return prior.commandHash===hash("COMMAND",c)?out("EXACT_DUPLICATE",{eventHash:prior.eventHash,journal:j}):out("REQUEST_ID_CONFLICT");
  if(j.events.length>=MAX)return out("JOURNAL_CAP");
  const step=transition(j.head.state,c,helixRiskReference);
  if(step.reason!=="OK")return out(step.reason);
  const e=eventFor(j.head.hash,j.events.length+1,c,step);
  return out("HYPOTHETICAL_ATOMIC_APPEND",{eventHash:e.eventHash,archivedCommand:c,journal:{...j,events:[...j.events,e],head:{hash:e.eventHash,state:copy(step.state)}},summary:e.summary});
 }catch{return out("INVALID_COMMAND_JSON");}
}
