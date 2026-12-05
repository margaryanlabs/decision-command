/** Visual priority only. Never changes evidence, market state or trade decisions. */
export type HighlightMode="off"|"subtle"|"smart"|"pro";
export type HighlightTier="STANDARD"|"IMPORTANT"|"CRITICAL";
export type HighlightCandidate={id:string;kind:string;state:string;score:number;confirmedAt:number;selected?:boolean;scenarioFocus?:boolean;near?:boolean;confluence?:boolean};
export function chartHighlightTiers(candidates:readonly HighlightCandidate[],mode:HighlightMode,width:number):Map<string,HighlightTier>{
 const tiers=new Map<string,HighlightTier>();
 for(const item of candidates)tiers.set(item.id,"STANDARD");
 if(mode==="off"||!Number.isFinite(width)||width<=0)return tiers;
 const counts=new Map<string,number>();
 for(const item of candidates)counts.set(item.id,(counts.get(item.id)??0)+1);
 const ranked=candidates.filter(item=>item.id&&counts.get(item.id)===1&&Number.isFinite(item.score)&&Number.isSafeInteger(item.confirmedAt)&&item.confirmedAt>=0).sort((a,b)=>
 Number(!!b.selected)-Number(!!a.selected)||Number(!!b.scenarioFocus)-Number(!!a.scenarioFocus)||Number(!!b.near&&!!b.confluence)-Number(!!a.near&&!!a.confluence)||Number(!!b.near)-Number(!!a.near)||b.score-a.score||b.confirmedAt-a.confirmedAt||a.id.localeCompare(b.id));
 const criticalLimit=mode==="pro"&&width>=380?2:1;
 const importantLimit=mode==="subtle"?1:width<230?2:mode==="pro"&&width>=380?4:3;
 let critical=0,important=0;
 const seen=new Set<string>();
 for(const item of ranked){
  if(seen.has(item.id))continue;seen.add(item.id);
  const eligible=item.state==="ACTIVE"||item.state==="CONFIRMED";
  if(critical<criticalLimit&&(item.selected||(mode!=="subtle"&&eligible&&(item.scenarioFocus||item.kind==="structure_event"&&item.state==="CONFIRMED")))){
   tiers.set(item.id,"CRITICAL");critical++;continue;
  }
  if(important<importantLimit&&(item.selected||(item.state==="ACTIVE"||item.state==="CONFIRMED")&&["support_zone","resistance_zone","trendline","structure_event","scenario"].includes(item.kind))){
   tiers.set(item.id,"IMPORTANT");important++;
  }
 }
 return tiers;
}
export function chartHighlightStyle(tier:HighlightTier,mode:HighlightMode):{opacity:number;strokeBoost:number}{
 if(mode==="off"||tier==="STANDARD")return {opacity:1,strokeBoost:0};
 if(tier==="CRITICAL")return {opacity:mode==="subtle"?.65:1,strokeBoost:mode==="subtle"?.15:mode==="pro"?.65:.4};
 return {opacity:mode==="subtle"?.5:mode==="pro"?.85:.75,strokeBoost:mode==="subtle"?.1:mode==="pro"?.35:.2};
}

/** Preferences are display-only; malformed or older values fail closed. */
export const HIGHLIGHT_STORAGE_KEY="veto-chart-highlight-mode-v1";
export const DEFAULT_HIGHLIGHT_MODE:HighlightMode="smart";
/** Only a missing preference defaults to Smart. Existing explicit Off survives. */
export function readHighlightPreference(value:unknown):HighlightMode{
 return value===null||value===undefined?DEFAULT_HIGHLIGHT_MODE:parseHighlightMode(value);
}
export function parseHighlightMode(value:unknown):HighlightMode{
 return value==="subtle"||value==="smart"||value==="pro"?value:"off";
}

/** Closed-candle display proximity, not a test, breakout, retest or trade signal.
 * Two different thresholds reduce flicker. Reconstruct from the supplied
 * observed close sequence; never depend on pointer or live quote updates.
 * The current ATR is a display scale, not a historical volatility estimate. */
export function highlightNearLevel(price:number,atr:number|null,closes:readonly number[]):boolean{
 if(!Number.isFinite(price)||price<=0||atr==null||!Number.isFinite(atr)||atr<=0||closes.length<2)return false;
 let near=false,inside=0;
 for(const close of closes.slice(-12)){
  if(!Number.isFinite(close)||close<=0){near=false;inside=0;continue;}
  const distance=Math.abs(close-price)/atr;
  inside=distance<=.75?inside+1:0;
  if(near&&distance>1.25)near=false;
  if(!near&&inside>=2)near=true;
 }
 return near;
}

/** Geometric overlap between distinct observed zone and trendline constructions.
 * Shared anchor timestamps disqualify a pair; overlap is not independent
 * statistical evidence, probability, or confirmation of a trade. */
export type HighlightGeometry={id:string;kind:string;state:string;side:string;price:number;source:string;symbol:string;interval:string;confirmedAt:number;anchors:readonly {time:number;confirmedAt:number}[]};
export function highlightGeometricOverlap(items:readonly HighlightGeometry[],atr:number|null,asOf:number):Set<string>{
 const result=new Set<string>();
 if(atr==null||!Number.isFinite(atr)||atr<=0||!Number.isFinite(asOf))return result;
 const eligible=items.filter(o=>o.id&&(o.state==="ACTIVE"||o.state==="CONFIRMED")&&(o.side==="support"||o.side==="resistance")&&Number.isFinite(o.price)&&o.price>0&&Number.isFinite(o.confirmedAt)&&o.confirmedAt<=asOf&&o.anchors.length>0&&o.anchors.every(a=>Number.isFinite(a.time)&&Number.isFinite(a.confirmedAt)&&a.time<=a.confirmedAt&&a.confirmedAt<=asOf));
 const zones=eligible.filter(o=>o.kind==="support_zone"||o.kind==="resistance_zone");
 const lines=eligible.filter(o=>o.kind==="trendline");
 for(const z of zones)for(const l of lines){
  if(z.id===l.id||z.side!==l.side||z.source!==l.source||z.symbol!==l.symbol||z.interval!==l.interval||Math.abs(z.price-l.price)>atr*.25)continue;
  const times=new Set(z.anchors.map(a=>a.time));
  if(l.anchors.some(a=>times.has(a.time)))continue;
  result.add(z.id);result.add(l.id);
 }
 return result;
}


/** Compare each observed close against its own confirmed boundary.
 * A newly confirmed object cannot inherit proximity from pre-confirmation bars.
 * This is a visual state, not a touch/retest detector. */
export type ObservedHighlightBoundary={kind:string;state:string;price:number;confirmedAt:number;endTime:number;endPrice:number;anchors:readonly {time:number;price:number;confirmedAt:number}[]};
export function highlightNearObservedBoundary(object:ObservedHighlightBoundary,atr:number|null,rows:readonly {closeTime:number;close:number}[],span:number,asOf:number):boolean{
 if((object.state!=="ACTIVE"&&object.state!=="CONFIRMED")||atr==null||!Number.isFinite(atr)||atr<=0||!Number.isSafeInteger(span)||span<=0||!Number.isSafeInteger(asOf)||!Number.isSafeInteger(object.confirmedAt)||object.confirmedAt>asOf||!object.anchors.length||object.anchors.some(a=>!Number.isSafeInteger(a.time)||!Number.isSafeInteger(a.confirmedAt)||a.time>a.confirmedAt||a.confirmedAt>object.confirmedAt||!Number.isFinite(a.price)||a.price<=0))return false;
 if(rows.at(-1)?.closeTime!==asOf)return false;
 const line=object.kind==="trendline";
 if(!line&&object.kind!=="support_zone"&&object.kind!=="resistance_zone")return false;
 const first=object.anchors[0]!;
 if(line&&(object.endTime!==asOf||first.time>=object.endTime||!Number.isFinite(object.endPrice)||object.endPrice<=0))return false;
 let near=false,inside=0,previous:number|null=null;
 for(const row of rows.slice(-12)){
  if(row.closeTime<object.confirmedAt)continue;
  if(!Number.isSafeInteger(row.closeTime)||row.closeTime>asOf||!Number.isFinite(row.close)||row.close<=0){near=false;inside=0;previous=null;continue;}
  if(previous!==null&&row.closeTime-previous!==span){near=false;inside=0;}
  previous=row.closeTime;
  const boundary=line?first.price+(object.endPrice-first.price)*(row.closeTime-first.time)/(object.endTime-first.time):object.price;
  if(!Number.isFinite(boundary)||boundary<=0){near=false;inside=0;continue;}
  const distance=Math.abs(row.close-boundary)/atr;
  inside=distance<=.75?inside+1:0;
  if(near&&distance>1.25)near=false;
  if(!near&&inside>=2)near=true;
 }
 return near;
}

/** Highlight must not make a dimmed non-selected object compete with the
 * current selection. Subtle is a stroke accent, not an opacity promotion.
 * Standard opacity and the underlying priority hierarchy remain unchanged. */
export function chartHighlightedOpacity(base:number,tier:HighlightTier,mode:HighlightMode,dimmed:boolean):number{
 if(!Number.isFinite(base)||base<=0)return 0;
 if(dimmed)return Math.min(base,.22);
 if(mode==="off"||mode==="subtle"||tier==="STANDARD")return base;
 return Math.max(base,chartHighlightStyle(tier,mode).opacity);
}
