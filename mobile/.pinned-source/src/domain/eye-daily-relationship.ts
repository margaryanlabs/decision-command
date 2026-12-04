import {readEyeOverview,type EyeOverviewSymbol} from "./eye-market-overview.ts";
import {readEyeWorkerReceipt} from "./eye-research-run.ts";

export const EYE_DAILY_SYMBOLS=["EURUSD","USDJPY","WTI","BRENT","NATGAS","SPY","QQQ"] as const;
export type EyeDailySymbol=typeof EYE_DAILY_SYMBOLS[number];
export type EyeDailyPoint={date:string;close:number};
export type EyeDailySeries={symbol:EyeDailySymbol;source:string;sourceUrl:string;points:EyeDailyPoint[]};
export type EyeDailyWindowDiagnostic={from:string;to:string;samples:number;correlation:number|null;leftVolatilityPct:number|null;rightVolatilityPct:number|null;multiDayIntervals:number};
export type EyeDailyDiagnostics={method:"MATCHED_DATE_INTERVALS_NOT_SYNCHRONOUS";current:EyeDailyWindowDiagnostic;previous:EyeDailyWindowDiagnostic|null;rolling:EyeDailyWindowDiagnostic[];correlationChange:number|null;changeState:"NOT_MEASURED"|"OBSERVED_CHANGE"|"LARGE_SAMPLE_CHANGE";divergence:"OPPOSITE_PERIOD_RETURNS"|"SAME_DIRECTION_OR_FLAT";leadLag:"NOT_MEASURED_ASYNCHRONOUS_FIXINGS"};
export type EyeDailyRelation={status:"MEASURED"|"INSUFFICIENT"|"ZERO_VARIANCE";samples:number;correlation:number|null;from:string|null;to:string|null;leftReturn:number|null;rightReturn:number|null;chart:{date:string;left:number;right:number}[];diagnostics?:EyeDailyDiagnostics};
const DAY=86400000;
const obj=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};
function parsePoints(raw:unknown,now:number):EyeDailyPoint[]|null{
  if(!Array.isArray(raw)||raw.length<2||raw.length>180)return null;
  const out:EyeDailyPoint[]=[];let previous=0;
  for(const entry of raw){
    const r=obj(entry),d=r["date"],c=r["close"];
    if(typeof d!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(d)||typeof c!=="number"||!Number.isFinite(c)||c<=0)return null;
    const t=Date.parse(d+"T00:00:00Z");
    if(!Number.isFinite(t)||t<=previous||t>now||now-t>400*DAY||new Date(t).toISOString().slice(0,10)!==d)return null;
    previous=t;out.push({date:d,close:c});
  }
  return out;
}
export function readEyeDailySeries(symbol:EyeDailySymbol,raw:unknown,now:number):EyeDailySeries|null{
  const root=obj(raw);
  const fx=symbol==="EURUSD"||symbol==="USDJPY";
  const isEnergy=symbol==="WTI"||symbol==="BRENT"||symbol==="NATGAS";
  const s=obj(root["series"]);
  if(fx){
    const r=readEyeWorkerReceipt("FX",raw,{country:"USA",pair:symbol,ticker:"",year:new Date(now).getUTCFullYear()},now);
    if(r.status!=="OBSERVED"||!r.sourceUrl||!r.retrievedAt||now-Date.parse(r.retrievedAt)>4*3600000||r.value===null)return null;
    const points=parsePoints(s["points"],now),last=points?.at(-1);
    if(!points||!last||last.date!==r.period||last.close!==r.value||now-Date.parse(last.date+"T00:00:00Z")>7*DAY)return null;
    return {symbol,source:r.source,sourceUrl:r.sourceUrl,points};
  }
  const r=readEyeOverview(symbol as EyeOverviewSymbol,raw,now);
  if(!r)return null;
  const points=parsePoints(isEnergy?root["history"]:s["points"],now),last=points?.at(-1);
  if(!points||!last||last.date!==r.period||last.close!==r.value)return null;
  return {symbol,source:r.source,sourceUrl:r.sourceUrl,points};
}
export async function fetchEyeDailySeries(symbol:EyeDailySymbol,signal:AbortSignal,fetcher:typeof fetch=fetch,clock=Date.now):Promise<EyeDailySeries|null>{
  if(!EYE_DAILY_SYMBOLS.includes(symbol))return null;
  const energy=symbol==="WTI"||symbol==="BRENT"||symbol==="NATGAS";
  const path=energy?"/api/eye-energy?symbol="+symbol:"/api/charts-multi-asset?symbol="+symbol+"&interval=1day";
  try{
    const r=await fetcher(path,{signal:AbortSignal.any([signal,AbortSignal.timeout(15000)]),redirect:"error",headers:{Accept:"application/json"}});
    if(!r.ok||signal.aborted)return null;
    const series=readEyeDailySeries(symbol,await r.json(),clock());
    return signal.aborted?null:series;
  }catch{return null;}
}
type MatchedPoint={date:string;left:number;right:number};
function validWindow(points:readonly MatchedPoint[],window:20|40):boolean{
  return points.length===window+1&&Date.parse(points.at(-1)!.date)-Date.parse(points[0]!.date)<=window*3*DAY&&
    points.every((p,i)=>i===0||Date.parse(p.date)-Date.parse(points[i-1]!.date)<=7*DAY);
}
function summarizeWindow(points:readonly MatchedPoint[],window:20|40):EyeDailyWindowDiagnostic|null{
  if(!validWindow(points,window))return null;
  const pairs=points.slice(1).map((p,i)=>[Math.log(p.left)-Math.log(points[i]!.left),Math.log(p.right)-Math.log(points[i]!.right)] as const);
  if(pairs.some(p=>p.some(v=>!Number.isFinite(v))))return null;
  const mx=pairs.reduce((s,p)=>s+p[0],0)/window,my=pairs.reduce((s,p)=>s+p[1],0)/window;
  let xx=0,yy=0,xy=0;
  for(const [x,y] of pairs){xx+=(x-mx)**2;yy+=(y-my)**2;xy+=(x-mx)*(y-my);}
  const corr=xx>1e-20&&yy>1e-20?xy/Math.sqrt(xx*yy):null;
  const volatility=(sum:number)=>{const v=100*Math.sqrt(sum/(window-1));return Number.isFinite(v)?v:null;};
  return {from:points[0]!.date,to:points.at(-1)!.date,samples:window,
    correlation:corr!==null&&Number.isFinite(corr)?Math.max(-1,Math.min(1,corr)):null,
    leftVolatilityPct:volatility(xx),rightVolatilityPct:volatility(yy),
    multiDayIntervals:points.filter((p,i)=>i>0&&Date.parse(p.date)-Date.parse(points[i-1]!.date)>DAY).length};
}
export function compareEyeDaily(left:EyeDailySeries,right:EyeDailySeries,window:20|40,now:number):EyeDailyRelation{
  const empty=(samples=0):EyeDailyRelation=>({status:"INSUFFICIENT",samples,correlation:null,from:null,to:null,leftReturn:null,rightReturn:null,chart:[]});
  if(!Number.isSafeInteger(now)||now<=0||left.symbol===right.symbol||!EYE_DAILY_SYMBOLS.includes(left.symbol)||!EYE_DAILY_SYMBOLS.includes(right.symbol)||(window!==20&&window!==40))return empty();
  const a=parsePoints(left.points,now),b=parsePoints(right.points,now);
  if(!a||!b)return empty();
  const map=new Map(b.map(p=>[p.date,p.close]));
  const common=a.filter(p=>map.has(p.date)).map(p=>({date:p.date,left:p.close,right:map.get(p.date)!}));
  const tail=common.slice(-(window+1));
  if(tail.length<window+1)return empty(Math.max(0,tail.length-1));
  const first=tail[0]!,last=tail.at(-1)!;
  if(now-Date.parse(last.date+"T00:00:00Z")>14*DAY)return empty();
  const current=summarizeWindow(tail,window);
  if(!current)return empty();
  // Previous window shares the boundary price, but none of the current returns.
  const previous=summarizeWindow(common.slice(-(2*window+1),-window),window);
  const rolling:EyeDailyWindowDiagnostic[]=[];
  // Fixed window, bounded to 60 possible endpoints. No gap filling or window shrinking.
  for(let end=Math.max(window+1,common.length-59);end<=common.length;end++){
    const sample=summarizeWindow(common.slice(end-window-1,end),window);
    if(sample)rolling.push(sample);
  }
  const correlationChange=current.correlation!==null&&previous?.correlation!=null?current.correlation-previous.correlation:null;
  const leftReturn=(last.left/first.left-1)*100,rightReturn=(last.right/first.right-1)*100;
  const chart=tail.map(p=>({date:p.date,left:p.left/first.left*100,right:p.right/first.right*100}));
  if(!Number.isFinite(leftReturn)||!Number.isFinite(rightReturn)||chart.some(p=>!Number.isFinite(p.left)||!Number.isFinite(p.right)))return empty();
  const divergence=leftReturn*rightReturn<0?"OPPOSITE_PERIOD_RETURNS":"SAME_DIRECTION_OR_FLAT";
  return {status:current.correlation===null?"ZERO_VARIANCE":"MEASURED",samples:window,correlation:current.correlation,from:first.date,to:last.date,leftReturn,rightReturn,chart,
    diagnostics:{method:"MATCHED_DATE_INTERVALS_NOT_SYNCHRONOUS",current,previous,rolling,correlationChange,
      changeState:correlationChange===null?"NOT_MEASURED":Math.abs(correlationChange)>=.5?"LARGE_SAMPLE_CHANGE":"OBSERVED_CHANGE",
      divergence,leadLag:"NOT_MEASURED_ASYNCHRONOUS_FIXINGS"}};
}
