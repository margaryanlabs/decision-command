import {createHash} from "node:crypto";
import {eyeMarketNameSafe,realizedHourlyVol24h,type EyeVolatilityReceipt} from "./eye-lite-market.ts";
const H=3600000;
const hash=(s:string)=>createHash("sha256").update(s,"utf8").digest("hex");
/** Closed-candle evidence from the existing request. Not provider attestation. */
export function buildEyeVolatilityReceipt(text:string,symbol:string,requestedAt:number,receivedAt:number):EyeVolatilityReceipt|null{
 if(!eyeMarketNameSafe(symbol)||typeof text!=="string"||text.length>2500000||!Number.isSafeInteger(requestedAt)||requestedAt<=0||!Number.isSafeInteger(receivedAt)||receivedAt<requestedAt||receivedAt-requestedAt>6500)return null;
 try{
  const raw:unknown=JSON.parse(text);
  if(!Array.isArray(raw)||raw.length<25||raw.length>64)return null;
  const seen=new Set<number>(),bars:{t:number;T:number;c:number}[]=[];
  for(const x of raw){
   if(!x||typeof x!=="object"||Array.isArray(x)||!Number.isSafeInteger(x.t)||!Number.isSafeInteger(x.T)||x.t%H!==0||x.T-x.t!==H-1||x.t<requestedAt-32*H||x.t>requestedAt||seen.has(x.t)||(x.s!==undefined&&x.s!==symbol)||(x.i!==undefined&&x.i!=="1h"))return null;
   const c=typeof x.c==="number"||typeof x.c==="string"&&x.c.trim()!==""?Number(x.c):NaN;
   if(!Number.isFinite(c)||c<=0)return null;
   seen.add(x.t);if(x.T<requestedAt)bars.push({t:x.t,T:x.T,c});
  }
  bars.sort((a,b)=>a.t-b.t);const window=bars.slice(-25),first=window[0],last=window.at(-1);
  if(window.length!==25||!first||!last||requestedAt-last.T>2*H||window.some((v,i)=>i>0&&v.t-window[i-1]!.t!==H))return null;
  const value=realizedHourlyVol24h(window,requestedAt);if(value===null)return null;
  const body={schema:"EYE_VOLATILITY_RECEIPT_V1" as const,source:"Hyperliquid/candleSnapshot" as const,symbol,requestedAt,receivedAt,firstCloseAt:first.T,lastCloseAt:last.T,returnCount:24 as const,value,decodedTextSha256:hash(text),windowSha256:hash(JSON.stringify(window.map(v=>[v.t,v.T,v.c]))),rightsStatus:"UNREVIEWED" as const,providerAttested:false as const};
  return {...body,receiptSha256:hash(JSON.stringify(body))};
 }catch{return null;}
}
