/** Display-only optimization of the original Smart Highlight overlap policy. */
export type HighlightGeometry={id:string;kind:string;state:string;side:string;price:number;source:string;symbol:string;interval:string;confirmedAt:number;anchors:readonly {time:number;confirmedAt:number}[]};
export function mobileHighlightOverlap(items:readonly HighlightGeometry[],atr:number|null,asOf:number):Set<string>{
 const result=new Set<string>();
 if(atr==null||!Number.isFinite(atr)||atr<=0||!Number.isFinite(asOf))return result;
 const eligible=items.filter(o=>o.id&&(o.state==="ACTIVE"||o.state==="CONFIRMED")&&(o.side==="support"||o.side==="resistance")&&Number.isFinite(o.price)&&o.price>0&&Number.isFinite(o.confirmedAt)&&o.confirmedAt<=asOf&&o.anchors.length>0&&o.anchors.every(a=>Number.isFinite(a.time)&&Number.isFinite(a.confirmedAt)&&a.time<=a.confirmedAt&&a.confirmedAt<=asOf));
 const identity=(o:HighlightGeometry)=>JSON.stringify([o.side,o.source,o.symbol,o.interval]);
 const lines=new Map<string,HighlightGeometry[]>();
 for(const item of eligible){
  if(item.kind!=="trendline")continue;
  const key=identity(item),group=lines.get(key);
  if(group)group.push(item);else lines.set(key,[item]);
 }
 for(const z of eligible){
  if(z.kind!=="support_zone"&&z.kind!=="resistance_zone")continue;
  const group=lines.get(identity(z));
  if(!group)continue;
  let times:Set<number>|undefined;
  for(const l of group){
   if(z.id===l.id||z.side!==l.side||z.source!==l.source||z.symbol!==l.symbol||z.interval!==l.interval||Math.abs(z.price-l.price)>atr*.25)continue;
   times??=new Set(z.anchors.map(a=>a.time));
   if(l.anchors.some(a=>times!.has(a.time)))continue;
   result.add(z.id);result.add(l.id);
  }
 }
 return result;
}
