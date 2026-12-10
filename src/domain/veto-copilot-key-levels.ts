import type {ChartContext,ChartCandleSource,ChartIntelligenceObject} from "./chart-intelligence.ts";

/** Narrow, explicit local command. Do not reinterpret risk, breakout or archive questions. */
export function isKeyLevelsQuestion(q:string):boolean{
 return /^(?:покажи|покажите|выдели|отметь|нарисуй|show|highlight|draw|mark)\s+(?:(?:мне|me|the)\s+)?(?:(?:сильные|ключевые|важные|основные|strong|key|major)\s+(?:уровни|levels)|(?:уровни поддержки и сопротивления|support and resistance(?: levels)?))(?:\s+(?:на графике|on (?:the )?chart))?[.!?]?$/iu.test(q.trim());
}
export type KeyLevelsPlan=Readonly<{version:"key-levels-v1";scope:string;contextKey:string;source:ChartCandleSource;ids:readonly string[]}>;
/** Existing AutoCharts display salience, not probability or trading quality. */
export function buildKeyLevelsPlan(context:ChartContext,source:ChartCandleSource,scope:string,contextKey:string):KeyLevelsPlan|null{
 const {result,symbol,interval,asOf,objects}=context;
 if(!scope||!contextKey||result.status!=="READY"||!Number.isSafeInteger(result.lastCloseTime)||result.lastCloseTime===null||asOf!==result.lastCloseTime+1||
 !Number.isFinite(result.latestPrice)||result.latestPrice===null||result.latestPrice<=0||!result.rows.length||result.rows.at(-1)?.closeTime!==result.lastCloseTime||
 (source!=="Hyperliquid/candleSnapshot"&&source!=="Binance/klines"))return null;
 const closes=new Set(result.rows.map(r=>r.closeTime));
 if(closes.size!==result.rows.length)return null;
 const valid=objects.filter(o=>{
  const side=o.kind==="support_zone"?"support":o.kind==="resistance_zone"?"resistance":null;
  return side!==null&&o.side===side&&o.state==="ACTIVE"&&o.symbol===symbol&&o.interval===interval&&o.source===source&&o.asOf===asOf&&
   Number.isFinite(o.price)&&o.price>0&&(side==="support"?o.price<result.latestPrice!:o.price>result.latestPrice!)&&
   Number.isFinite(o.priority.score)&&o.priority.score>=0&&o.priority.score<=100&&
   Number.isSafeInteger(o.confirmedAt)&&o.confirmedAt<=result.lastCloseTime!&&closes.has(o.confirmedAt)&&
   Array.isArray(o.anchors)&&o.anchors.length>=2&&o.anchors.length<=100&&new Set(o.anchors.map(a=>a.time)).size===o.anchors.length&&
   o.anchors.every(a=>closes.has(a.time)&&closes.has(a.confirmedAt)&&a.time<=a.confirmedAt&&a.confirmedAt<=result.lastCloseTime!&&Number.isFinite(a.price)&&a.price>0)&&
   Array.isArray(o.candleRefs)&&o.candleRefs.length>0&&o.candleRefs.every(t=>closes.has(t))&&
   Array.isArray(o.evidenceRefs)&&o.evidenceRefs.length>0&&typeof o.id==="string"&&o.id.length>0;
 });
 const unique=new Set(objects.map(o=>o.id));
 if(unique.size!==objects.length)return null;
 const rank=(a:ChartIntelligenceObject,b:ChartIntelligenceObject)=>b.priority.score-a.priority.score||a.id.localeCompare(b.id);
 const ids=[...valid.filter(o=>o.side==="support").sort(rank).slice(0,2),...valid.filter(o=>o.side==="resistance").sort(rank).slice(0,2)].map(o=>o.id);
 return ids.length?Object.freeze({version:"key-levels-v1",scope,contextKey,source,ids:Object.freeze(ids)}):null;
}
export function acceptKeyLevelsPlan(proposed:unknown,context:ChartContext,source:ChartCandleSource,scope:string,contextKey:string):KeyLevelsPlan|null{
 const expected=buildKeyLevelsPlan(context,source,scope,contextKey);
 if(!expected||!proposed||typeof proposed!=="object")return null;
 try{return JSON.stringify(proposed)===JSON.stringify(expected)?expected:null;}catch{return null;}
}
/** Temporary overlay replaces only visible S/R objects; no drawing or stored view mutation. */
export function projectKeyLevelsOverlay(base:ChartIntelligenceObject[],registry:ChartIntelligenceObject[],plan:KeyLevelsPlan|null,scope:string|null):ChartIntelligenceObject[]{
 if(!plan||scope===null||scope!==plan.scope)return base;
 const levels=plan.ids.map(id=>registry.find(o=>o.id===id&&o.source===plan.source&&(o.kind==="support_zone"||o.kind==="resistance_zone")));
 if(levels.some(o=>!o))return base;
 return [...base.filter(o=>o.kind!=="support_zone"&&o.kind!=="resistance_zone"),...levels as ChartIntelligenceObject[]];
}
