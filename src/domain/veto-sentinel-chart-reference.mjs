/** S16/S17 read-only research projection. No network, storage, trade or
 * chart mutation. Upstream must verify public provenance and server rights. */
const catalog=Object.freeze([
 ["LCI","Liquidation Cascade Intelligence","Каскад ликвидаций","PANEL"],
 ["LPM","Liquidation Pressure Map","Карта давления ликвидаций","HISTORICAL_PRICE_BINS"],
 ["LCX","Liquidity Crisis Index","Кризис ликвидности","PANEL"],
 ["LVI","Leverage Vulnerability Index","Уязвимость кредитного плеча","PANEL"],
 ["PDI","Positioning Disbalance Index","Дисбаланс позиционирования","PANEL"],
 ["MCI","Market Contagion Index","Межрыночное заражение","PANEL"],
 ["TSI","Technology Shock Intelligence","Технологические угрозы","EVENT_REFERENCE"],
 ["CSI","Capital Stress Index","Стресс капитала","PANEL"],
 ["SRI","Systemic Risk Index","Системный риск","PANEL"]
].map(([id,en,ru,surface])=>Object.freeze({id,en,ru,surface,group:"VETO Intelligence / Sentinel"})));
const stamp=x=>Number.isSafeInteger(x)&&x>=1e12&&x<=4102444800000;
const str=x=>typeof x==="string"&&x.trim().length>0&&x.length<=256;
const finite=x=>typeof x==="number"&&Number.isFinite(x);
const keys=["venue","market_type","instrument","base","quote","timeframe","anchor_close_ms","replay","intent"];
function scopeValid(s){
 return !!s&&["venue","market_type","instrument","base","quote","timeframe"].every(k=>str(s[k]))&&stamp(s.anchor_close_ms)&&typeof s.replay==="boolean"&&s.intent==="REFERENCE";
}
function same(a,b){return scopeValid(a)&&scopeValid(b)&&keys.every(k=>a[k]===b[k])}
function contextKey(p){
 if(p?.status!=="READY_LOCAL"||p.version!=="copilot-local-context-v1"||!scopeValid(p.scope)||!str(p.sliceKey)||!str(p.source))return null;
 const f=p.focus;
 if(f!==null&&(!f||!["CANDLE","OBJECT"].includes(f.kind)))return null;
 if(f?.kind==="CANDLE"&&(!stamp(f.closeTime)||f.closeTime>=p.scope.anchor_close_ms))return null;
 if(f?.kind==="OBJECT"&&(!str(f.id)||!stamp(f.confirmedAt)||f.confirmedAt>=p.scope.anchor_close_ms))return null;
 return JSON.stringify([keys.map(k=>p.scope[k]),p.sliceKey,p.source,f?.kind??null,f?.kind==="CANDLE"?f.closeTime:f?.id??null,f?.kind==="OBJECT"?f.confirmedAt:null]);
}
function unavailable(reason){return Object.freeze({state:"INSUFFICIENT_DATA",reason,score:null,probability:null,tradeAuthorized:false,remoteAllowed:false,modelVersion:"sentinel-chart-reference-v0.6",indicators:Object.freeze(catalog.map(c=>Object.freeze({id:c.id,state:"INSUFFICIENT_DATA",score:null,reason})))})}
const metrics=Object.freeze({
 LCI:Object.freeze({observedQuote:"QUOTE_NOTIONAL",velocityQuotePerSecond:"QUOTE_PER_SECOND",accelerationQuotePerSecondSquared:"QUOTE_PER_SECOND_SQUARED"}),
 LCX:Object.freeze({spreadBps:"BPS",nearTouchBidQuote:"QUOTE_NOTIONAL",nearTouchAskQuote:"QUOTE_NOTIONAL",depthImbalance:"RATIO"}),
 LVI:Object.freeze({oiToTrailingVolume:"RATIO",volumeWindowMs:"MILLISECONDS",fundingRate:"DECIMAL_RATE",fundingIntervalMs:"MILLISECONDS"}),
 PDI:Object.freeze({aggressorImbalance:"RATIO",windowMs:"MILLISECONDS"}),
 MCI:Object.freeze({correlation:"RATIO",correlationChange:"RATIO",jointDownFrequency:"RATIO"})
});
function validValue(name,v){
 if(!finite(v))return false;
 if(["depthImbalance","aggressorImbalance","correlation"].includes(name))return Math.abs(v)<=1;
 if(name==="correlationChange")return Math.abs(v)<=2;
 if(name==="jointDownFrequency")return v>=0&&v<=1;
 if(["spreadBps","fundingIntervalMs","windowMs","volumeWindowMs"].includes(name))return v>0;
 if(["observedQuote","velocityQuotePerSecond","nearTouchBidQuote","nearTouchAskQuote","oiToTrailingVolume"].includes(name))return v>=0;
 return true;
}
function projectSentinelChart(projection,report,policy,now){
 const key=contextKey(projection);
 if(!key||!stamp(now)||!policy||!Number.isSafeInteger(policy.maxAgeMs)||policy.maxAgeMs<=0)return unavailable("INVALID_CONTEXT");
 const scope=projection.scope,anchor=scope.anchor_close_ms;
 if(anchor>now)return unavailable("FUTURE_CHART");
 if(scope.replay||projection.remote!=="REFERENCE_ONLY")return unavailable("REPLAY_NOT_ADMITTED");
 if(projection.focus!==null)return unavailable("FOCUSED_REFERENCE_NOT_ADMITTED");
 if(!report||report.version!=="sentinel-public-reference-v1"||report.publicOnly!==true||report.tradeAuthorized!==false||report.score!==null||report.probability!==null||report.contextKey!==key||!same(report.scope,scope)||report.chartSource!==projection.source||!stamp(report.asOf)||report.asOf>anchor||!stamp(report.availableAt)||report.availableAt<report.asOf||report.availableAt>anchor||now-report.asOf>policy.maxAgeMs||!Array.isArray(report.indicators)||report.indicators.length>9)return unavailable("UNADMITTED_OR_STALE_REPORT");
 if(report.periodEnd!==undefined&&(!stamp(report.periodEnd)||report.periodEnd>report.asOf||report.periodEnd>anchor||now-report.periodEnd>policy.maxAgeMs))return unavailable("INVALID_SOURCE_PERIOD");
 const seen=new Set(),admitted=new Map();
 for(const row of report.indicators){
  if(!row||!catalog.some(x=>x.id===row.id)||seen.has(row.id))return unavailable("INVALID_INDICATOR_SET");
  seen.add(row.id);
  // Uncalibrated SRI/CSI, event claims and LPM maps are not display-ready.
  if(!Object.hasOwn(metrics,row.id))continue;
  if(row.state!=="OBSERVED_FEATURES"||row.score!==null||row.tradeAuthorized!==false||!str(row.modelVersion)||!stamp(row.observedAt)||!stamp(row.availableAt)||row.observedAt>row.availableAt||row.availableAt>report.availableAt||row.observedAt>report.asOf||now-row.observedAt>policy.maxAgeMs||!["PARTIAL","SOURCE_COMPLETE"].includes(row.coverage)||!Array.isArray(row.evidenceIds)||!row.evidenceIds.length||row.evidenceIds.length>128||row.evidenceIds.some(id=>!str(id))||new Set(row.evidenceIds).size!==row.evidenceIds.length||!Array.isArray(row.values)||!row.values.length||row.values.length>16)return unavailable("INVALID_FEATURE_RECEIPT");
  const allowed=metrics[row.id],names=new Set(),values=[];
  for(const v of row.values){
   if(!v||!Object.hasOwn(allowed,v.name)||names.has(v.name)||v.unit!==allowed[v.name]||!validValue(v.name,v.value))return unavailable("INVALID_FEATURE_VALUE");
   names.add(v.name);values.push(Object.freeze({name:v.name,unit:v.unit,value:v.value}));
  }
  admitted.set(row.id,Object.freeze({id:row.id,state:"OBSERVED_FEATURES",modelVersion:row.modelVersion,observedAt:row.observedAt,availableAt:row.availableAt,coverage:row.coverage,evidenceIds:Object.freeze([...row.evidenceIds]),values:Object.freeze(values),score:null}));
 }
 const rows=catalog.map(c=>admitted.get(c.id)||Object.freeze({id:c.id,state:"INSUFFICIENT_DATA",score:null,reason:"NO_ADMITTED_FEATURE"}));
 return Object.freeze({state:admitted.size?"RESEARCH_REFERENCE":"INSUFFICIENT_DATA",reason:admitted.size?"DESCRIPTIVE_ONLY":"NO_ADMITTED_FEATURES",modelVersion:"sentinel-chart-reference-v0.6",contextKey:key,chartCutoff:anchor,...(report.periodEnd===undefined?{}:{periodEnd:report.periodEnd}),asOf:report.asOf,availableAt:report.availableAt,scope:Object.freeze(Object.fromEntries(keys.map(k=>[k,scope[k]]))),indicators:Object.freeze(rows),score:null,probability:null,tradeAuthorized:false,remoteAllowed:false});
}
function selectSentinelPanels(view,requested,mode){
 if(!view||!Array.isArray(view.indicators)||!Array.isArray(requested)||requested.length>9||new Set(requested).size!==requested.length||requested.some(id=>!catalog.some(c=>c.id===id)))return [];
 const max={Clean:0,Smart:2,Pro:4}[mode];
 if(!Number.isInteger(max))return [];
 return requested.filter(id=>view.indicators.some(row=>row.id===id)).slice(0,max).map(id=>view.indicators.find(row=>row.id===id));
}
function sentinelAskReference(view,projection,indicatorId){
 if(view?.state!=="RESEARCH_REFERENCE"||view.contextKey!==contextKey(projection)||projection.scope.replay||view.remoteAllowed!==false)return null;
 const row=view.indicators.find(x=>x.id===indicatorId&&x.state==="OBSERVED_FEATURES");
 if(!row)return null;
 return Object.freeze({kind:"SENTINEL_LOCAL_EVIDENCE",contextKey:view.contextKey,indicatorId,scope:view.scope,chartCutoff:view.chartCutoff,...(view.periodEnd===undefined?{}:{periodEnd:view.periodEnd}),asOf:view.asOf,modelVersion:row.modelVersion,coverage:row.coverage,evidenceIds:row.evidenceIds,values:row.values,questions:Object.freeze(["EXPLAIN_OBSERVED_FACTORS","CHECK_EVIDENCE_LIMITS","CONSIDER_ALTERNATIVE_HYPOTHESES"]),riskScore:null,marketPrediction:false,tradeAuthorized:false,remoteAllowed:false});
}
export {catalog,contextKey,projectSentinelChart,selectSentinelPanels,sentinelAskReference};
