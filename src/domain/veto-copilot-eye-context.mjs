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


// QRE: read-only co-location of AC, AA and MA. Shared candles are one source,
// not independent confirmations. MA remains a separate current reference.
export function projectIntelligenceFusion(context,projection,eye,now){
 const unavailable=reason=>Object.freeze({status:"UNAVAILABLE",reason});
 if(projection?.status!=="READY_LOCAL"||!context||!Number.isSafeInteger(now))return unavailable("CONTEXT");
 const scope=projection.scope,cutoff=scope.anchor_close_ms;
 const symbol=scope.venue==="hyperliquid"?scope.instrument:
   scope.venue==="binance"?"BINANCE:"+(scope.market_type==="spot"?"SPOT":"USDM")+":"+scope.instrument:null;
 if(!symbol||context.symbol!==symbol||context.interval!==scope.timeframe||context.replaying!==scope.replay||
   context.asOf!==cutoff||cutoff>now||context.result?.status!=="READY"||
   context.result.lastCloseTime!==cutoff-1||context.result.rows?.at(-1)?.closeTime!==cutoff-1||
   !Array.isArray(context.objects)||!Array.isArray(context.result.rows))return unavailable("SLICE");
 const times=new Set(context.result.rows.map(row=>row.closeTime));
 const ids=new Map();
 for(const o of context.objects){if(o&&typeof o.id==="string")ids.set(o.id,(ids.get(o.id)??0)+1);}
 const kinds=["support_zone","resistance_zone","trendline","swing","structure_event","fibonacci"];
 const objects=context.objects.filter(o=>o&&ids.get(o.id)===1&&kinds.includes(o.kind)&&
   o.symbol===symbol&&o.interval===scope.timeframe&&o.source===projection.source&&o.asOf===cutoff&&
   ["ACTIVE","CONFIRMED","BROKEN","CANDIDATE"].includes(o.state)&&
   Number.isFinite(o.price)&&o.price>0&&times.has(o.confirmedAt)&&o.confirmedAt<cutoff&&
   Array.isArray(o.candleRefs)&&o.candleRefs.length>0&&o.candleRefs.every(t=>times.has(t)&&t<cutoff)&&
   Array.isArray(o.anchors)&&o.anchors.length>0&&o.anchors.every(a=>a&&times.has(a.time)&&times.has(a.confirmedAt)&&a.time<=a.confirmedAt&&a.confirmedAt<cutoff&&Number.isFinite(a.price)&&a.price>0));
 const direction=["UP","DOWN","RANGE"].includes(context.result.direction)?context.result.direction:null;
 const structure=context.structure?.status==="READY"?context.structure:null;
 const ma=scope.replay?null:projectEyeContext(eye,projection,now);
 return Object.freeze({status:"LOCAL_REFERENCE",cutoff,
   ac:Object.freeze({objectCount:objects.length,rejectedCount:context.objects.length-objects.length,
     objectKinds:Object.freeze(kinds.map(kind=>Object.freeze({kind,count:objects.filter(o=>o.kind===kind).length})))}),
   aa:Object.freeze({direction,swingState:structure&&typeof structure.latestSwingState==="string"&&structure.latestSwingState!=="UNAVAILABLE"?structure.latestSwingState:null}),
   ma:ma?.status==="INDEPENDENT_REFERENCE"?ma:null,
   sharedCandleSource:true,independentConfirmation:false,historicalJoin:false,causalAttribution:false,tradeAuthorized:false,decision:"WAIT"});
}
