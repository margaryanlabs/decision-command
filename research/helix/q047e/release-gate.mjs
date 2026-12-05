// Q047E structural review only. Never import as a runtime authorization gate.
const H=3600000,D=24*H;
const hex=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const sha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{8,128}$/.test(x);
const time=x=>Number.isSafeInteger(x)&&x>=1e12&&x<=4102444800000;
const pos=x=>typeof x==="number"&&Number.isFinite(x)&&x>0;
const result=(reason,extra={})=>({status:"HOLD",reason,...extra,sourceAuthenticated:false,independentValidation:false,paperReady:false,paperAuthorized:false,liveAuthorized:false,executionAuthorized:false,selectedStrategy:null});
export const REQUIRED=Object.freeze([
 ["NATIVE_CI",null],["SOURCE_CUSTODY",H],["FUNDING_RECONCILIATION",H],
 ["TRANSACTION_CONCURRENCY",null],["TENANT_RLS",null],["JOURNAL_RECOVERY",null],
 ["RUNTIME_ISOLATION",null],["OPERATOR_CONTROL",20000],["PAPER_QA",null],
 ["PROSPECTIVE_VALIDATION",null]
].map(([name,maxAge])=>Object.freeze({name,maxAge})));
const candidateOK=(c,now)=>c?.id==="HELIX_ADAPTIVE_CRISIS"&&c.environment==="RELEASE_QA"&&c.scope==="BINANCE_USDM:BTCUSDT"&&sha(c.commit)&&hex(c.digest)&&time(c.lockedAt)&&c.lockedAt<=now;
export function releaseMatrix(candidate,receipts,now){
 const empty=reason=>result(reason,{gates:REQUIRED.map(g=>({id:g.name,state:"BLOCKED",reason})),structuralPasses:0});
 if(!time(now))return empty("INVALID_CLOCK");
 if(!candidateOK(candidate,now))return empty("NO_LOCKED_CANDIDATE");
 if(!Array.isArray(receipts)||receipts.length>REQUIRED.length)return empty("INVALID_RECEIPT_SET");
 const map=new Map(),hashes=new Set();
 for(const r of receipts){
  if(!r||!REQUIRED.some(g=>g.name===r.gate)||map.has(r.gate)||!hex(r.receiptHash)||hashes.has(r.receiptHash))return empty("DUPLICATE_OR_UNKNOWN_RECEIPT");
  map.set(r.gate,r);hashes.add(r.receiptHash);
 }
 const gates=REQUIRED.map(g=>{
  const r=map.get(g.name);
  const veto=reason=>({id:g.name,state:"BLOCKED",reason});
  if(!r)return veto("EVIDENCE_MISSING");
  if(r.commit!==candidate.commit||r.candidateDigest!==candidate.digest||r.environment!==candidate.environment||r.scope!==candidate.scope)return veto("CANDIDATE_SCOPE_MISMATCH");
  if(!time(r.observedAt)||!time(r.availableAt)||r.observedAt<candidate.lockedAt||r.availableAt<r.observedAt||r.availableAt>now)return veto("EVIDENCE_CLOCK_VETO");
  if(g.maxAge!==null&&now-r.observedAt>g.maxAge)return veto("EVIDENCE_STALE");
  if(r.outcome!=="PASS"||r.classification!=="EXTERNAL_REVIEW_REFERENCE"||r.paperAuthorized!==false||r.liveAuthorized!==false)return veto("EVIDENCE_NOT_ACCEPTABLE");
  if(g.name==="PROSPECTIVE_VALIDATION"&&(candidate.lockedAt>=Date.UTC(2026,11,6)||now<Date.UTC(2027,3,1)||r.observedAt<Date.UTC(2027,3,1)))return veto("PROSPECTIVE_WINDOW_VETO");
  return {id:g.name,state:"STRUCTURAL_ONLY",reason:"EXTERNAL_AUTHENTICATION_REQUIRED"};
 });
 const structuralPasses=gates.filter(g=>g.state==="STRUCTURAL_ONLY").length;
 return result(structuralPasses===REQUIRED.length?"EXTERNAL_AUTHENTICATION_AND_OWNER_REVIEW_REQUIRED":"RELEASE_EVIDENCE_INCOMPLETE",{gates,structuralPasses});
}
export function controlDiagnostic({candidate,control,market,position,action,now}={}){
 const exit=action==="PROTECTIVE_EXIT";
 const stop=reason=>result(reason,{disposition:exit?"OPERATOR_REVIEW_NO_QUOTE_OR_AUTHORITY":"DENY_NEW_EXPOSURE_OR_AMENDMENT"});
 if(!["OPEN","STOP_AMEND","PROTECTIVE_EXIT"].includes(action)||!time(now)||!candidateOK(candidate,now))return stop("ACTION_OR_IDENTITY_VETO");
 const scope=candidate.scope;
 const positionOK=position&&id(position.ownerId)&&id(position.runId)&&id(position.decisionId)&&position.scope===scope&&["LONG","SHORT"].includes(position.side)&&pos(position.quantity)&&pos(position.stop);
 const fresh=market&&market.scope===scope&&market.candidateDigest===candidate.digest&&market.environment===candidate.environment&&market.sourceReady===true&&hex(market.receiptHash)&&time(market.observedAt)&&time(market.availableAt)&&market.observedAt>=candidate.lockedAt&&market.observedAt<=market.availableAt&&market.availableAt<=now&&now-market.observedAt<=20000&&pos(market.bid)&&pos(market.ask)&&market.bid<market.ask;
 if(exit){
  if(!positionOK||!fresh)return stop("PROTECTIVE_CONTEXT_UNAVAILABLE");
  return result("PROTECTIVE_EXIT_INDEPENDENT_REVIEW_REQUIRED",{disposition:"REVIEW_PROTECTIVE_EXIT",killSwitchDoesNotSuppressReview:true,modeledFill:null});
 }
 if(!control||control.scope!==scope||control.candidateDigest!==candidate.digest||control.environment!==candidate.environment||!hex(control.receiptHash)||!time(control.observedAt)||control.observedAt<candidate.lockedAt||control.observedAt>now||now-control.observedAt>20000||typeof control.killSwitch!=="boolean")return stop("CONTROL_UNAVAILABLE");
 if(control.killSwitch)return stop("KILL_SWITCH_ACTIVE");
 if(control.mode!=="PAPER_QA"||control.liveExecutionDisabled!==true||control.runtimeState!=="RUNNING")return stop("RUNTIME_STATE_VETO");
 if(!fresh)return stop("MARKET_SOURCE_UNAVAILABLE");
 if(action==="STOP_AMEND"&&!positionOK)return stop("POSITION_CONTEXT_UNAVAILABLE");
 return stop("EXTERNAL_VERIFICATION_AND_ATOMIC_RUNTIME_GATE_REQUIRED");
}
