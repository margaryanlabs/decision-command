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
// Prepare the closed-candle evidence once for a mounted view. The returned
// projection rechecks clock/expiry on every read; Ask still rebuilds from source.
// Local measured activity is not an independent MA/EYE observation.
function projectLocalMarketActivity(result,scope,cutoff){
 const spans={"1m":60000,"3m":180000,"5m":300000,"15m":900000,"30m":1800000,"1h":3600000,"2h":7200000,"4h":14400000,"8h":28800000,"12h":43200000,"1d":86400000};
 const span=spans[scope.timeframe],rows=result.rows;
 if(!span)return null;
 const finite=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0;
 const near=(a,b)=>finite(a)&&finite(b)&&Math.abs(a-b)<=1e-10*Math.max(Math.abs(a),Math.abs(b),Number.MIN_VALUE);
 const contiguous=n=>rows.length>=n&&rows.slice(-n).every((r,i,tail)=>r&&Number.isSafeInteger(r.openTime)&&r.openTime>=0&&
   r.closeTime===r.openTime+span-1&&r.closeTime===cutoff-1-(n-1-i)*span&&
   (i===0||r.openTime-tail[i-1].openTime===span));
 // Recompute Wilder ATR over the full admitted prefix, not just the RV
 // suffix. The first candle and each gap reset the true-range warm-up.
 // Malformed OHLC evidence is withheld rather than bridged.
 let atr=null,seed=0,count=0,previous=null,validAtr=true;
 for(const row of result.volatility&&contiguous(41)?rows:[]){
  if(!row||!Number.isSafeInteger(row.openTime)||row.openTime<0||
     !Number.isSafeInteger(row.closeTime)||row.closeTime>=cutoff||
     (row.closeTime!==row.openTime+span-1&&row.closeTime!==row.openTime+span)||
     ![row.open,row.high,row.low,row.close].every(x=>finite(x)&&x>0)||
     row.high<Math.max(row.open,row.close,row.low)||row.low>Math.min(row.open,row.close)){
   validAtr=false;break;
  }
  if(previous&&row.openTime<=previous.openTime){validAtr=false;break;}
  if(!previous||row.openTime-previous.openTime!==span){atr=null;seed=0;count=0;}
  else{
   const range=Math.max(row.high-row.low,Math.abs(row.high-previous.close),Math.abs(row.low-previous.close));
   if(!finite(range)){validAtr=false;break;}
   if(atr!==null)atr+=(range-atr)/14;
   else{count++;seed+=(range-seed)/count;if(count===14)atr=seed;}
  }
  previous=row;
 }
 // Recompute RV and the volume baseline independently of the supplied
 // metric receipt, using the same admitted closed candles and conventions.
 const prices=contiguous(41)?rows.slice(-41).map(r=>r.close):[];
 const returns=[];
 if(prices.length===41&&prices.every(x=>finite(x)&&x>0)){
  for(let i=1;i<prices.length;i++){
   const previous=prices[i-1],current=prices[i],difference=current-previous;
   returns.push(Math.abs(difference)<=previous*0.5?Math.log1p(difference/previous):Math.log(current)-Math.log(previous));
  }
 }
 const rv=returns.length===40&&returns.every(Number.isFinite)
  ?[Math.hypot(...returns.slice(0,20))*100,Math.hypot(...returns.slice(20))*100]:null;
 const volumes=contiguous(21)?rows.slice(-21).map(r=>r.volume):[];
 let baseline=null;
 if(volumes.length===21&&volumes.every(finite)){
  baseline=0;
  for(let i=0;i<20;i++)baseline+=(volumes[i]-baseline)/(i+1);
 }
 const v=result.volatility,a=result.volumeActivity,last=rows.at(-1);
 const matches=x=>x&&x.intervalMs===span&&x.lastCloseTime===cutoff-1;
 const vr=v?.previousRealized20Pct>0?v.realized20Pct/v.previousRealized20Pct:null;
 const vv=vr!==null&&Number.isFinite(vr)?vr:null;
 const regime=v?.previousRealized20Pct===0?(v.realized20Pct===0?"FLAT":"FROM_FLAT"):vr>=1.5?"EXPANDING":vr<=2/3?"COMPRESSING":"STABLE";
 const vol=matches(v)&&v.windowBars===20&&rv!==null&&near(v.previousRealized20Pct,rv[0])&&near(v.realized20Pct,rv[1])&&
  [v.normalizedAtr14Pct,v.realized20Pct,v.previousRealized20Pct].every(finite)&&
  validAtr&&atr!==null&&near(result.atr14,atr)&&finite(last.close)&&last.close>0&&near(v.normalizedAtr14Pct,atr/last.close*100)&&
  (vv===null?v.ratio===null:near(v.ratio,vv))&&v.regime===regime
  ?Object.freeze({normalizedAtr14Pct:v.normalizedAtr14Pct,realized20Pct:v.realized20Pct,previousRealized20Pct:v.previousRealized20Pct,regime:v.regime}):null;
 const ar=a?.priorMeanBaseVolume>0?a.lastBaseVolume/a.priorMeanBaseVolume:null;
 const av=ar!==null&&Number.isFinite(ar)?ar:null;
 const activity=a?.lastBaseVolume===0?"NO_ACTIVITY":a?.priorMeanBaseVolume===0?"FROM_ZERO":ar>=2?"ELEVATED":ar<=0.5?"LOW":"TYPICAL";
 const volume=matches(a)&&a.baselineBars===20&&baseline!==null&&near(a.priorMeanBaseVolume,baseline)&&
  [a.lastBaseVolume,a.priorMeanBaseVolume].every(finite)&&a.lastBaseVolume===last.volume&&
  (av===null?a.relativeVolume===null:near(a.relativeVolume,av))&&a.activity===activity
  ?Object.freeze({relativeVolume:a.relativeVolume,activity:a.activity}):null;
 return vol||volume?Object.freeze({intervalMs:span,cutoff,volatility:vol,volume,source:"SHARED_CLOSED_CANDLES",independentConfirmation:false,tradeAuthorized:false}):null;
}

// Recompute the price-volume proxy from the admitted suffix, not a supplied label.
function projectPriceVolume(result,scope,cutoff){
 const spans={"1m":60000,"3m":180000,"5m":300000,"15m":900000,"30m":1800000,"1h":3600000,"2h":7200000,"4h":14400000,"8h":28800000,"12h":43200000,"1d":86400000};
 const span=spans[scope.timeframe],v=result.priceVolume,tail=result.rows.slice(-21);
 if(!span||!v||v.windowBars!==20||v.intervalMs!==span||v.lastCloseTime!==cutoff-1||tail.length!==21)return null;
 if(!tail.every((r,i)=>r&&Number.isSafeInteger(r.openTime)&&r.openTime>=0&&
   r.closeTime===r.openTime+span-1&&r.closeTime===cutoff-1-(20-i)*span&&
   Number.isFinite(r.close)&&r.close>0&&Number.isFinite(r.volume)&&r.volume>=0))return null;
 const first=tail[0].close,last=tail[20].close,change=(last-first)/first*100;
 if(!Number.isFinite(change))return null;
 const max=Math.max(...tail.slice(1).map(r=>r.volume));
 let signed=0,total=0;
 if(max>0)for(let i=1;i<=20;i++){const w=tail[i].volume/max;total+=w;signed+=Math.sign(tail[i].close-tail[i-1].close)*w;}
 const share=total>0?Math.max(-1,Math.min(1,signed/total)):null;
 const state=share===null?"NO_VOLUME":Math.abs(change)<0.2||Math.abs(share)<0.1?"NEUTRAL":Math.sign(change)===Math.sign(share)?"ALIGNED":"OPPOSED";
 if(v.priceChangePct!==change||v.signedVolumeShare!==share||v.state!==state)return null;
 return Object.freeze({state,priceChangePct:change,signedVolumeShare:share});
}
function buildBlindSpots(ac,aa,activity,priceVolume){
 const issues=[];
 if(ac.objectCount===0)issues.push("NO_CHART_OBJECTS");
 if(ac.rejectedCount>0)issues.push("REJECTED_OBJECTS");
 if(ac.duplicateCount>0)issues.push("DUPLICATE_OBJECT_EVIDENCE");
 if(ac.coverage==="INCOMPLETE")issues.push("MISSING_CHART_EVIDENCE");
 if(ac.coverage==="UNAVAILABLE")issues.push("CHART_COVERAGE_UNAVAILABLE");
 if(aa.direction===null)issues.push("DIRECTION_UNAVAILABLE");
 if(aa.swingState===null)issues.push("STRUCTURE_UNAVAILABLE");
 if(!activity?.volatility)issues.push("VOLATILITY_UNAVAILABLE");
 if(!activity?.volume)issues.push("VOLUME_UNAVAILABLE");
 if(!priceVolume)issues.push("PRICE_VOLUME_UNAVAILABLE");
 else if(priceVolume.state==="OPPOSED")issues.push("PRICE_VOLUME_OPPOSITION");
 else if(priceVolume.state==="NO_VOLUME")issues.push("NO_TRADED_VOLUME");
 // Only explicit opposing HH/HL and LH/LL pairs, not range or mixed swings.
 if((aa.direction==="UP"&&aa.swingState==="LH / LL")||(aa.direction==="DOWN"&&aa.swingState==="HH / HL"))issues.push("DIRECTION_STRUCTURE_CONFLICT");
 return Object.freeze(issues);
}
const blindSpotLabels={
 NO_CHART_OBJECTS:["No admitted chart objects","Нет допущенных объектов графика"],
 REJECTED_OBJECTS:["Some chart objects were rejected","Часть объектов графика отклонена"],
 DUPLICATE_OBJECT_EVIDENCE:["Duplicate chart evidence rejected","Дубли доказательств графика отклонены"],
 MISSING_CHART_EVIDENCE:["Expected chart evidence missing","Отсутствуют ожидаемые доказательства графика"],
 CHART_COVERAGE_UNAVAILABLE:["Chart evidence coverage unavailable","Полнота доказательств графика недоступна"],
 DIRECTION_UNAVAILABLE:["Direction unavailable","Направление недоступно"],
 STRUCTURE_UNAVAILABLE:["Structure unavailable","Структура недоступна"],
 VOLATILITY_UNAVAILABLE:["Volatility unavailable","Волатильность недоступна"],
 VOLUME_UNAVAILABLE:["Volume activity unavailable","Активность объёма недоступна"],
 PRICE_VOLUME_UNAVAILABLE:["Price-volume comparison unavailable","Сравнение цены и объёма недоступно"],
 PRICE_VOLUME_OPPOSITION:["Price and signed volume oppose","Цена и знаковый объём расходятся"],
 NO_TRADED_VOLUME:["No measured volume in the window","В окне нет измеренного объёма"],
 DIRECTION_STRUCTURE_CONFLICT:["Direction and swing structure oppose","Направление и структура свингов расходятся"],
};
export function blindSpotLabel(code,ru){return blindSpotLabels[code]?.[ru?1:0]??code;}

// Verify the observed geometry, not just the object's own provenance labels.
// Geometry is checked against the reconstructed canonical object selection.
// Rebuild the structural producer's pivot chronology and prefix-local
// thresholds once per closed snapshot. These are simple true-range means,
// deliberately distinct from the displayed Wilder ATR14.
function reconstructStructureEvidence(rows,span){
 const positive=x=>Number.isFinite(x)&&x>0;
 if(!span||!rows.length||!rows.every((r,i)=>r&&Number.isSafeInteger(r.openTime)&&r.openTime>=0&&
  r.closeTime===r.openTime+span-1&&(!i||r.openTime-rows[i-1].openTime===span)&&
  [r.open,r.high,r.low,r.close].every(positive)&&r.low<=Math.min(r.open,r.close)&&r.high>=Math.max(r.open,r.close)))return null;
 const atrAt=i=>{
  if(i<14)return rows[i].close*.003;
  let sum=0;
  for(let j=i-13;j<=i;j++){const r=rows[j],p=rows[j-1];sum+=Math.max(r.high-r.low,Math.abs(r.high-p.close),Math.abs(r.low-p.close));}
  return Math.max(sum/14,rows[i].close*.00005);
 };
 const highs=[],lows=[];
 for(let i=3;i<rows.length-3;i++){
  const r=rows[i],window=rows.slice(i-3,i+4).filter((_,j)=>j!==3);
  if(window.every(x=>x.high<r.high))highs.push({index:i,price:r.high});
  if(window.every(x=>x.low>r.low))lows.push({index:i,price:r.low});
 }
 const events=[],broken=new Set();
 let highCursor=0,lowCursor=0,high=null,low=null,lastDirection=null;
 for(let i=7;i<rows.length;i++){
  while(highCursor<highs.length&&highs[highCursor].index+3<i)high=highs[highCursor++];
  while(lowCursor<lows.length&&lows[lowCursor].index+3<i)low=lows[lowCursor++];
  const tolerance=Math.max(atrAt(i)*.12,rows[i].close*.00005);
  if(!Number.isFinite(tolerance))continue;
  for(const [direction,p] of [["UP",high],["DOWN",low]]){
   if(!p)continue;
   const key=direction+":"+p.index;
   if(broken.has(key))continue;
   const up=direction==="UP",boundary=p.price+(up?tolerance:-tolerance);
   if(!(up?rows[i-1].close<=boundary&&rows[i].close>boundary:rows[i-1].close>=boundary&&rows[i].close<boundary))continue;
   broken.add(key);
   const shift=lastDirection!==null&&lastDirection!==direction;
   events.push({index:i,pivot:p.index,direction,shift,tolerance});
   lastDirection=direction;
  }
 }
 const lines=new Map();
 for(const [side,points] of [["support",lows],["resistance",highs]]){
  if(points.length<2)continue;
  const [a,b]=points.slice(-2),separation=b.index-a.index,atr=atrAt(b.index+3);
  const slope=(b.price-a.price)/separation;
  if(separation<5||!positive(atr)||!Number.isFinite(slope)||Math.abs(slope)>atr*.7)continue;
  let end=rows.length-1,state="ACTIVE",consecutive=0;
  for(let i=b.index+4;i<rows.length;i++){
   const value=a.price+slope*(i-a.index),breached=side==="support"?rows[i].close<value-atr*.12:rows[i].close>value+atr*.12;
   consecutive=breached?consecutive+1:0;
   if(consecutive>=2){end=i;state="BROKEN";break;}
  }
  const price=a.price+slope*(end-a.index);
  if(positive(price))lines.set(side,{first:a.index,second:b.index,end,state,atr,tolerance:atr*.12,slope,price});
 }
 const swingLabels=new Map(),latest=[];
 for(const [side,points] of [["high",highs],["low",lows]]){
  let prior=null,label=null;
  for(const p of points){
   const tolerance=Math.max(atrAt(p.index+3)*.12,rows[p.index+3].close*.00005);
   if(!Number.isFinite(tolerance))return null;
   label=prior===null||Math.abs(p.price-prior)<=tolerance?(side==="high"?"EH":"EL"):
    side==="high"?(p.price>prior?"HH":"LH"):(p.price>prior?"HL":"LL");
   swingLabels.set(side+":"+p.index,label);prior=p.price;
  }
  if(label)latest.push(label);
 }
 // AutoAnalysis direction uses Wilder ATR and EMA20/50, not the
 // prefix-local simple TR thresholds used by structure events.
 let atr=null,seed=0;
 for(let i=1;i<rows.length;i++){
  const r=rows[i],p=rows[i-1],tr=Math.max(r.high-r.low,Math.abs(r.high-p.close),Math.abs(r.low-p.close));
  if(atr!==null)atr+=(tr-atr)/14;
  else{seed+=(tr-seed)/i;if(i===14)atr=seed;}
 }
 const ema=period=>{
  if(rows.length<period)return null;
  let value=0;
  for(let i=0;i<period;i++)value+=(rows[i].close-value)*(1/(i+1));
  for(let i=period;i<rows.length;i++)value+=(rows[i].close-value)*(2/(period+1));
  return positive(value)?value:null;
 };
 const fast=ema(20),slow=ema(50),last=rows.at(-1).close;
 const delta=rows.length>=21?(last-rows.at(-21).close)/rows.at(-21).close*100:null;
 const floor=atr===null?null:Math.max(.2,atr/last*100*.4);
 const direction=rows.length>=60&&fast!==null&&slow!==null&&Number.isFinite(delta)&&Number.isFinite(floor)?
  fast>slow&&delta>floor?"UP":fast<slow&&delta< -floor?"DOWN":"RANGE":null;
 // Reproduce the canonical first-matching chronological cluster policy
 // and its four-nearest-per-side cap. Do not accept arbitrary subsets.
 const clusters=new Map(),tolerance=Math.max(last*.003,(atr??0)*.6);
 if(rows.length>=60&&atr!==null&&Number.isFinite(tolerance)){
  for(const [side,points] of [["support",lows],["resistance",highs]]){
   const groups=[];
   for(const p of points){
    if(side==="support"?p.price>=last:p.price<=last)continue;
    const group=groups.find(g=>Math.abs(g.mean-p.price)<=tolerance);
    if(group){group.mean+=(p.price-group.mean)/(group.indexes.length+1);group.indexes.push(p.index);}
    else groups.push({mean:p.price,indexes:[p.index]});
   }
   clusters.set(side,groups.sort((a,b)=>Math.abs(a.mean-last)-Math.abs(b.mean-last)||b.indexes.length-a.indexes.length).slice(0,4));
  }
 }
 // Latest confirmed opposite-side swing within the producer's 90-bar window.
 // A simultaneous high/low sorts high first; start must be strictly earlier.
 const recent=[...highs.map(p=>({...p,side:"high"})),...lows.map(p=>({...p,side:"low"}))]
  .filter(p=>p.index>=rows.length-90).sort((a,b)=>a.index-b.index||a.side.localeCompare(b.side));
 const end=recent.at(-1),start=end?recent.findLast(p=>p.index<end.index&&p.side!==end.side):null;
 const fibonacci=rows.length>=60&&start&&end&&start.price!==end.price?{first:start.index,second:end.index}:null;
 const expected=rows.length>=60&&direction!==null&&clusters.size===2?new Map():null;
 if(expected){
  const key=(kind,side,points)=>expected.set(evidenceKey(kind,side,points),kind);
  for(const [side,groups] of clusters){
   const points=side==="support"?lows:highs;
   for(const group of groups)key(side+"_zone",side,group.indexes.map(i=>points.find(p=>p.index===i)));
  }
  if(fibonacci)key("fibonacci","neutral",[start,end]);
  if(rows.length>=65){
   const swings=[...highs.map(p=>({...p,side:"resistance"})),...lows.map(p=>({...p,side:"support"}))]
    .sort((a,b)=>a.index-b.index||(a.side==="resistance"?-1:1)).slice(-28);
   for(const p of swings)key("swing",p.side,[p]);
   for(const [side,line] of lines){
    const points=side==="support"?lows:highs;
    key("trendline",side,[points.find(p=>p.index===line.first),points.find(p=>p.index===line.second)]);
   }
   for(const event of events.slice(-12)){
    const up=event.direction==="UP",points=up?highs:lows;
    key("structure_event",up?"support":"resistance",[points.find(p=>p.index===event.pivot),{index:event.index,price:rows[event.index].close}]);
   }
  }
 }
 return {events:events.slice(-12),lines,swingLabels,latestSwingState:rows.length>=65?latest.join(" / ")||null:null,direction,clusters,fibonacci,expected};
}

// Semantic identity ignores the supplied ID; price disambiguates simultaneous high/low pivots.
function evidenceKey(kind,side,anchors){return JSON.stringify([kind,side,anchors.map(a=>[a.index,a.price])]);}
function verifyObjectGeometry(o,rows,indexByTime,span,structure){
 const positive=x=>Number.isFinite(x)&&x>0;
 const near=(a,b)=>positive(a)&&positive(b)&&Math.abs(a-b)<=1e-10*Math.max(a,b);
 if(!span||!Array.isArray(o.anchors)||!Array.isArray(o.candleRefs))return false;
 const refs=new Set(o.candleRefs);
 const barAt=i=>{
  const r=rows[i];
  return r&&Number.isSafeInteger(r.openTime)&&r.openTime>=0&&r.closeTime===r.openTime+span-1&&
   [r.open,r.high,r.low,r.close].every(positive)&&r.low<=Math.min(r.open,r.close)&&r.high>=Math.max(r.open,r.close)?r:null;
 };
 const pivot=(a,side)=>{
  const i=indexByTime.get(a.time);
  if(i===undefined||a.index!==i||i<3||i+3>=rows.length)return false;
  const row=barAt(i),confirmed=barAt(i+3);
  if(!row||!confirmed||a.confirmedAt!==confirmed.closeTime)return false;
  const field=side==="support"?"low":"high";
  if(a.price!==row[field])return false;
  for(let j=i-3;j<=i+3;j++){
   const r=barAt(j);
   if(!r||r.openTime!==row.openTime+(j-i)*span||!refs.has(r.closeTime))return false;
   if(j!==i&&(side==="support"?r.low<=a.price:r.high>=a.price))return false;
  }
  return true;
 };
 const anchors=o.anchors;
 if(!anchors.length||anchors.some((a,i)=>i>0&&a.time<=anchors[i-1].time)||
    o.confirmedAt!==Math.max(...anchors.map(a=>a.confirmedAt))||
    !positive(o.endPrice)||!indexByTime.has(o.endTime)||o.endTime<o.confirmedAt)return false;
 if(o.kind==="support_zone"||o.kind==="resistance_zone"){
  const side=o.kind==="support_zone"?"support":"resistance";
  if(o.side!==side||o.state!=="ACTIVE"||!anchors.every(a=>pivot(a,side)))return false;
  let mean=0;
  for(let i=0;i<anchors.length;i++)mean+=(anchors[i].price-mean)/(i+1);
  const last=barAt(rows.length-1);
  const group=structure?.clusters.get(side)?.find(g=>g.indexes.length===anchors.length&&g.indexes.every((index,i)=>index===anchors[i].index));
  return !!last&&!!group&&near(o.price,group.mean)&&o.endTime===last.closeTime&&anchors.every(a=>side==="support"?a.price<last.close:a.price>last.close)&&
   near(o.price,mean)&&near(o.endPrice,mean)&&Array.isArray(o.band)&&o.band.length===2&&
   o.band[0]===Math.min(...anchors.map(a=>a.price))&&o.band[1]===Math.max(...anchors.map(a=>a.price));
 }
 if(o.kind==="swing")return anchors.length===1&&["support","resistance"].includes(o.side)&&
  o.state==="CONFIRMED"&&pivot(anchors[0],o.side)&&o.price===anchors[0].price&&o.endPrice===o.price&&
  (rows.length<65||structure?.swingLabels.get((o.side==="support"?"low":"high")+":"+anchors[0].index)===o.label);
 if(o.kind==="fibonacci"){
  if(anchors.length!==2||o.state!=="ACTIVE"||o.side!=="neutral")return false;
  const [a,b]=anchors;
  return structure?.fibonacci?.first===a.index&&structure.fibonacci.second===b.index&&o.endTime===rows.at(-1).closeTime&&
   ((pivot(a,"support")&&pivot(b,"resistance"))||(pivot(a,"resistance")&&pivot(b,"support")))&&
   a.price!==b.price&&o.price===b.price&&o.endPrice===b.price;
 }
 if(o.kind==="trendline"){
  if(anchors.length!==2||!["support","resistance"].includes(o.side)||!["ACTIVE","BROKEN"].includes(o.state)||!anchors.every(a=>pivot(a,o.side)))return false;
  const [a,b]=anchors,separation=b.index-a.index;
  if(separation<5)return false;
  const slope=(b.price-a.price)/separation,projected=a.price+slope*(indexByTime.get(o.endTime)-a.index);
  const expected=structure?.lines.get(o.side);
  return !!expected&&expected.first===a.index&&expected.second===b.index&&expected.end===indexByTime.get(o.endTime)&&
   expected.state===o.state&&near(o.parameters?.anchorAtr,expected.atr)&&near(o.parameters?.breachTolerance,expected.tolerance)&&
   Number.isFinite(slope)&&o.parameters?.slopePerBar===slope&&near(o.price,projected)&&near(o.endPrice,projected);
 }
 if(o.kind==="structure_event"){
  if(anchors.length!==2||!["support","resistance"].includes(o.side))return false;
  const [a,b]=anchors,up=o.side==="support",i=indexByTime.get(b.time),row=barAt(i),previous=barAt(i-1);
  const tolerance=o.parameters?.breakTolerance;
  if(!pivot(a,up?"resistance":"support")||!row||!previous||row.openTime-previous.openTime!==span||
     a.confirmedAt>=b.time||b.index!==i||b.confirmedAt!==b.time||b.price!==row.close||
     !refs.has(b.time)||!refs.has(previous.closeTime)||o.endTime!==b.time||o.price!==b.price||o.endPrice!==b.price||
     !Number.isFinite(tolerance)||tolerance<row.close*.00005)return false;
  const boundary=up?a.price+tolerance:a.price-tolerance;
  const label=o.state==="CANDIDATE"?"SHIFT? ":o.state==="CONFIRMED"?"BOS_":null;
  const expected=structure?.events.find(e=>e.index===i&&e.pivot===a.index&&e.direction===(up?"UP":"DOWN"));
  return !!expected&&expected.shift===(o.state==="CANDIDATE")&&near(tolerance,expected.tolerance)&&
    label!==null&&o.label===label+(up?"UP":"DOWN")&&Number.isFinite(boundary)&&
    (up?previous.close<=boundary&&row.close>boundary:previous.close>=boundary&&row.close<boundary);
 }
 return false;
}

// A quality gate describes the evidence, not a probability or execution decision.
// Freshness is recalculated on every projection, without rescanning candles.
function assessFusionQuality(ac,aa,activity,priceVolume,blindSpots,ma,scope,span,cutoff,now){
 const chartFreshness=scope.replay?"HISTORICAL":!span?"UNAVAILABLE":now-(cutoff-1)>span*2+90000?"STALE":"CURRENT";
 const observed=ma?.sections.filter(s=>s.state==="OBSERVED")??[];
 const conflicts=Object.freeze(blindSpots.filter(x=>x==="PRICE_VOLUME_OPPOSITION"||x==="DIRECTION_STRUCTURE_CONFLICT"));
 const localComplete=ac.objectCount>0&&ac.coverage==="COMPLETE"&&ac.rejectedCount===0&&aa.direction!==null&&aa.swingState!==null&&
   !!activity?.volatility&&!!activity?.volume&&!!priceVolume&&priceVolume.state!=="NO_VOLUME"&&activity.volume.activity!=="NO_ACTIVITY";
 const referenceComplete=observed.length===3;
 const state=chartFreshness==="STALE"?"STALE":scope.replay?"HISTORICAL":conflicts.length?"CONFLICT":
  chartFreshness==="CURRENT"&&localComplete&&referenceComplete?"REFERENCE_READY":"PARTIAL";
 return Object.freeze({state,chartFreshness,localComplete,referenceComplete,observedReferenceCount:observed.length,
  referencesAfterCutoff:observed.filter(s=>s.relation==="AFTER_CHART_CUTOFF").length,conflicts,
  independentDirectionalConfirmation:false,tradeAuthorized:false});
}
const qualityLabels={
 STALE:["Chart evidence is stale; refresh the closed snapshot.","Доказательства графика устарели; обновите закрытый срез."],
 HISTORICAL:["Historical evidence only; current EYE excluded.","Только исторические доказательства; текущий EYE исключён."],
 CONFLICT:["Conflicting local evidence; no combined directional conclusion.","Локальные доказательства противоречат друг другу; общего направленного вывода нет."],
 REFERENCE_READY:["Three analytical layers available; no independent directional confirmation.","Три аналитических слоя доступны; независимого подтверждения направления нет."],
 PARTIAL:["Partial evidence coverage; no combined directional conclusion.","Неполное покрытие доказательств; общего направленного вывода нет."]
};
export function fusionQualityLabel(state,ru){return qualityLabels[state]?.[ru?1:0]??state;}

export function prepareIntelligenceFusion(context,projection){
 const unavailable=reason=>Object.freeze({status:"UNAVAILABLE",reason});
 const reject=reason=>()=>unavailable(reason);
 if(projection?.status!=="READY_LOCAL"||!context)return reject("CONTEXT");
 const scope=projection.scope,cutoff=scope?.anchor_close_ms;
 if(!Number.isSafeInteger(cutoff)||cutoff<1e12||cutoff>4102444800000||!scope)return reject("SLICE");
 // Do not accept a source merely because all local objects repeat its label.
 const supported=["BTC","ETH","SOL"];
 const hyper=scope.venue==="hyperliquid"&&projection.source==="Hyperliquid/candleSnapshot"&&
   scope.market_type==="perp"&&supported.includes(scope.instrument);
 const binance=scope.venue==="binance"&&projection.source==="Binance/klines"&&
   ["spot","perp"].includes(scope.market_type)&&supported.some(b=>scope.instrument===b+"USDT");
 const base=hyper?scope.instrument:binance?scope.instrument.slice(0,-4):null;
 if(!base||typeof scope.replay!=="boolean"||
    !["1m","3m","5m","15m","30m","1h","2h","4h","8h","12h","1d","1w","1M"].includes(scope.timeframe)||
    (scope.base!==undefined&&scope.base!==base)||(scope.quote!==undefined&&scope.quote!==(hyper?"USD":"USDT")))return reject("CONTEXT");
 const symbol=hyper?scope.instrument:"BINANCE:"+(scope.market_type==="spot"?"SPOT":"USDM")+":"+scope.instrument;
 if(!symbol||context.symbol!==symbol||context.interval!==scope.timeframe||context.replaying!==scope.replay||
   context.asOf!==cutoff||context.result?.status!=="READY"||
   context.result.lastCloseTime!==cutoff-1||context.result.rows?.at(-1)?.closeTime!==cutoff-1||
   !Array.isArray(context.objects)||!Array.isArray(context.result.rows))return reject("SLICE");
 const times=new Set();
 let previous=0;
 for(const row of context.result.rows){
  if(!row||!Number.isSafeInteger(row.closeTime)||row.closeTime<=previous||row.closeTime>=cutoff)return reject("SLICE");
  times.add(row.closeTime);previous=row.closeTime;
 }
 const indexByTime=new Map(context.result.rows.map((row,i)=>[row.closeTime,i]));
 const span={"1m":60000,"3m":180000,"5m":300000,"15m":900000,"30m":1800000,"1h":3600000,"2h":7200000,"4h":14400000,"8h":28800000,"12h":43200000,"1d":86400000}[scope.timeframe];
 const reconstructed=reconstructStructureEvidence(context.result.rows,span);
 const ids=new Map();
 for(const o of context.objects){if(o&&typeof o.id==="string")ids.set(o.id,(ids.get(o.id)??0)+1);}
 const kinds=["support_zone","resistance_zone","trendline","swing","structure_event","fibonacci"];
 const candidates=context.objects.filter(o=>o&&ids.get(o.id)===1&&kinds.includes(o.kind)&&
   o.symbol===symbol&&o.interval===scope.timeframe&&o.source===projection.source&&o.asOf===cutoff&&
   ["ACTIVE","CONFIRMED","BROKEN","CANDIDATE"].includes(o.state)&&
   Number.isFinite(o.price)&&o.price>0&&times.has(o.confirmedAt)&&o.confirmedAt<cutoff&&
   Array.isArray(o.candleRefs)&&o.candleRefs.length>0&&o.candleRefs.every(t=>times.has(t)&&t<cutoff)&&
   Array.isArray(o.anchors)&&o.anchors.length>0&&o.anchors.every(a=>a&&times.has(a.time)&&times.has(a.confirmedAt)&&a.time<=a.confirmedAt&&a.confirmedAt<cutoff&&Number.isFinite(a.price)&&a.price>0)&&verifyObjectGeometry(o,context.result.rows,indexByTime,span,reconstructed));
 const expected=reconstructed?.expected??null;
 const semanticCounts=new Map();
 for(const o of candidates){const key=evidenceKey(o.kind,o.side,o.anchors);semanticCounts.set(key,(semanticCounts.get(key)??0)+1);}
 const objects=candidates.filter(o=>{const key=evidenceKey(o.kind,o.side,o.anchors);return semanticCounts.get(key)===1&&(!expected||expected.has(key));});
 const admittedKeys=new Set(objects.map(o=>evidenceKey(o.kind,o.side,o.anchors)));
 const duplicateCount=candidates.filter(o=>semanticCounts.get(evidenceKey(o.kind,o.side,o.anchors))>1).length;
 const missingCount=expected===null?null:[...expected.keys()].filter(key=>!admittedKeys.has(key)).length;
 const direction=reconstructed?.direction&&reconstructed.direction===context.result.direction?reconstructed.direction:null;
 const structure=context.structure?.status==="READY"?context.structure:null;
 const counts=new Map();
 for(const o of objects)counts.set(o.kind,(counts.get(o.kind)??0)+1);
 const ac=Object.freeze({objectCount:objects.length,rejectedCount:context.objects.length-objects.length,duplicateCount,expectedCount:expected?.size??null,missingCount,
   coverage:expected===null?"UNAVAILABLE":missingCount===0?"COMPLETE":"INCOMPLETE",
   objectKinds:Object.freeze(kinds.map(kind=>Object.freeze({kind,count:counts.get(kind)??0})))});
 const marketActivity=projectLocalMarketActivity(context.result,scope,cutoff);
 const aa=Object.freeze({direction,swingState:structure&&reconstructed?.latestSwingState&&reconstructed.latestSwingState===structure.latestSwingState?reconstructed.latestSwingState:null});
 const priceVolume=projectPriceVolume(context.result,scope,cutoff);
 const blindSpots=buildBlindSpots(ac,aa,marketActivity,priceVolume);
 // Capture only the validated time/replay identity for EYE. No retained rows,
 // user drawings or cross-session cache are needed by the clock projection.
 const eyeScope=Object.freeze({status:"READY_LOCAL",scope:Object.freeze({replay:scope.replay,anchor_close_ms:cutoff})});
 const provenance=Object.freeze({symbol,venue:scope.venue,marketType:scope.market_type,instrument:scope.instrument,timeframe:scope.timeframe,source:projection.source,cutoff,replay:scope.replay,closedBars:context.result.rows.length,firstCloseTime:context.result.rows[0].closeTime,lastCloseTime:cutoff-1,revision:typeof projection.sliceKey==="string"&&projection.sliceKey?projection.sliceKey:null,revisionAuthenticated:false});
 return (eye,now)=>{
   if(!Number.isSafeInteger(now)||now<1e12||now>4102444800000)return unavailable("CONTEXT");
   if(cutoff>now)return unavailable("SLICE");
   const ma=eyeScope.scope.replay?null:projectEyeContext(eye,eyeScope,now);
   const reference=ma?.status==="INDEPENDENT_REFERENCE"?ma:null;
   const quality=assessFusionQuality(ac,aa,marketActivity,priceVolume,blindSpots,reference,eyeScope.scope,span,cutoff,now);
   return Object.freeze({status:"LOCAL_REFERENCE",cutoff,provenance,ac,aa,marketActivity,priceVolume,blindSpots,quality,ma:reference,
     sharedCandleSource:true,independentConfirmation:false,historicalJoin:false,causalAttribution:false,tradeAuthorized:false,decision:"WAIT"});
 };
}
export function projectIntelligenceFusion(context,projection,eye,now){
 return prepareIntelligenceFusion(context,projection)(eye,now);
}


// Native reasoning only; this does not send prompts or local data to a server.
export function isFusionQuestion(question){
 return typeof question==="string"&&(/\bac\s*[+/, ]+\s*aa\s*[+/, ]+\s*ma\b|\b(?:combined evidence|intelligence fusion|cross-domain evidence)\b|объедин[её]нн\p{L}*\s+(?:аналитик\p{L}*|доказательств\p{L}*|контекст\p{L}*)/iu.test(question));
}
export function answerIntelligenceFusion(context,projection,eye,now,ru){
 const tr=(en,r)=>ru?r:en;
 const f=projectIntelligenceFusion(context,projection,eye,now);
 const limitations=tr("Native rule-based synthesis; AC and AA share candles. EYE is independent current reference, not historical availability or verified causation. No LLM, prediction or trade authorization.",
  "Нативный синтез по правилам; AC и AA используют общие свечи. EYE — независимый текущий обзор, не доказательство исторической доступности или причинности. Без LLM, прогноза и допуска сделки.");
 if(f.status!=="LOCAL_REFERENCE")return {conclusion:tr("Combined evidence unavailable.","Объединённые доказательства недоступны."),evidence:[f.reason],limitations};
 const directions={UP:tr("Up","Рост"),DOWN:tr("Down","Снижение"),RANGE:tr("Range","Диапазон")};
 const evidence=[tr("Closed chart cutoff: ","Срез закрытых свечей: ")+new Date(f.cutoff).toISOString(),
  "AC · "+tr("admitted local objects: ","допущенные локальные объекты: ")+f.ac.objectCount+" · "+tr("excluded: ","исключено: ")+f.ac.rejectedCount,
  "AA · "+(directions[f.aa.direction]??"—")+" · "+(f.aa.swingState??"—")];
 evidence.push(tr("Source: ","Источник: ")+f.provenance.source+" · "+f.provenance.instrument+" · "+f.provenance.marketType+" · "+f.provenance.timeframe+" · "+f.provenance.closedBars+" "+tr("closed bars","закрытых свечей"));
 evidence.push("AC · "+tr("Expected evidence: ","Ожидаемые доказательства: ")+(f.ac.expectedCount??"—")+" · "+tr("missing: ","отсутствует: ")+(f.ac.missingCount??"—")+" · "+tr("duplicate entries: ","дубли записей: ")+f.ac.duplicateCount);
 const activity=f.marketActivity;
 if(activity?.volatility)evidence.push("AA · "+tr("Non-annualized RV 20: ","Негодовая RV 20: ")+activity.volatility.realized20Pct.toPrecision(4)+"% · "+activity.volatility.regime+" · NATR 14: "+activity.volatility.normalizedAtr14Pct.toPrecision(4)+"%");
 if(activity?.volume)evidence.push("AA · RVOL 20: "+(activity.volume.relativeVolume===null?"—":activity.volume.relativeVolume.toPrecision(4)+"×")+" · "+activity.volume.activity);
 if(activity)evidence.push(tr("Activity metrics share the chart candles; not order-book liquidity.","Метрики активности используют свечи графика; это не ликвидность стакана."));
 if(f.priceVolume)evidence.push("AA · "+tr("Price vs signed volume: ","Цена и знаковый объём: ")+f.priceVolume.state+" · "+f.priceVolume.priceChangePct.toPrecision(4)+"%");
 for(const issue of f.blindSpots)evidence.push(tr("Blind spot: ","Слепая зона: ")+blindSpotLabel(issue,ru));
 const observed=f.ma?.sections.filter(s=>s.state==="OBSERVED")??[];
 if(context.replaying)evidence.push("MA · "+tr("Current EYE intentionally excluded in Replay.","Текущий EYE исключён в Replay."));
 else if(!f.ma)evidence.push("MA · "+tr("No current reference. Read retained EYE context first.","Нет актуального обзора. Сначала прочитайте сохранённый контекст EYE."));
 else{
  evidence.push("MA · "+tr("Observed reference sections: ","Наблюдаемые разделы обзора: ")+observed.length+"/3 · "+tr("report time: ","время отчёта: ")+new Date(f.ma.readAt).toISOString());
  for(const s of f.ma.sections)evidence.push(s.kind+" · "+s.state+(s.state==="OBSERVED"?" · "+tr("retained sample count: ","размер сохранённой выборки: ")+s.retainedCount:"")+(s.capturedAt!==null?" · "+new Date(s.capturedAt).toISOString():"")+(s.relation==="AFTER_CHART_CUTOFF"?" · "+tr("after chart cutoff","после среза графика"):""));
 }
 evidence.push(tr("Reference sections captured after chart cutoff: ","Разделы обзора, собранные после среза: ")+f.quality.referencesAfterCutoff);
 return {conclusion:fusionQualityLabel(f.quality.state,ru),evidence,limitations};
}
