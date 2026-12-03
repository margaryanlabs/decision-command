import type {EyeHeadlineTimeBasis} from "./eye-lite-context.ts";

export type EyeEventStudyWindow = {
  minutes:15|60;beforePct:number|null;afterPct:number|null;
  beforeCloseAt:number|null;anchorCloseAt:number|null;afterCloseAt:number|null;
  status:"COMPLETE"|"PARTIAL"|"NOT_MEASURED";
};
export type EyeEventStudy={
  source:"Hyperliquid";instrumentType:"PERPETUAL";
  symbol:string;eventId:string;eventAt:number;timestampBasis:EyeHeadlineTimeBasis;
  observedAt:number;status:"OBSERVED"|"PARTIAL"|"NOT_MEASURED";
  windows:EyeEventStudyWindow[];
  methodology:"1m closed candles before/after source-record timestamp; descriptive, not causal";
};
const MINUTE=60000;
const METHOD="1m closed candles before/after source-record timestamp; descriptive, not causal" as const;
const horizons=[15,60] as const;
type MinuteBar={t:number;T:number;c:number};
const obj=(x:unknown):Record<string,unknown>=>x&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,unknown>:{};
const num=(x:unknown)=>typeof x==="string"||typeof x==="number"?Number(x):NaN;
const allowedBasis=(value:unknown):value is EyeHeadlineTimeBasis=>
  value==="PUBLISHER_PUBLISHED"||value==="INDEX_FIRST_SEEN"||value==="UNSPECIFIED";
function parseMinute(raw:unknown,now:number):MinuteBar|null{
  const x=obj(raw),t=num(x["t"]),T=num(x["T"]),o=num(x["o"]),h=num(x["h"]),
    l=num(x["l"]),c=num(x["c"]);
  if(!Number.isSafeInteger(t)||!Number.isSafeInteger(T)||T!==t+MINUTE-1||t%MINUTE!==0||
    T>=now||t<now-52*3600000||t>now||
    ![o,h,l,c].every(x=>Number.isFinite(x)&&x>0)||
    h<Math.max(o,c,l)||l>Math.min(o,c,h))return null;
  return {t,T,c};
}
const missing=(minutes:15|60):EyeEventStudyWindow=>({
  minutes,beforePct:null,afterPct:null,beforeCloseAt:null,
  anchorCloseAt:null,afterCloseAt:null,status:"NOT_MEASURED"
});
export function emptyEyeEventStudy(
  symbol:string,eventId:string,eventAt:number,timestampBasis:EyeHeadlineTimeBasis
):EyeEventStudy{
  return {source:"Hyperliquid",instrumentType:"PERPETUAL",symbol,eventId,eventAt,
    timestampBasis,observedAt:0,status:"NOT_MEASURED",windows:horizons.map(missing),
    methodology:METHOD};
}
/** Requires contiguous finalized 1m bars for each measured side.
 * The source timestamp can be publication or first-indexed time.
 */
export function measureEyeEventStudy(
  raw:unknown,symbol:string,eventId:string,eventAt:number,
  timestampBasis:EyeHeadlineTimeBasis,now:number
):EyeEventStudy {
  const unavailable=()=>emptyEyeEventStudy(symbol,eventId,eventAt,timestampBasis);
  if(!Array.isArray(raw)||raw.length<2||raw.length>200||
    !Number.isSafeInteger(eventAt)||eventAt<=0||!Number.isSafeInteger(now)||now<=0||
    now-eventAt>48*3600000||now-eventAt<0||
    !allowedBasis(timestampBasis))return unavailable();
  const bars=new Map<number,MinuteBar>();
  for(const rawBar of raw){
    const x=obj(rawBar),t=num(x["t"]),T=num(x["T"]);
    // The venue may return a currently open minute: exclude it.
    if(Number.isSafeInteger(t)&&Number.isSafeInteger(T)&&T===t+MINUTE-1&&t%MINUTE===0&&
      t<=now&&T>=now&&T-now<MINUTE)continue;
    const row=parseMinute(rawBar,now);
    if(!row||bars.has(row.t))return unavailable();
    bars.set(row.t,row);
  }
  // Latest fully closed minute *before* the source timestamp.
  const base=Math.floor(eventAt/MINUTE)*MINUTE-MINUTE;
  const start=bars.get(base);
  if(!start)return unavailable();
  const contiguous=(from:number,to:number)=>{
    for(let at=from;at<=to;at+=MINUTE)if(!bars.has(at))return false;
    return true;
  };
  const windows:EyeEventStudyWindow[]=horizons.map(minutes=>{
    const before=bars.get(base-minutes*MINUTE),after=bars.get(base+minutes*MINUTE);
    const beforeOK=Boolean(before&&contiguous(base-minutes*MINUTE,base));
    const afterOK=Boolean(after&&contiguous(base,base+minutes*MINUTE));
    const pre=beforeOK?100*(start.c/before!.c-1):null;
    const post=afterOK?100*(after!.c/start.c-1):null;
    const beforePct=pre!==null&&Number.isFinite(pre)?pre:null;
    const afterPct=post!==null&&Number.isFinite(post)?post:null;
    const status=beforePct!==null&&afterPct!==null?"COMPLETE":
      beforePct!==null||afterPct!==null?"PARTIAL":"NOT_MEASURED";
    return {minutes,status,beforePct,afterPct,
      beforeCloseAt:beforePct!==null?before!.T:null,
      anchorCloseAt:status!=="NOT_MEASURED"?start.T:null,
      afterCloseAt:afterPct!==null?after!.T:null};
  });
  const status=windows.every(w=>w.status==="COMPLETE")?"OBSERVED":
    windows.some(w=>w.status!=="NOT_MEASURED")?"PARTIAL":"NOT_MEASURED";
  if(status==="NOT_MEASURED")return unavailable();
  return {source:"Hyperliquid",instrumentType:"PERPETUAL",symbol,eventId,eventAt,
    timestampBasis,observedAt:now,status,windows,methodology:METHOD};
}
export function verifyEyeEventStudy(
  raw:unknown,symbol:string,eventId:string,now:number,
  expectedEventAt?:number,expectedTimeBasis?:EyeHeadlineTimeBasis
):EyeEventStudy|null{
  const x=obj(raw);
  const eventTime=x["eventAt"];
  if(!Number.isSafeInteger(now)||now<=0)return null;
  if(x["source"]!=="Hyperliquid"||x["instrumentType"]!=="PERPETUAL"||
    x["symbol"]!==symbol||x["eventId"]!==eventId||
    (expectedEventAt!==undefined&&eventTime!==expectedEventAt)||
    (expectedTimeBasis!==undefined&&x["timestampBasis"]!==expectedTimeBasis)||
    x["methodology"]!==METHOD||!allowedBasis(x["timestampBasis"])||
    typeof eventTime!=="number"||!Number.isSafeInteger(eventTime)||eventTime<=0||eventTime>now+MINUTE||
    !["OBSERVED","PARTIAL","NOT_MEASURED"].includes(String(x["status"]))||
    !Array.isArray(x["windows"])||x["windows"].length!==2)return null;
  const at=x["observedAt"];
  if(x["status"]==="NOT_MEASURED"){
    if(at!==0)return null;
  }else if(typeof at!=="number"||!Number.isSafeInteger(at)||
    now-at>180000||at>now+MINUTE||at<eventTime||at-eventTime>48*3600000)return null;
  const expectedAnchor=Math.floor(eventTime/MINUTE)*MINUTE-1;
  let complete=0,partial=0;
  for(const [i,minutes] of horizons.entries()){
    const w=obj((x["windows"] as unknown[])[i]);
    if(w["minutes"]!==minutes||
      !["COMPLETE","PARTIAL","NOT_MEASURED"].includes(String(w["status"])))return null;
    for(const [value,time] of [["beforePct","beforeCloseAt"],["afterPct","afterCloseAt"]] as const){
      const amount=w[value],timestamp=w[time],has=amount!==null;
      if(has!==(timestamp!==null))return null;
      if(has&&(typeof amount!=="number"||!Number.isFinite(amount)||amount< -100||
        typeof timestamp!=="number"||!Number.isSafeInteger(timestamp)||timestamp>=now||typeof at!=="number"||timestamp>=at))
        return null;
    }
    const measured=Number(w["beforePct"]!==null)+Number(w["afterPct"]!==null);
    const anchor=w["anchorCloseAt"];
    if(measured>0&&(typeof anchor!=="number"||
      !Number.isSafeInteger(anchor)||anchor!==expectedAnchor||anchor>=now||
      typeof at!=="number"||anchor>=at))return null;
    if(w["beforePct"]!==null&&w["beforeCloseAt"]!==expectedAnchor-minutes*MINUTE)return null;
    if(w["afterPct"]!==null&&(w["afterCloseAt"]!==expectedAnchor+minutes*MINUTE||
      typeof at!=="number"||expectedAnchor+minutes*MINUTE>=at))return null;
    if(measured===0&&w["anchorCloseAt"]!==null)return null;
    if(w["status"]!==(measured===2?"COMPLETE":measured===1?"PARTIAL":"NOT_MEASURED"))
      return null;
    if(measured===2)complete++;else if(measured===1)partial++;
  }
  if(x["status"]==="OBSERVED"&&complete!==2)return null;
  if(x["status"]==="PARTIAL"&&(complete+partial===0||complete===2))return null;
  if(x["status"]==="NOT_MEASURED"&&(complete!==0||partial!==0))return null;
  return raw as EyeEventStudy;
}
