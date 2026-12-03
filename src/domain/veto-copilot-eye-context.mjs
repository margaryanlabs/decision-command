// COP-021A: independent read-only EYE reference; never attach current information to historical candles.
export function projectEyeContext(raw,projection,now){
 const fail=reason=>Object.freeze({status:"UNAVAILABLE",reason});
 const ts=n=>Number.isSafeInteger(n)&&n>=1e12&&n<=4102444800000;
 if(projection?.status!=="READY_LOCAL"||projection.scope?.replay!==false||!ts(projection.scope.anchor_close_ms)||!ts(now)||projection.scope.anchor_close_ms>now)return fail("CONTEXT");
 if(!raw||!ts(raw.asOf)||raw.asOf>now||now-raw.asOf>120000||raw.storage!=="PROCESS_MEMORY"||raw.decision!=="WAIT"||raw.authorizesTrade!==false||raw.crossDomainJoin!==false)return fail("REPORT");
 const cutoff=raw.asOf,anchor=projection.scope.anchor_close_ms;
 function section(kind,r,timeKey,listKey,allowed,valid){
  const empty=state=>Object.freeze({kind,state,capturedAt:null,retainedCount:null,relation:"UNAVAILABLE"});
  if(!r||r.asOf!==cutoff||!allowed.includes(r.state)||!valid(r))return empty("UNAVAILABLE");
  const at=r[timeKey];
  if(at!==null&&(!ts(at)||at>cutoff))return empty("UNAVAILABLE");
  if(r.state!=="OBSERVED")return Object.freeze({kind,state:r.state,capturedAt:at,retainedCount:null,relation:at===null?"UNAVAILABLE":at>anchor?"AFTER_CHART_CUTOFF":"AT_OR_BEFORE_CHART_CUTOFF"});
  if(!ts(at)||cutoff-at>900000||!Array.isArray(r[listKey])||r[listKey].length>140)return empty("UNAVAILABLE");
  // A capture can expire while the independently cached report is still readable.
  if(now-at>900000)return Object.freeze({kind,state:"STALE",capturedAt:at,retainedCount:null,relation:at>anchor?"AFTER_CHART_CUTOFF":"AT_OR_BEFORE_CHART_CUTOFF"});
  return Object.freeze({kind,state:"OBSERVED",capturedAt:at,retainedCount:r[listKey].length,relation:at>anchor?"AFTER_CHART_CUTOFF":"AT_OR_BEFORE_CHART_CUTOFF"});
 }
 const sections=[
 section("WORLD",raw.world,"capturedAt","items",["NO_CAPTURE","STALE","NO_COMPARABLE_SOURCE","OBSERVED"],r=>r.predictiveEvidence===false&&r.marketImpactVerified===false&&Array.isArray(r.items)&&r.items.every(i=>i&&ts(i.availableAt)&&ts(i.baselineAt)&&i.baselineAt<i.availableAt&&i.availableAt===r.capturedAt)),
 section("NARRATIVE",raw.narrative,"currentAt","sources",["NO_BASELINE","STALE","NO_COMPARABLE_SOURCE","OBSERVED"],r=>r.sampling==="BOUNDED_ADAPTER_OUTPUT"&&r.statisticalSignificanceEstablished===false&&r.publicOpinionMeasured===false&&r.marketImpactVerified===false&&(r.baselineAt===null||ts(r.baselineAt)&&r.baselineAt<r.currentAt)&& (r.state!=="OBSERVED"||ts(r.baselineAt))),
 section("DIVERGENCE",raw.divergence,"snapshotAt","pairs",["NO_CAPTURE","STALE","NO_COMPARABLE_PAIR","OBSERVED"],r=>r.method==="EDITORIAL_SAMPLE_TOTAL_VARIATION"&&r.misinformationEstablished===false&&r.independenceEstablished===false&&r.publicOpinionMeasured===false)
 ];
 return Object.freeze({status:"INDEPENDENT_REFERENCE",readAt:cutoff,chartCutoff:anchor,sections:Object.freeze(sections),historicalJoin:false,causalAttribution:false,tradeAuthorized:false,decision:"WAIT"});
}
