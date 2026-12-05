// Q044B: read-only fusion, never a trade or risk-model approval.
 // The caller MUST authenticate upstream modules, archives and identity.
 // Core receipt is a structural clock check, NOT a signed attestation.
 const keys=["instrumentId","venue","marketType","quoteCurrency","contractSpecId"];
 const stamp=x=>Number.isSafeInteger(x)&&x>=1e12&&x<=4102444800000;
 const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
 const same=(a,b)=>!!a&&!!b&&keys.every(k=>typeof a[k]==="string"&&a[k].trim()&&a[k]===b[k]);
 const deny=reason=>Object.freeze({state:"WAIT",reason,reference:null,reviewRequired:true,score:null,alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false,executionPolicyUnchanged:true});
 export const UPSTREAM=Object.freeze({sentinel:"91184bf63fe7cd5630cd1e16cc79c1ed2dd3f359",core:"a640a6d10fc9099665e8e04a6d3caec1814ecbe0"});
 export function fuseReference({context,report,core,cutoff,maxAgeMs,helixRiskReference}={}){
   if(!stamp(cutoff)||!Number.isSafeInteger(maxAgeMs)||maxAgeMs<=0||maxAgeMs>3600000||typeof helixRiskReference!=="function"||!same(context,report?.scope))return deny("INVALID_INPUT");
   let ref;
   try{ref=helixRiskReference(context,report,cutoff,maxAgeMs)}catch{return deny("SENTINEL_ERROR")}
   if(ref?.state!=="WAIT"||ref.reason!=="RESEARCH_ONLY_NO_EXECUTION_ADMISSION"||ref.tradeAuthorized!==false||ref.score!==null||ref.executionAdmission!=="NOT_REQUESTED"||ref.executionPolicyUnchanged!==true||!same(ref.reference?.scope,context))return deny("SENTINEL_REFERENCE_UNAVAILABLE");
   const r=ref.reference;
   if(!core||core.schema!=="helix-core-clock-check-v1"||core.status!=="CORE_CLOCKS_CHECKED"||core.mode!=="VERIFIED_PUBLICATION_CLOCKS"||core.coreCommit!==UPSTREAM.core||core.cutoff!==cutoff||!same(core.scope,context)||core.actorKey!==context.actorKey||core.sessionEpoch!==context.sessionEpoch||core.strategyVersion!==context.strategyVersion||core.authenticated!==false||core.tradeAuthorized!==false||!Array.isArray(core.records)||!core.records.length||core.records.length>128)return deny("CORE_CLOCKS_UNAVAILABLE");
   const ids=new Set(),records=[];
   for(const x of core.records){
     if(!x||!hash(x.evidenceId)||!hash(x.contentSha256)||ids.has(x.evidenceId)||![x.observedAt,x.publishedAt,x.acquiredAt,x.admittedAt].every(stamp)||x.observedAt>x.publishedAt||x.publishedAt>x.acquiredAt||x.acquiredAt>x.admittedAt||x.admittedAt>cutoff||cutoff-x.observedAt>maxAgeMs)return deny("CORE_CLOCK_OR_ID_MISMATCH");
     ids.add(x.evidenceId);records.push(x);
   }
   if(!Array.isArray(r.evidenceIds)||r.evidenceIds.length!==ids.size||r.evidenceIds.some(x=>!ids.has(x))||Math.max(...records.map(x=>x.observedAt))!==r.observedAt||Math.max(...records.map(x=>x.admittedAt))!==r.availableAt)return deny("EVIDENCE_SET_MISMATCH");
   return Object.freeze({...deny("RESEARCH_REFERENCE_ONLY"),reference:Object.freeze({scope:Object.freeze(Object.fromEntries(keys.map(k=>[k,context[k]]))),observedAt:r.observedAt,availableAt:r.availableAt,evidenceIds:Object.freeze([...r.evidenceIds]),modelVersion:r.modelVersion,coverage:r.coverage,coreMode:core.mode,sourceAuthentication:"NOT_ATTESTED",calibratedRisk:false})});
 }
