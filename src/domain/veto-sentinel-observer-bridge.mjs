/** S18–S20 research adapters. Not authentication, an alert queue, a worker,
 * a portfolio calculator, or delivery. Trusted caller must bind actor/scope,
 * verify receipts, source rights, and session before invoking. */
const stamp=x=>Number.isSafeInteger(x)&&x>=1e12&&x<=4102444800000;
const str=x=>typeof x==="string"&&x.length<=256&&x.trim().length>0;
const num=x=>typeof x==="number"&&Number.isFinite(x);
const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const scopeKeys=["instrumentId","venue","marketType","quoteCurrency"];
const same=(a,b)=>!!a&&!!b&&scopeKeys.every(k=>str(a[k])&&a[k]===b[k]);
const allowed=Object.freeze({LCX:Object.freeze({spreadBps:"BPS"}),LCI:Object.freeze({velocityQuotePerSecond:"QUOTE_PER_SECOND"}),LVI:Object.freeze({oiToTrailingVolume:"RATIO"}),MCI:Object.freeze({jointDownFrequency:"RATIO"})});
const off=reason=>Object.freeze({state:"UNAVAILABLE",reason,notice:null,tradeAuthorized:false,delivery:"NOT_QUEUED",monitoring:"NOT_ATTESTED"});
const validMetric=(metric,value)=>num(value)&&value>=0&&(metric!=="jointDownFrequency"||value<=1)&&(metric!=="spreadBps"||value<10000);
const noticeId=(ruleId,ruleVersion,observedAt,evidenceId)=>JSON.stringify(["sentinel-research",ruleId,ruleVersion,observedAt,evidenceId]);
function validSession(s){return !!s&&str(s.actorKey)&&str(s.sessionEpoch)}
function reviewCondition(rule,prior,observation,session,now){
 if(!validSession(session)||!rule||rule.actorKey!==session.actorKey||rule.sessionEpoch!==session.sessionEpoch||!stamp(now)||!str(rule.ruleId)||!str(rule.ruleVersion)||!same(rule.scope,rule.scope)||!stamp(rule.createdAt)||!stamp(rule.expiresAt)||rule.createdAt>=rule.expiresAt||rule.createdAt>now||!Number.isSafeInteger(rule.maxAgeMs)||rule.maxAgeMs<=0||!Number.isSafeInteger(rule.intervalMs)||rule.intervalMs<=0||!Object.hasOwn(allowed,rule.component)||!Object.hasOwn(allowed[rule.component],rule.metric)||allowed[rule.component][rule.metric]!==rule.unit||!["ABOVE","BELOW"].includes(rule.direction)||!validMetric(rule.metric,rule.threshold)||rule.origin!=="EXPLICIT_USER_RESEARCH_CONDITION")return off("INVALID_RULE_OR_SESSION");
 if(now>=rule.expiresAt)return off("EXPIRED");
 const o=observation;
 if(!o||!same(o.scope,rule.scope)||o.component!==rule.component||o.metric!==rule.metric||o.unit!==rule.unit||o.state!=="OBSERVED_FEATURES"||o.score!==null||o.tradeAuthorized!==false||!hash(o.evidenceId)||!str(o.modelVersion)||!validMetric(rule.metric,o.value)||!stamp(o.observedAt)||!stamp(o.availableAt)||o.observedAt<=rule.createdAt||o.observedAt>o.availableAt||o.availableAt>now||now-o.observedAt>rule.maxAgeMs||!["PARTIAL","SOURCE_COMPLETE"].includes(o.coverage))return off("UNADMITTED_OBSERVATION");
 const key=JSON.stringify([session.actorKey,session.sessionEpoch,rule.ruleId,rule.ruleVersion,scopeKeys.map(k=>rule.scope[k]),rule.component,rule.metric,rule.unit,rule.direction,rule.threshold,rule.createdAt,rule.expiresAt,rule.maxAgeMs,rule.intervalMs]);
 const met=rule.direction==="ABOVE"?o.value>rule.threshold:o.value<rule.threshold;
 if(prior){
  if(prior.key!==key||!["BASELINE","TRACKING"].includes(prior.state)||!stamp(prior.observedAt)||!stamp(prior.availableAt)||prior.observedAt>prior.availableAt||prior.availableAt>now||prior.observedAt<=rule.createdAt||!hash(prior.evidenceId)||!validMetric(rule.metric,prior.value)||typeof prior.met!=="boolean"||prior.met!==(rule.direction==="ABOVE"?prior.value>rule.threshold:prior.value<rule.threshold)||prior.modelVersion!==o.modelVersion)return off("RESET_REQUIRED");
  if(o.observedAt===prior.observedAt)return prior.evidenceId===o.evidenceId&&prior.met===met&&prior.value===o.value&&prior.availableAt===o.availableAt?Object.freeze({...prior,notice:null}):off("REVISION_RESET_REQUIRED");
  if(o.observedAt-prior.observedAt!==rule.intervalMs||prior.evidenceId===o.evidenceId||o.availableAt<prior.availableAt||now-prior.observedAt>rule.maxAgeMs+rule.intervalMs)return off("DATA_GAP_OR_DUPLICATE");
 }
 const notice=prior&&!prior.met&&met?Object.freeze({kind:"SENTINEL_RESEARCH_CONDITION",id:noticeId(rule.ruleId,rule.ruleVersion,o.observedAt,o.evidenceId),actorKey:session.actorKey,sessionEpoch:session.sessionEpoch,ruleId:rule.ruleId,ruleVersion:rule.ruleVersion,scope:Object.freeze(Object.fromEntries(scopeKeys.map(k=>[k,rule.scope[k]]))),component:rule.component,metric:rule.metric,unit:rule.unit,value:o.value,threshold:rule.threshold,direction:rule.direction,observedAt:o.observedAt,availableAt:o.availableAt,evidenceId:o.evidenceId,modelVersion:o.modelVersion,coverage:o.coverage,expiresAt:rule.expiresAt,delivery:"NOT_QUEUED",tradeAuthorized:false,calibratedRisk:false}):null;
 return Object.freeze({state:prior?"TRACKING":"BASELINE",key,met,value:o.value,observedAt:o.observedAt,availableAt:o.availableAt,evidenceId:o.evidenceId,modelVersion:o.modelVersion,notice,tradeAuthorized:false,delivery:"NOT_QUEUED",monitoring:"NOT_ATTESTED"});
}
function mobileResearchNotice(n,session,now,maxAgeMs){
 if(!validSession(session)||!n||n.actorKey!==session.actorKey||n.sessionEpoch!==session.sessionEpoch||n.kind!=="SENTINEL_RESEARCH_CONDITION"||n.delivery!=="NOT_QUEUED"||n.tradeAuthorized!==false||n.calibratedRisk!==false||!str(n.ruleId)||!str(n.ruleVersion)||n.id!==noticeId(n.ruleId,n.ruleVersion,n.observedAt,n.evidenceId)||!same(n.scope,n.scope)||!Object.hasOwn(allowed,n.component)||!Object.hasOwn(allowed[n.component],n.metric)||allowed[n.component][n.metric]!==n.unit||!validMetric(n.metric,n.value)||!validMetric(n.metric,n.threshold)||!["ABOVE","BELOW"].includes(n.direction)||!(n.direction==="ABOVE"?n.value>n.threshold:n.value<n.threshold)||!hash(n.evidenceId)||!str(n.modelVersion)||!stamp(now)||!stamp(n.observedAt)||!stamp(n.availableAt)||!stamp(n.expiresAt)||n.observedAt>n.availableAt||n.availableAt>now||now>=n.expiresAt||!Number.isSafeInteger(maxAgeMs)||maxAgeMs<=0||now-n.observedAt>maxAgeMs||!["PARTIAL","SOURCE_COMPLETE"].includes(n.coverage))return null;
 return Object.freeze({kind:"sentinel-research",id:n.id,scope:Object.freeze(Object.fromEntries(scopeKeys.map(k=>[k,n.scope[k]]))),component:n.component,metric:n.metric,unit:n.unit,value:n.value,threshold:n.threshold,direction:n.direction,observedAt:n.observedAt,evidenceId:n.evidenceId,coverage:n.coverage,delivery:"NOT_QUEUED",tradeAuthorized:false,calibratedRisk:false});
}
/** Convert existing same-date manual USD ledger marks to existing WhatIf input.
 * No new PnL calculator. Caller explicitly supplies every hypothetical shock. */
function preparePortfolioStress(ledger,scenario,session,owner){
 const fail=reason=>({state:"UNAVAILABLE",reason,tradeAuthorized:false});
 if(!validSession(session)||!validSession(owner)||session.actorKey!==owner.actorKey||session.sessionEpoch!==owner.sessionEpoch)return fail("SESSION_MISMATCH");
 if(!ledger||ledger.base!=="USD"||!str(ledger.asOf)||ledger.missingMarks!==0||!num(ledger.cash)||ledger.cash<0||!num(ledger.netAssetValue)||ledger.netAssetValue<=0||!Array.isArray(ledger.positions)||ledger.positions.length>29||!scenario||scenario.kind!=="EXPLICIT_HYPOTHETICAL_SHOCK"||scenario.valuationDate!==ledger.asOf||!Array.isArray(scenario.shocks)||scenario.shocks.length!==ledger.positions.length)return fail("INCOMPLETE_OR_UNSUPPORTED_VALUATION");
 const shocks=new Map();
 for(const s of scenario.shocks){if(!s||!str(s.instrumentId)||s.instrumentId==="CASH:USD"||shocks.has(s.instrumentId)||!num(s.shockPct)||s.shockPct< -100)return fail("INVALID_SCENARIO");shocks.set(s.instrumentId,s.shockPct)}
 const rows=[],ids=new Set();
 for(const p of ledger.positions){
  if(!p||!str(p.id)||p.id==="CASH:USD"||ids.has(p.id)||p.markDate!==ledger.asOf||!num(p.marketValue)||p.marketValue<=0||!shocks.has(p.id))return fail("MISSING_OR_MISMATCHED_POSITION");
  ids.add(p.id);rows.push(Object.freeze({instrumentId:p.id,baseUsd:p.marketValue,proposedUsd:p.marketValue,shockPct:shocks.get(p.id)}));
 }
 if(ledger.cash>0)rows.push(Object.freeze({instrumentId:"CASH:USD",baseUsd:ledger.cash,proposedUsd:ledger.cash,shockPct:0}));
 const total=rows.reduce((s,p)=>s+p.baseUsd,0);
 if(!num(total)||Math.abs(total-ledger.netAssetValue)>0.005)return fail("NAV_MISMATCH");
 return Object.freeze({state:"WHAT_IF_INPUT",valuationDate:ledger.asOf,positions:Object.freeze(rows),assumption:"MANUAL_USD_MARKS_AND_EXPLICIT_SHOCKS_CASH_UNCHANGED",forecast:false,tradeAuthorized:false,remoteAllowed:false});
}
export {reviewCondition,mobileResearchNotice,preparePortfolioStress};
