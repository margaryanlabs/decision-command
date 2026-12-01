// Presentation only: never authorize a paid action from a plan label.
export function decodeMembership(status,data,now=Date.now()){
 const unavailable={state:'unavailable'};
 if(status===401)return {state:'signed-out'};
 if(status!==200||data?.ok!==true||data.ready!==true||typeof data.recurring!=='boolean')return unavailable;
 if(data.tier==='FREE'&&data.active===false&&data.membership===null&&data.recurring===false)return {state:'verified',tier:'FREE'};
 const m=data.membership;
 if(!['PLUS','PRO'].includes(data.tier)||data.active!==true||!m||!(m.tier===data.tier||(data.tier==='PRO'&&m.tier==='HELIX')))return unavailable;
 if(!['monthly','annual','legacy','stars'].includes(m.cycle)||typeof m.cancelAtPeriodEnd!=='boolean')return unavailable;
 const start=Date.parse(m.activeFrom),end=Date.parse(m.activeUntil);
 if(!Number.isFinite(start)||!Number.isFinite(end)||start>now||end<=now||end<=start)return unavailable;
 if(m.cycle==='legacy'||m.status==='legacy'){
  if(data.tier!=='PRO'||m.tier!=='PRO'||m.cycle!=='legacy'||m.status!=='legacy'||m.cancelAtPeriodEnd)return unavailable;
 }else if(!['active','cancel_at_period_end'].includes(m.status)||m.cancelAtPeriodEnd!==(m.status==='cancel_at_period_end'))return unavailable;
 if(m.tier==='HELIX'&&m.cycle!=='monthly')return unavailable;
 if(data.recurring!==(m.cycle==='stars'&&m.status==='active'))return unavailable;
 // HELIX membership mirrors Charts PRO only, not HELIX execution access.
 return {state:'verified',tier:data.tier,expiresAt:m.activeUntil};
}
export const PLAN_REQUIREMENTS=Object.freeze({PUBLIC_MARKET_CONTEXT:'FREE',DATA_TRUST_AND_WAIT:'FREE',BASIC_RISK:'FREE',SAVED_RISK_BUDGET:'PLUS',PRIVATE_JOURNAL:'PLUS',BASIC_ALERTS:'PLUS',SERVER_RESEARCH:'PRO',SERVER_FOLLOWUP:'PRO',RESEARCH_MEMORY:'PRO',PAPER_BOT_ADVANCED:'PRO',SCANNER_AUTOMATION:'PRO',STRATEGY_PROOF:'PRO',RESEARCH_API_FUTURE:'RESEARCH'});
export function capabilityReadout(capability){
 const minimum=Object.hasOwn(PLAN_REQUIREMENTS,capability)?PLAN_REQUIREMENTS[capability]:null;
 return {minimum,state:!minimum||minimum==='RESEARCH'?'closed':'server-check-required',grantsAccess:false};
}
export function creditReadout(){return {state:'not-connected',balance:null,limit:null,used:null,resetAt:null,canSpend:false}}
