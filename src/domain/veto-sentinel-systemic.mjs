/** Research boundary: trusted EYE/ATLAS adapter must authenticate issuers,
 * independently verify archived bytes and rights, and bind claims to receipts.
 * This module does not fetch, authenticate sources or approve a risk model. */
const categories=Object.freeze(["QUANTUM_COMPUTING","CRYPTOGRAPHIC_VULNERABILITY","AI_SECURITY","BLOCKCHAIN_PROTOCOL","EXCHANGE_SECURITY","CYBERSECURITY","INFRASTRUCTURE_OUTAGE","STABLECOIN_DEPEG","TECHNOLOGY_REGULATION"]);
const components=Object.freeze(["LCI","LPM","LCX","LVI","PDI","MCI","TSI","CSI"]);
const sriStates=Object.freeze(["NORMAL","ELEVATED","HIGH","CRITICAL","CASCADE","INSUFFICIENT_DATA"]);
const txt=x=>typeof x==="string"&&x.trim().length>0&&x.length<=256;
const stamp=x=>Number.isSafeInteger(x)&&x>0;
const num=x=>typeof x==="number"&&Number.isFinite(x);
const hash=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
function receipt(r,cutoff){
 if(!r||![r.evidenceId,r.sourceId,r.rightsReceiptId,r.revisionId].every(txt)||!hash(r.rawDataHash)||r.rights?.research!==true)return false;
 return [r.publishedAt,r.observedAt,r.availableAt].every(stamp)&&r.publishedAt<=r.observedAt&&r.observedAt<=r.availableAt&&r.availableAt<=cutoff;
}
function eventFail(reason){return {state:"INSUFFICIENT_DATA",reason,classification:null,marketReaction:null,riskSeverity:null,score:null,tradeAuthorized:false,modelVersion:"sentinel-event-research-v0.4"}}
function classifyTechnologyEvent(request,records,cutoff){
 if(!request||!txt(request.eventId)||!txt(request.claimId)||!txt(request.subjectId)||!categories.includes(request.category)||!stamp(cutoff)||!Array.isArray(records)||records.length>256)return eventFail("INVALID_REQUEST");
 const lineages=new Map(),seen=new Set();
 for(const row of records){
  if(!row||!stamp(row.receipt?.availableAt))return eventFail("INVALID_RECORD");
  if(row.receipt.availableAt>cutoff)continue; // future records cannot affect historical classification
  if(!receipt(row.receipt,cutoff)||row.eventId!==request.eventId||row.claimId!==request.claimId||row.subjectId!==request.subjectId||row.category!==request.category||
   !txt(row.issuerId)||!txt(row.lineageId)||!Number.isSafeInteger(row.revision)||row.revision<1||
   !["OFFICIAL_AUTHORITY","AFFECTED_ORGANIZATION","PROTOCOL_MAINTAINER","RESEARCH_PUBLICATION","SECONDARY_REPORT"].includes(row.issuerType)||
   !["CONFIRMATION","WARNING","CLAIM","HYPOTHESIS","DENIAL","RETRACTION"].includes(row.assertion))return eventFail("UNADMITTED_OR_MISMATCHED_EVIDENCE");
  if(row.eventAt!==null&&(!stamp(row.eventAt)||row.eventAt>row.receipt.publishedAt))return eventFail("INVALID_EVENT_CLOCK");
  if(seen.has(row.receipt.evidenceId))return eventFail("DUPLICATE_EVIDENCE");
  seen.add(row.receipt.evidenceId);
  const key=JSON.stringify([row.issuerId,row.receipt.sourceId,row.lineageId]);
  const versions=lineages.get(key)??[];
  versions.push(row);lineages.set(key,versions);
 }
 const rows=[];
 // Validate the complete admitted lineage, not just comparisons with the
 // current latest row. Input order must not conceal duplicate old revisions.
 for(const versions of lineages.values()){
  versions.sort((a,b)=>a.revision-b.revision);
  const revisionIds=new Set();
  for(let i=0;i<versions.length;i++){
   const row=versions[i],prev=versions[i-1];
   if(revisionIds.has(row.receipt.revisionId)||prev&&(prev.revision===row.revision||prev.issuerType!==row.issuerType||prev.receipt.publishedAt>row.receipt.publishedAt||prev.receipt.availableAt>row.receipt.availableAt))return eventFail("AMBIGUOUS_REVISION");
   revisionIds.add(row.receipt.revisionId);
  }
  rows.push(versions.at(-1));
 }
 if(!rows.length)return eventFail("NO_AVAILABLE_EVIDENCE");
 const primary=x=>["OFFICIAL_AUTHORITY","AFFECTED_ORGANIZATION","PROTOCOL_MAINTAINER"].includes(x.issuerType)&&x.authorityScopeConfirmed===true;
 const confirmations=rows.filter(x=>primary(x)&&x.assertion==="CONFIRMATION"&&x.eventAt!==null);
 const warnings=rows.filter(x=>(primary(x)||x.issuerType==="RESEARCH_PUBLICATION"&&x.researchReviewConfirmed===true)&&x.assertion==="WARNING");
 const contradictions=rows.filter(x=>primary(x)&&["DENIAL","RETRACTION"].includes(x.assertion));
 let classification="UNCONFIRMED_CLAIM",reason="NO_DIRECT_CONFIRMATION";
 if(contradictions.length){reason=confirmations.length?"CONFLICTING_PRIMARY_EVIDENCE":"RETRACTED_OR_DENIED"; }
 else if(confirmations.length){classification="VERIFIED_EVENT";reason="DIRECT_PRIMARY_REPORT_AS_ADMITTED";}
 else if(warnings.length){classification="CREDIBLE_WARNING";reason="ADMITTED_PRIMARY_OR_REVIEWED_WARNING";}
 else if(rows.every(x=>x.assertion==="HYPOTHESIS")){classification="RESEARCH_HYPOTHESIS";reason="HYPOTHESIS_ONLY";}
 return {state:"RESEARCH_CLASSIFICATION",modelVersion:"sentinel-event-research-v0.4",eventId:request.eventId,claimId:request.claimId,subjectId:request.subjectId,category:request.category,classification,reason,asOf:cutoff,evidenceIds:rows.map(x=>x.receipt.evidenceId).sort(),issuerCount:new Set(rows.map(x=>x.issuerId)).size,marketReaction:null,causalClaim:false,riskSeverity:null,score:null,tradeAuthorized:false};
}
// Exact descriptive input schema; no scalar LPM/TSI/CSI risk factor approved.
const inputSchemas=Object.freeze({
 LCI:{observedQuote:["QUOTE_NOTIONAL",0,Infinity],velocityQuotePerSecond:["QUOTE_PER_SECOND",0,Infinity],accelerationQuotePerSecondSquared:["QUOTE_PER_SECOND_SQUARED",-Infinity,Infinity]},
 LCX:{spreadBps:["BPS",Number.MIN_VALUE,9999.999999999998],nearTouchBidQuote:["QUOTE_NOTIONAL",0,Infinity],nearTouchAskQuote:["QUOTE_NOTIONAL",0,Infinity],depthImbalance:["RATIO",-1,1],depthBandBps:["BPS",50,50]},
 LVI:{oiToTrailingVolume:["RATIO",0,Infinity],volumeWindowMs:["MILLISECONDS",1,Infinity]},
 PDI:{aggressorImbalance:["RATIO",-1,1],windowMs:["MILLISECONDS",1,Infinity]},
 MCI:{correlation:["RATIO",-1,1],correlationChange:["RATIO",-2,2],jointDownFrequency:["RATIO",0,1]}
});
function metricSet(component,values){
 const schema=inputSchemas[component];
 if(!schema||!Array.isArray(values)||values.length!==Object.keys(schema).length)return false;
 const by=new Map();
 for(const v of values){
  if(!v||!Object.hasOwn(schema,v.name)||by.has(v.name)||!num(v.value))return false;
  const [unit,low,high]=schema[v.name];
  if(v.unit!==unit||v.value<low||v.value>high||unit==="MILLISECONDS"&&!Number.isSafeInteger(v.value))return false;
  by.set(v.name,v.value);
 }
 if(component==="LCX"){
  const b=by.get("nearTouchBidQuote"),a=by.get("nearTouchAskQuote"),total=b+a;
  if(!num(total)||total<=0||Math.abs(by.get("depthImbalance")-(b-a)/total)>1e-12)return false;
 }
 return true;
}
function systemicReadiness(policy,rows,cutoff){
 const base={state:"INSUFFICIENT_DATA",riskSeverity:null,score:null,probability:null,confidence:null,evidenceQuality:"UNVERIFIED",modelVersion:"sentinel-sri-contract-v0.5",riskModelVersion:null,coverage:null,freshness:null,tradeAuthorized:false,commercialReady:false};
 const fail=reason=>({...base,reason});
 if(!policy||!stamp(cutoff)||!txt(policy.scopeId)||!txt(policy.policyId)||!Array.isArray(policy.requiredComponents)||!policy.requiredComponents.length||policy.requiredComponents.length>components.length||!Array.isArray(rows)||rows.length>components.length)return fail("INVALID_POLICY_OR_INPUT");
 const ids=policy.requiredComponents.map(x=>x?.component);
 if(new Set(ids).size!==ids.length||ids.some(x=>!components.includes(x))||policy.requiredComponents.some(x=>!stamp(x.maxAgeMs)||!txt(x.featureVersion)))return fail("INVALID_COMPONENT_POLICY");
 const byId=new Map(),derivedEvidenceIds=new Set();
 for(const row of rows){
  if(!row||!ids.includes(row.component)||byId.has(row.component)||row.scopeId!==policy.scopeId)return fail("UNEXPECTED_OR_DUPLICATE_COMPONENT");
  if(txt(row.receipt?.evidenceId)){if(derivedEvidenceIds.has(row.receipt.evidenceId))return fail("DUPLICATE_COMPONENT_RECEIPT");derivedEvidenceIds.add(row.receipt.evidenceId)}
  byId.set(row.component,row);
 }
 const diagnostics=[];
 for(const spec of policy.requiredComponents){
  const v=byId.get(spec.component);
  let status="MISSING",ageMs=null;
  if(v){
   if(v.featureVersion!==spec.featureVersion||!stamp(v.featureAt)||!receipt(v.receipt,cutoff)||v.featureAt>v.receipt.publishedAt||!Array.isArray(v.inputEvidenceIds)||!v.inputEvidenceIds.length||v.inputEvidenceIds.length>2048||v.inputEvidenceIds.some(id=>!txt(id))||new Set(v.inputEvidenceIds).size!==v.inputEvidenceIds.length||v.inputEvidenceIds.includes(v.receipt.evidenceId))status="UNADMITTED";
   else{
    ageMs=cutoff-v.featureAt;
    if(ageMs>spec.maxAgeMs)status="STALE";
    else if(!Object.hasOwn(inputSchemas,spec.component))status="MODEL_INPUT_NOT_DEFINED";
    else if(v.status!=="OBSERVED_FEATURES"||!["PARTIAL","SOURCE_COMPLETE"].includes(v.sourceCoverage)||!metricSet(spec.component,v.values))status="UNAVAILABLE";
    else status="RECEIPT_ADMITTED";
   }
  }
  diagnostics.push({component:spec.component,status,ageMs,sourceCoverage:status==="RECEIPT_ADMITTED"?v.sourceCoverage:null,evidenceId:status==="RECEIPT_ADMITTED"?v.receipt.evidenceId:null});
 }
 const admitted=diagnostics.filter(d=>d.status==="RECEIPT_ADMITTED");
 const count=admitted.length;
 return {...base,reason:count===ids.length?"CALIBRATED_MODEL_NOT_APPROVED":"REQUIRED_EVIDENCE_UNAVAILABLE",scopeId:policy.scopeId,policyId:policy.policyId,asOf:cutoff,evidenceQuality:count===ids.length?"RECEIPTS_ADMITTED_NOT_INDEPENDENTLY_VERIFIED":count?"PARTIAL_RECEIPTS":"UNVERIFIED",coverage:{requiredComponents:ids.length,admittedComponents:count,componentFraction:count/ids.length,marketCoverage:null},freshness:{oldestAdmittedAgeMs:count?Math.max(...admitted.map(d=>d.ageMs)):null},diagnostics};
}
export {categories,components,sriStates,classifyTechnologyEvent,systemicReadiness};
