/** VETO EYE: paired closed-candle research, never causal inference or a trading signal. */
import {eyeJointDown,validEyeJointDown,type EyeJointDown} from "./eye-joint-down.ts";
export type EyeRelationWindowId="recent24h"|"previous24h"|"sevenDays";
export type EyeRelationWindow={
  hours:24|168;
  status:"MEASURED"|"INSUFFICIENT_HISTORY"|"ZERO_VARIANCE";
  samples:number;
  correlation:number|null;
  jointDown?:EyeJointDown;
};
export type EyeHourlyLagPoint={lagHours:-1|0|1;samples:48;correlation:number|null};
export type EyeHourlyLagResearch={method:"FIXED_48_BASE_RETURNS_PEER_OFFSET_NOT_CAUSAL";points:EyeHourlyLagPoint[]};
export type EyePairSourceReceipt={
 schema:"EYE_PAIR_SOURCE_RECEIPT_V1";source:"Hyperliquid/candleSnapshot";cutoff:number;
 base:{symbol:string;receivedAt:number;decodedTextSha256:string};peer:{symbol:string;receivedAt:number;decodedTextSha256:string};
 lastAlignedCloseAt:number;pairedReturns:number;resultSha256:string;receiptSha256:string;
 rightsStatus:"UNREVIEWED";providerAttested:false;
};
export type EyeCrossMarketRelationship={
  sourceReceipt?:EyePairSourceReceipt;
  source:"Hyperliquid";instrumentType:"PERPETUAL";
  base:string;peer:string;
  status:"OBSERVED"|"PARTIAL"|"UNAVAILABLE";
  observedAt:number;lastAlignedCloseAt:number|null;
  windows:Record<EyeRelationWindowId,EyeRelationWindow>;
  difference24h:number|null;
  lagResearch?:EyeHourlyLagResearch;
  methodology:"pearson correlation of aligned consecutive closed 1h log returns; non-causal";
};
const HOUR=3600000;
const METHOD="pearson correlation of aligned consecutive closed 1h log returns; non-causal" as const;
const ID=/^[A-Za-z0-9_-]{1,22}$/;
const req:Record<EyeRelationWindowId,24|168>={
  recent24h:24,previous24h:24,sevenDays:168
};
type Close={t:number;T:number;c:number};
const obj=(v:unknown):Record<string,unknown>=>v&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:{};
const val=(v:unknown)=>typeof v==="number"||typeof v==="string"?Number(v):NaN;
const empty=(hours:24|168):EyeRelationWindow=>({
  hours,status:"INSUFFICIENT_HISTORY",samples:0,correlation:null
});
export const emptyEyeCrossMarketRelationship=(base:string,peer:string):EyeCrossMarketRelationship=>({
  source:"Hyperliquid",instrumentType:"PERPETUAL",base,peer,status:"UNAVAILABLE",
  observedAt:0,lastAlignedCloseAt:null,
  windows:{recent24h:empty(24),previous24h:empty(24),sevenDays:empty(168)},
  difference24h:null,methodology:METHOD
});
function parseCloses(raw:unknown,now:number):Close[]|null{
  if(!Array.isArray(raw)||raw.length<2||raw.length>210)return null;
  const seen=new Set<number>();
  const rows:Close[]=[];
  for(const value of raw){
    const row=obj(value);
    const t=val(row["t"]),T=val(row["T"]),o=val(row["o"]),
      h=val(row["h"]),l=val(row["l"]),c=val(row["c"]);
    if(!Number.isSafeInteger(t)||!Number.isSafeInteger(T)||T-t!==HOUR-1||
      t%HOUR!==0||t<now-205*HOUR||t>now||
      ![o,h,l,c].every(v=>Number.isFinite(v)&&v>0)||
      h<Math.max(o,c,l)||l>Math.min(o,c,h)||seen.has(t))return null;
    seen.add(t);
    if(T>=now){
      // Only a genuine currently open 1h candle can be ignored.
      if(T-now>HOUR)return null;
      continue;
    }
    rows.push({t,T,c});
  }
  return rows.sort((a,b)=>a.t-b.t);
}
/** Correlation is undefined for zero-variance samples; do not invent zero. */
function pearson(values:readonly [number,number][]):number|null{
  if(values.length<2)return null;
  const n=values.length;
  // Center around an actual observation first: constant nonzero returns remain exactly constant.
  const originX=values[0]![0],originY=values[0]![1];
  const shifted=values.map(([x,y])=>[x-originX,y-originY] as const);
  const scaleX=Math.max(...shifted.map(v=>Math.abs(v[0])));
  const scaleY=Math.max(...shifted.map(v=>Math.abs(v[1])));
  if(!(scaleX>0)||!(scaleY>0)||!Number.isFinite(scaleX)||!Number.isFinite(scaleY))return null;
  const normalized=shifted.map(([x,y])=>[x/scaleX,y/scaleY] as const);
  const meanX=normalized.reduce((s,v)=>s+v[0],0)/n;
  const meanY=normalized.reduce((s,v)=>s+v[1],0)/n;
  let xx=0,yy=0,xy=0;
  for(const [x,y] of normalized){
    const dx=x-meanX,dy=y-meanY;
    xx+=dx*dx;yy+=dy*dy;xy+=dx*dy;
  }
  if(!(xx>0)||!(yy>0))return null;
  const r=xy/Math.sqrt(xx*yy);
  return Number.isFinite(r)?Math.max(-1,Math.min(1,r)):null;
}
/** Avoid ratio overflow/underflow and preserve small representable price changes. */
function logReturn(current:number,previous:number):number{
  const difference=current-previous;
  return Math.abs(difference)<=previous*0.5
    ?Math.log1p(difference/previous)
    :Math.log(current)-Math.log(previous);
}
function windowFor(
  pairs:readonly [number,number][],hours:24|168
):EyeRelationWindow{
  if(pairs.length<hours)return {hours,status:"INSUFFICIENT_HISTORY",
    samples:pairs.length,correlation:null};
  const correlation=pearson(pairs.slice(-hours));
  const jointDown=eyeJointDown(pairs,hours);
  const evidence=jointDown===null?{}:{jointDown};
  return correlation===null?{hours,status:"ZERO_VARIANCE",samples:hours,correlation:null,...evidence}
    :{hours,status:"MEASURED",samples:hours,correlation,...evidence};
}
export function buildEyeCrossMarketRelationship(
  left:unknown,right:unknown,base:string,peer:string,now:number
):EyeCrossMarketRelationship{
  const fail=()=>emptyEyeCrossMarketRelationship(base,peer);
  if(!ID.test(base)||!ID.test(peer)||base===peer||!Number.isSafeInteger(now)||now<=0)return fail();
  const A=parseCloses(left,now),B=parseCloses(right,now);
  if(!A||!B)return fail();
  const mapB=new Map<number,Close>(B.map(b=>[b.t,b]));
  const aligned=A.filter(a=>mapB.has(a.t)).map(a=>[a,mapB.get(a.t)!] as const);
  const last=aligned.at(-1);
  if(!last||now-last[0].T>2*HOUR||last[0].T!==last[1].T)return fail();
  const contiguous=[last];
  for(let i=aligned.length-2;i>=0&&contiguous.length<169;i--){
    if(contiguous.at(-1)![0].t-aligned[i]![0].t!==HOUR)break;
    contiguous.push(aligned[i]!);
  }
  contiguous.reverse();
  const pairs:[number,number][]=[];
  for(let i=1;i<contiguous.length;i++){
    const prev=contiguous[i-1]!,cur=contiguous[i]!;
    const retA=logReturn(cur[0].c,prev[0].c),retB=logReturn(cur[1].c,prev[1].c);
    if(!Number.isFinite(retA)||!Number.isFinite(retB))return fail();
    pairs.push([retA,retB]);
  }
  // Same 48 base returns for each predeclared offset, using only already closed observations.
  // No optimization over lags and no selection of a "winning" predictor.
  const lagTail=pairs.slice(-50);
  const lagResearch:EyeHourlyLagResearch|undefined=lagTail.length===50?{
    method:"FIXED_48_BASE_RETURNS_PEER_OFFSET_NOT_CAUSAL",
    points:([-1,0,1] as const).map(lagHours=>({lagHours,samples:48 as const,
      correlation:pearson(lagTail.slice(1,49).map((p,i)=>[p[0],lagTail[i+1+lagHours]![1]] as [number,number]))}))
  }:undefined;
  const recent24h=windowFor(pairs,24);
  const previous=windowFor(pairs.length>=48?pairs.slice(-48,-24):[],24);
  const sevenDays=windowFor(pairs,168);
  const difference24h=recent24h.correlation!==null&&previous.correlation!==null
    ?recent24h.correlation-previous.correlation:null;
  const status=recent24h.status!=="INSUFFICIENT_HISTORY"
    ?previous.status!=="INSUFFICIENT_HISTORY"?"OBSERVED":"PARTIAL"
    :"UNAVAILABLE";
  if(status==="UNAVAILABLE")return fail();
  return {source:"Hyperliquid",instrumentType:"PERPETUAL",base,peer,status,
    observedAt:now,lastAlignedCloseAt:last[0].T,
    windows:{recent24h,previous24h:previous,sevenDays},difference24h,methodology:METHOD,
    ...(lagResearch?{lagResearch}:{})};
}
/** Strict read-only API boundary and freshness validation for the UI. */
export function verifyEyeCrossMarketRelationship(
  raw:unknown,base:string,peer:string,now:number
):EyeCrossMarketRelationship|null{
  const x=obj(raw);
  if(!Number.isSafeInteger(now)||now<=0||!ID.test(base)||!ID.test(peer))return null;
  if(x["source"]!=="Hyperliquid"||x["instrumentType"]!=="PERPETUAL"||
    x["base"]!==base||x["peer"]!==peer||base===peer||x["methodology"]!==METHOD||
    !["OBSERVED","PARTIAL","UNAVAILABLE"].includes(String(x["status"])))return null;
  const windows=obj(x["windows"]);
  for(const [id,hours] of Object.entries(req) as [EyeRelationWindowId,24|168][]){
    const w=obj(windows[id]),samples=w["samples"];
    if(w["hours"]!==hours||
      !["MEASURED","INSUFFICIENT_HISTORY","ZERO_VARIANCE"].includes(String(w["status"]))||
      typeof samples!=="number"||!Number.isSafeInteger(samples)||samples<0||
      samples>hours)return null;
    const measured=w["status"]==="MEASURED",corr=w["correlation"];
    if(measured&&(samples!==hours||typeof corr!=="number"||
      !Number.isFinite(corr)||Math.abs(corr)>1))return null;
    if(!measured&&w["correlation"]!==null)return null;
    if(w["status"]==="ZERO_VARIANCE"&&w["samples"]!==hours)return null;
    if(w["status"]==="INSUFFICIENT_HISTORY"&&w["samples"]===hours)return null;
    if(!validEyeJointDown(w["jointDown"],hours,samples===hours&&w["status"]!=="INSUFFICIENT_HISTORY"))return null;
  }
  const a=obj(windows["recent24h"]),p=obj(windows["previous24h"]),s=obj(windows["sevenDays"]);
  if(s["status"]!=="INSUFFICIENT_HISTORY"&&(a["status"]==="INSUFFICIENT_HISTORY"||
     p["status"]==="INSUFFICIENT_HISTORY"))return null;
  // All three windows describe the same contiguous paired-return suffix.
  // The previous 24h window is admitted only with two complete 24h windows.
  const total=Number(s["samples"]);
  if(a["samples"]!==Math.min(total,24)||p["samples"]!==(total>=48?24:0))return null;
  const lag=x["lagResearch"];
  if(lag!==undefined){
    const research=obj(lag),points=research["points"];
    if(research["method"]!=="FIXED_48_BASE_RETURNS_PEER_OFFSET_NOT_CAUSAL"||!Array.isArray(points)||points.length!==3||Number(s["samples"])<50||x["status"]==="UNAVAILABLE")return null;
    for(const [i,offset] of [-1,0,1].entries()){
      const point=obj(points[i]),r=point["correlation"];
      if(point["lagHours"]!==offset||point["samples"]!==48||!(r===null||typeof r==="number"&&Number.isFinite(r)&&Math.abs(r)<=1))return null;
    }
  }
  if(x["status"]==="UNAVAILABLE")return x["observedAt"]===0&&
    x["lastAlignedCloseAt"]===null&&x["difference24h"]===null&&x["sourceReceipt"]===undefined&&
    [a,p,s].every(w=>w["status"]==="INSUFFICIENT_HISTORY"&&w["samples"]===0)
    ?raw as EyeCrossMarketRelationship:null;
  if(x["status"]==="OBSERVED"&&(a["status"]==="INSUFFICIENT_HISTORY"||
    p["status"]==="INSUFFICIENT_HISTORY"))return null;
  if(x["status"]==="PARTIAL"&&(a["status"]==="INSUFFICIENT_HISTORY"||
    p["status"]!=="INSUFFICIENT_HISTORY"))return null;
  const stamp=x["observedAt"],last=x["lastAlignedCloseAt"];
  if(typeof stamp!=="number"||!Number.isSafeInteger(stamp)||now-stamp>180000||
    stamp>now+60000||typeof last!=="number"||!Number.isSafeInteger(last)||
    now-last>2*HOUR||last>=now||last>=stamp||(last+1)%HOUR!==0)return null;
  if(x["sourceReceipt"]!==undefined){
    const receipt=obj(x["sourceReceipt"]),cutoff=receipt["cutoff"],left=obj(receipt["base"]),right=obj(receipt["peer"]);
    const sha=(v:unknown)=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
    if(receipt["schema"]!=="EYE_PAIR_SOURCE_RECEIPT_V1"||receipt["source"]!=="Hyperliquid/candleSnapshot"||
      typeof cutoff!=="number"||!Number.isSafeInteger(cutoff)||cutoff<=0||last>=cutoff||cutoff-last>2*HOUR||
      receipt["lastAlignedCloseAt"]!==last||receipt["pairedReturns"]!==total||receipt["rightsStatus"]!=="UNREVIEWED"||receipt["providerAttested"]!==false||!sha(receipt["resultSha256"])||!sha(receipt["receiptSha256"]))return null;
    for(const [row,symbol] of [[left,base],[right,peer]] as const){
      const received=row["receivedAt"];
      if(row["symbol"]!==symbol||typeof received!=="number"||!Number.isSafeInteger(received)||received<cutoff||received-cutoff>6500||!sha(row["decodedTextSha256"]))return null;
    }
    if(stamp!==Math.max(Number(left["receivedAt"]),Number(right["receivedAt"])))return null;
  }
  const delta=x["difference24h"];
  if(a["correlation"]!==null&&p["correlation"]!==null){
    if(typeof delta!=="number"||!Number.isFinite(delta)||
      Math.abs(delta-Number(a["correlation"])+Number(p["correlation"]))>1e-8)return null;
  }else if(delta!==null)return null;
  return raw as EyeCrossMarketRelationship;
}
