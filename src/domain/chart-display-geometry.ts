import type { Candle } from "../data/market/market-intelligence.ts";

export type ChartScaleMode = "linear" | "log" | "percent";
export type ChartPlotType = "candles" | "bars" | "line" | "area" | "heikin-ashi";
export function readChartScaleMode(value:unknown):ChartScaleMode {
  return value==="log"||value==="percent"?value:"linear";
}
export function readChartPlotType(value:unknown):ChartPlotType {
  return value==="bars"||value==="line"||value==="area"||value==="heikin-ashi"?value:"candles";
}

/** Coordinates and inverse coordinates always use actual market prices.
 * Percent is a linear display relative to the first visible closed candle.
 * A logarithmic scale is defined only for positive prices.
 */
export function chartPriceScale(input:{low:number;high:number;top:number;bottom:number;zoom:number;mode:ChartScaleMode;reference:number}){
  const {low,high,top,bottom,zoom,mode,reference}=input;
  if(![low,high,top,bottom,zoom,reference].every(Number.isFinite)||
      low<=0||high<low||reference<=0||bottom<=top||zoom<=0)return null;
  const logarithmic=mode==="log";
  const transform=(v:number)=>logarithmic?Math.log(v):v;
  const inverse=(v:number)=>logarithmic?Math.exp(v):v;
  const lo=transform(low),hi=transform(high);
  const width=Math.max((hi-lo)*1.2,logarithmic?Math.log1p(.003):high*.003)*zoom;
  const center=(lo+hi)/2;
  const lower=logarithmic?Math.max(Math.log(Number.MIN_VALUE),center-width/2):Math.max(0,center-width/2);
  const upper=logarithmic?Math.min(Math.log(Number.MAX_VALUE),center+width/2):center+width/2;
  const spread=upper-lower;
  if(!Number.isFinite(spread)||spread<=0)return null;
  const y=(price:number)=>!Number.isFinite(price)||price<0||(logarithmic&&price===0)?bottom+(bottom-top):
    top+(upper-transform(price))/spread*(bottom-top);
  const price=(pixel:number)=>inverse(upper-(pixel-top)/(bottom-top)*spread);
  const ticks=Array.from({length:6},(_,i)=>price(top+(bottom-top)*i/5));
  return {low:inverse(lower),high:inverse(upper),y,price,ticks,reference,
    percent:(value:number)=>(value/reference-1)*100};
}

export function chartClosePaths(rows:readonly Candle[],step:number,first:number,x:(i:number)=>number,y:(p:number)=>number,bottom:number) {
  const groups: Array<Array<{x:number;y:number}>>=[];
  let current:Array<{x:number;y:number}>=[];
  for(let i=0;i<rows.length;i++){
    const row=rows[i]!;
    if(i>0&&row.openTime-rows[i-1]!.openTime!==step){if(current.length)groups.push(current);current=[];}
    const px=x(first+i),py=y(row.close);
    if(!Number.isFinite(px)||!Number.isFinite(py)){if(current.length)groups.push(current);current=[];continue;}
    current.push({x:px,y:py});
  }
  if(current.length)groups.push(current);
  const paths=groups.map(points=>{
    const line=points.map((p,i)=>(i?"L":"M")+p.x+","+p.y).join(" ");
    const area=points.length>1?line+" L"+points.at(-1)!.x+","+bottom+" L"+points[0]!.x+","+bottom+" Z":"";
    return {line,area};
  });
  return {line:paths.map(p=>p.line).join(" "),area:paths.map(p=>p.area).filter(Boolean).join(" ")};
}

export function chartOhlcPaths(rows:readonly Candle[],first:number,x:(i:number)=>number,y:(p:number)=>number,bar:number){
  let bull="",bear="";
  rows.forEach((c,i)=>{
    const px=x(first+i),open=y(c.open),close=y(c.close),high=y(c.high),low=y(c.low);
    if(![px,open,close,high,low].every(Number.isFinite))return;
    const half=bar/2;
    const path=`M${px},${high} V${low} M${px-half},${open} H${px} M${px},${close} H${px+half} `;
    if(c.close>=c.open)bull+=path;else bear+=path;
  });
  return {bull,bear};
}

/** Viewport uses elapsed exchange slots, not fabricated candles. */
export function observationPlotWindow(history:readonly Candle[],forming:Candle|null,span:number,count:number){
 if(!Number.isSafeInteger(span)||span<=0||!Number.isSafeInteger(count)||count<=0)return {closed:[],forming:null,start:0,slots:0};
 const ordered=[...history].sort((a,b)=>a.openTime-b.openTime);
 const last=ordered.at(-1);
 const open=forming&&(!last||forming.openTime>last.openTime)?forming:null;
 const end=open?.openTime??last?.openTime;
 if(end===undefined)return {closed:[],forming:null,start:0,slots:0};
 const start=Math.max(ordered[0]?.openTime??end,end-(count-1)*span);
 return {closed:ordered.filter(c=>c.openTime>=start),forming:open,start,slots:Math.floor((end-start)/span)+1};
}

/** Display-only synthetic candles. The caller retains original OHLCV for
 * analysis, inspection, volume, execution and replay. Seed from the loaded
 * prefix, not the visible viewport; restart after a missing exchange slot. */
export function heikinAshiDisplay(rows:readonly Candle[],span:number):Candle[]{
 if(!Number.isSafeInteger(span)||span<=0)return [];
 const out:Candle[]=[];
 for(const row of rows){
  const previous=out.at(-1);
  if(![row.open,row.high,row.low,row.close].every(v=>Number.isFinite(v)&&v>0)||
    row.high<Math.max(row.open,row.close)||row.low>Math.min(row.open,row.close)||
    !Number.isSafeInteger(row.openTime)||row.closeTime!==row.openTime+span-1||
    (previous&&row.openTime<=previous.openTime))return [];
  const close=row.open/4+row.high/4+row.low/4+row.close/4;
  const open=previous&&row.openTime===previous.openTime+span?previous.open/2+previous.close/2:row.open/2+row.close/2;
  out.push({...row,open,close,high:Math.max(row.high,open,close),low:Math.min(row.low,open,close)});
 }
 return out;
}
