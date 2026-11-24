/** VETO EYE: observed close-to-close movement from continuous closed 1h exchange candles. */
export type EyeAutopsyHorizon="1h"|"4h"|"24h";
export type EyeAutopsyWindow={
  hours:1|4|24;status:"OBSERVED"|"NOT_MEASURED";
  changePct:number|null;fromClose:number|null;toClose:number|null;
  firstCloseAt:number|null;lastCloseAt:number|null;
};
export type EyeAutopsySnapshot={
  source:"Hyperliquid";instrumentType:"PERPETUAL";symbol:string;
  status:"OBSERVED"|"PARTIAL"|"UNAVAILABLE";receivedAt:number;
  lastClosedCandleAt:number|null;
  windows:Record<EyeAutopsyHorizon,EyeAutopsyWindow>;
  range24h:{high:number;low:number}|null;
  methodology:"consecutive closed 1h exchange candles; close-to-close windows; not predictive";
};
const HOUR=3600000;
const METHOD="consecutive closed 1h exchange candles; close-to-close windows; not predictive" as const;
const WINDOWS:[EyeAutopsyHorizon,1|4|24][]=[["1h",1],["4h",4],["24h",24]];
type Bar={t:number;T:number;h:number;l:number;o:number;c:number};
const val=(v:unknown):number=>typeof v==="string"||typeof v==="number"?Number(v):NaN;
const obj=(v:unknown):Record<string,unknown>=>v&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};
const empty=(h:1|4|24):EyeAutopsyWindow=>({
  hours:h,status:"NOT_MEASURED",changePct:null,fromClose:null,toClose:null,firstCloseAt:null,lastCloseAt:null
});
const unavailable=(symbol:string):EyeAutopsySnapshot=>({
  source:"Hyperliquid",instrumentType:"PERPETUAL",symbol,status:"UNAVAILABLE",
  receivedAt:0,lastClosedCandleAt:null,methodology:METHOD,range24h:null,
  windows:{"1h":empty(1),"4h":empty(4),"24h":empty(24)}
});
function parseBar(input:unknown,now:number):Bar|null{
  const v=obj(input);
  const t=val(v["t"]),T=val(v["T"]),o=val(v["o"]),h=val(v["h"]),l=val(v["l"]),c=val(v["c"]);
  if(!Number.isSafeInteger(t)||!Number.isSafeInteger(T)||T-t!==HOUR-1||
     T>now||t<now-48*HOUR||t>now||
     ![o,h,l,c].every(p=>Number.isFinite(p)&&p>0)||
     h<Math.max(o,c,l)||l>Math.min(o,c,h))return null;
  return {t,T,o,h,l,c};
}
/** Fail closed on invalid/duplicated OHLC and missing hour boundaries. */
export function buildEyeAutopsySnapshot(raw:unknown,symbol:string,now:number):EyeAutopsySnapshot{
  if(!/^[A-Za-z0-9_-]{1,22}$/.test(symbol)||!Number.isSafeInteger(now)||
     !Array.isArray(raw)||raw.length<2||raw.length>100)return unavailable(symbol);
  const bars:Bar[]=[],seen=new Set<number>();
  for(const item of raw){
    // Hyperliquid normally includes the still-open current hour. Exclude it,
    // but reject malformed or future bars instead of treating them as closed.
    const entry=obj(item),t=val(entry["t"]),T=val(entry["T"]);
    if(Number.isSafeInteger(t)&&Number.isSafeInteger(T)&&T-t===HOUR-1&&
       t<=now&&T>now&&T-now<=HOUR)continue;
    const bar=parseBar(item,now);
    if(!bar||seen.has(bar.t))return unavailable(symbol);
    bars.push(bar);seen.add(bar.t);
  }
  bars.sort((a,b)=>a.t-b.t);
  // The provider may supply only the still-open bar; fail closed without
  // dereferencing an absent fully closed candle.
  if(!bars.length)return unavailable(symbol);
  const latest=bars.at(-1)!;
  if(now-latest.T>2*HOUR)return unavailable(symbol);
  const continuous=[latest];
  for(let i=bars.length-2;i>=0&&continuous.length<25;i--){
    if(continuous.at(-1)!.t-bars[i]!.t!==HOUR)break;
    continuous.push(bars[i]!);
  }
  continuous.reverse();
  const windows=Object.fromEntries(WINDOWS.map(([label,h])=>{
    if(continuous.length<h+1)return [label,empty(h)];
    const prior=continuous[continuous.length-h-1]!,last=continuous.at(-1)!;
    const pct=100*(last.c/prior.c-1);
    return [label,Number.isFinite(pct)?{hours:h,status:"OBSERVED" as const,
      changePct:pct,fromClose:prior.c,toClose:last.c,firstCloseAt:prior.T,lastCloseAt:last.T}:empty(h)];
  })) as Record<EyeAutopsyHorizon,EyeAutopsyWindow>;
  const range24h=windows["24h"].status==="OBSERVED"
    ?continuous.slice(-24).reduce((acc,row)=>({
      high:Math.max(acc.high,row.h),low:Math.min(acc.low,row.l)
    }),{high:0,low:Infinity}):null;
  const status=windows["24h"].status==="OBSERVED"?"OBSERVED":
    windows["1h"].status==="OBSERVED"?"PARTIAL":"UNAVAILABLE";
  if(status==="UNAVAILABLE")return unavailable(symbol);
  return {source:"Hyperliquid",instrumentType:"PERPETUAL",symbol,status,receivedAt:now,
    lastClosedCandleAt:latest.T,windows,range24h,methodology:METHOD};
}
/** Browser boundary: invalid, future or stale payloads never render as observed. */
export function verifyEyeAutopsySnapshot(raw:unknown,symbol:string,now:number):EyeAutopsySnapshot|null {
  const s=obj(raw);
  if(s["source"]!=="Hyperliquid"||s["instrumentType"]!=="PERPETUAL"||
    s["symbol"]!==symbol||s["methodology"]!==METHOD||
    !["OBSERVED","PARTIAL","UNAVAILABLE"].includes(String(s["status"])))return null;
  if(s["status"]==="UNAVAILABLE")return s["receivedAt"]===0&&s["lastClosedCandleAt"]===null
    ?raw as EyeAutopsySnapshot:null;
  const received=s["receivedAt"],last=s["lastClosedCandleAt"];
  if(typeof received!=="number"||!Number.isSafeInteger(received)||
    now-received>180000||received>now+60000||
    typeof last!=="number"||!Number.isSafeInteger(last)||last>now||
    now-last>2*HOUR)return null;
  const windows=obj(s["windows"]);
  for(const [label,hours] of WINDOWS){
    const w=obj(windows[label]),observed=w["status"]==="OBSERVED";
    if(w["hours"]!==hours||!(observed||w["status"]==="NOT_MEASURED"))return null;
    for(const key of ["changePct","fromClose","toClose","firstCloseAt","lastCloseAt"]){
      const v=w[key];
      if(observed?(typeof v!=="number"||!Number.isFinite(v)):v!==null)return null;
    }
    if(observed&&(Number(w["fromClose"])<=0||Number(w["toClose"])<=0||
      Number(w["firstCloseAt"])>=Number(w["lastCloseAt"])||
      Number(w["lastCloseAt"])>now))return null;
  }
  if(s["status"]==="OBSERVED"&&obj(windows["24h"])["status"]!=="OBSERVED")return null;
  if(s["status"]==="PARTIAL"&&obj(windows["1h"])["status"]!=="OBSERVED")return null;
  const range=s["range24h"];
  if(range!==null){
    const v=obj(range);
    if(typeof v["high"]!=="number"||typeof v["low"]!=="number"||
      !Number.isFinite(v["high"])||!Number.isFinite(v["low"])||
      v["low"]<=0||v["high"]<v["low"]||
      obj(windows["24h"])["status"]!=="OBSERVED")return null;
  }
  return raw as EyeAutopsySnapshot;
}
