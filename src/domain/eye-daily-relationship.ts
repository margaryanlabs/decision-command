import {readEyeOverview,type EyeOverviewSymbol} from "./eye-market-overview.ts";
import {readEyeWorkerReceipt} from "./eye-research-run.ts";

export const EYE_DAILY_SYMBOLS=["EURUSD","USDJPY","WTI","BRENT","NATGAS","SPY","QQQ"] as const;
export type EyeDailySymbol=typeof EYE_DAILY_SYMBOLS[number];
export type EyeDailyPoint={date:string;close:number};
export type EyeDailySeries={symbol:EyeDailySymbol;source:string;sourceUrl:string;points:EyeDailyPoint[]};
export type EyeDailyRelation={status:"MEASURED"|"INSUFFICIENT"|"ZERO_VARIANCE";samples:number;correlation:number|null;from:string|null;to:string|null;leftReturn:number|null;rightReturn:number|null;chart:{date:string;left:number;right:number}[]};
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
export function compareEyeDaily(left:EyeDailySeries,right:EyeDailySeries,window:20|40,now:number):EyeDailyRelation{
  const empty=(samples=0):EyeDailyRelation=>({status:"INSUFFICIENT",samples,correlation:null,from:null,to:null,leftReturn:null,rightReturn:null,chart:[]});
  if(left.symbol===right.symbol||!EYE_DAILY_SYMBOLS.includes(left.symbol)||!EYE_DAILY_SYMBOLS.includes(right.symbol)||(window!==20&&window!==40))return empty();
  const a=parsePoints(left.points,now),b=parsePoints(right.points,now);
  if(!a||!b)return empty();
  const map=new Map(b.map(p=>[p.date,p.close]));
  const common=a.filter(p=>map.has(p.date)).map(p=>({date:p.date,left:p.close,right:map.get(p.date)!}));
  const tail=common.slice(-(window+1));
  if(tail.length<window+1)return empty(Math.max(0,tail.length-1));
  const first=tail[0]!,last=tail.at(-1)!;
  if(now-Date.parse(last.date+"T00:00:00Z")>14*DAY||Date.parse(last.date)-Date.parse(first.date)>window*3*DAY||tail.some((p,i)=>i>0&&Date.parse(p.date)-Date.parse(tail[i-1]!.date)>7*DAY))return empty();
  const pairs=tail.slice(1).map((p,i)=>[Math.log(p.left/tail[i]!.left),Math.log(p.right/tail[i]!.right)] as const);
  if(pairs.some(p=>p.some(v=>!Number.isFinite(v))))return empty();
  const mx=pairs.reduce((s,p)=>s+p[0],0)/window,my=pairs.reduce((s,p)=>s+p[1],0)/window;
  let xx=0,yy=0,xy=0;
  for(const [x,y] of pairs){xx+=(x-mx)**2;yy+=(y-my)**2;xy+=(x-mx)*(y-my);}
  const corr=xx>1e-20&&yy>1e-20?xy/Math.sqrt(xx*yy):null;
  const leftReturn=(last.left/first.left-1)*100,rightReturn=(last.right/first.right-1)*100;
  const chart=tail.map(p=>({date:p.date,left:p.left/first.left*100,right:p.right/first.right*100}));
  if(!Number.isFinite(leftReturn)||!Number.isFinite(rightReturn)||chart.some(p=>!Number.isFinite(p.left)||!Number.isFinite(p.right)))return empty();
  return {status:corr===null||!Number.isFinite(corr)?"ZERO_VARIANCE":"MEASURED",samples:window,correlation:corr===null||!Number.isFinite(corr)?null:Math.max(-1,Math.min(1,corr)),from:first.date,to:last.date,leftReturn,rightReturn,chart};
}
