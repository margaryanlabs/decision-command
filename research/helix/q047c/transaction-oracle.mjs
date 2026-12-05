// Q047C deterministic offline transaction oracle; no DB writes, orders or authority.
const MICRO=1000000;
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{8,128}$/.test(x);
const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const int=x=>Number.isSafeInteger(x)&&x>=0;
const pos=x=>typeof x==="number"&&Number.isFinite(x)&&x>0;
const time=x=>Number.isSafeInteger(x)&&x>=1e12&&x<=4102444800000;
const out=(reason,extra={})=>({status:"WAIT",reason,...extra,sourceAuthenticated:false,databaseCommitted:false,paperAuthorized:false,liveAuthorized:false});
const validPosition=p=>p&&id(p.decisionId)&&["LONG","SHORT"].includes(p.side)&&pos(p.entry)&&pos(p.stop)&&pos(p.quantity);
const micros=x=>Math.ceil(x*MICRO);
function reserveValues(p){
 if(!validPosition(p)||p.side==="LONG"&&p.stop>=p.entry||p.side==="SHORT"&&p.stop<=p.entry)return null;
 const allocated=micros(p.entry*p.quantity),risk=micros(Math.abs(p.entry-p.stop)*p.quantity+p.entry*p.quantity*.002);
 return int(allocated)&&int(risk)&&allocated>0&&risk>0?{allocated,risk}:null;
}
function validBudget(b){
 return b&&id(b.ownerId)&&int(b.revision)&&typeof b.entriesEnabled==="boolean"&&int(b.maxPositions)&&b.maxPositions>=1&&b.maxPositions<=3&&int(b.maxAllocated)&&b.maxAllocated>=20*MICRO&&b.maxAllocated<=25000*MICRO&&int(b.maxRisk)&&b.maxRisk>0&&b.maxRisk<=250*MICRO&&Array.isArray(b.reservations)&&b.reservations.length<=3&&b.reservations.every(r=>r&&r.ownerId===b.ownerId&&id(r.runId)&&id(r.decisionId)&&int(r.allocated)&&r.allocated>0&&int(r.risk)&&r.risk>0)&&new Set(b.reservations.map(r=>r.runId)).size===b.reservations.length;
}
export function reserveOracle(b,request){
 if(!validBudget(b)||!request||!id(request.runId)||!id(request.ownerId)||request.ownerId!==b.ownerId||!int(request.runSequence)||!int(request.expectedRunSequence)||!int(request.expectedRevision)||!pos(request.equityUsd)||request.equityUsd<100)return out("INVALID_RESERVATION_INPUT");
 if(request.expectedRevision!==b.revision||request.expectedRunSequence!==request.runSequence||!Number.isSafeInteger(b.revision+1))return out("CAS_CONFLICT");
 if(request.runFlat!==true||b.reservations.some(r=>r.runId===request.runId))return out("RUN_ALREADY_RESERVED");
 if(!b.entriesEnabled)return out("ENTRIES_DISABLED");
 const p=request.position,v=reserveValues(p);
 if(!v||v.allocated<20*MICRO||v.allocated>Math.floor(request.equityUsd*.25*MICRO)||v.risk>Math.floor(request.equityUsd*.0025*MICRO))return out("PER_RUN_RISK_VETO");
 const allocated=b.reservations.reduce((s,r)=>s+r.allocated,v.allocated),risk=b.reservations.reduce((s,r)=>s+r.risk,v.risk);
 if(!int(allocated)||!int(risk)||b.reservations.length>=b.maxPositions||allocated>b.maxAllocated||risk>b.maxRisk)return out("PORTFOLIO_BUDGET_VETO");
 const reservation={ownerId:b.ownerId,runId:request.runId,decisionId:p.decisionId,...v};
 return out("HYPOTHETICAL_RESERVATION_ONLY",{reservation,nextBudget:{...b,revision:b.revision+1,reservations:[...b.reservations,reservation]}});
}
export function stopAmendOracle(b,run,request,quote,now){
 if(!validBudget(b)||!run||!request||!quote||!time(now)||run.ownerId!==b.ownerId||request.ownerId!==run.ownerId||!id(run.runId)||request.runId!==run.runId||!validPosition(run.open)||request.decisionId!==run.open.decisionId||run.status!=="RUNNING")return out("IDENTITY_OR_STATE_VETO");
 if(!int(run.sequence)||!int(request.expectedRunSequence)||!int(request.expectedRevision)||request.expectedRunSequence!==run.sequence||request.expectedRevision!==b.revision||request.oldStop!==run.open.stop||!Number.isSafeInteger(run.sequence+1)||!Number.isSafeInteger(b.revision+1))return out("CAS_CONFLICT");
 const p=run.open,r=b.reservations.find(r=>r.runId===run.runId&&r.decisionId===p.decisionId);
 if(!r||r.allocated!==micros(p.entry*p.quantity))return out("RESERVATION_MISSING_OR_MISMATCH");
 if(!time(quote.at)||!time(quote.sourceAt)||quote.at>now||now-quote.at>20000||quote.sourceAt>quote.at||quote.at-quote.sourceAt>20000||now-quote.sourceAt>20000||quote.scope!=="BINANCE_USDM:BTCUSDT"||run.symbol!=="BTC"||!pos(quote.bid)||!pos(quote.ask)||quote.ask<=quote.bid||!time(run.lastTickAt)||quote.at<=run.lastTickAt)return out("QUOTE_VETO");
 const ref=p.side==="LONG"?quote.bid:quote.ask;
 if(p.side==="LONG"?ref<=p.stop:ref>=p.stop)return out("PROTECTIVE_EXIT_PRIORITY");
 if(!hash(request.evidenceHash)||!time(request.evidenceAt)||request.evidenceAt>quote.sourceAt||now-request.evidenceAt>4*3600000+120000||!pos(request.newStop))return out("EVIDENCE_OR_STOP_VETO");
 const n=request.newStop;
 if(p.side==="LONG"?(n<=p.stop||n>=ref):(n>=p.stop||n<=ref))return out("NON_MONOTONIC_OR_CROSSED_STOP");
 // Reserve the original full notional and risk: no gain-based release.
 const riskAt=s=>micros(Math.max(0,p.side==="LONG"?p.entry-s:s-p.entry)*p.quantity+p.entry*p.quantity*.002);
 const oldLoss=riskAt(p.stop),loss=riskAt(n);
 if(!int(oldLoss)||oldLoss>r.risk||!int(loss)||loss>oldLoss||loss>r.risk)return out("RESERVED_RISK_VETO");
 return out("HYPOTHETICAL_STOP_AMENDMENT_ONLY",{amendment:{ownerId:run.ownerId,runId:run.runId,decisionId:p.decisionId,expectedRunSequence:run.sequence,expectedRevision:b.revision,oldStop:p.stop,newStop:n,evidenceHash:request.evidenceHash,evidenceAt:request.evidenceAt,quoteAt:quote.at,reservedRisk:r.risk,reservedAllocated:r.allocated},nextSequence:run.sequence+1,nextRevision:b.revision+1,reservationUnchanged:true});
}
