/**
 * V114 / historical Hyperliquid hourly funding SOURCE, not wallet payments.
 * Public info endpoint, never keys or signing.
 * The response is rate history; simulated account funding remains an estimate
 * because historic oracle prices and continuous position changes aren't present.
 */
export type HistoricalFundingRate={time:number;rate:number};
const API="https://api.hyperliquid.xyz/info";
const HOUR=3_600_000;
const DAY=86_400_000;
const ALLOWED=new Set(["BTC","ETH","SOL"]);
export async function fetchHyperliquidFundingHistory(
 coin:string,from:number,to:number,signal?:AbortSignal,
):Promise<HistoricalFundingRate[]>{
 if(!ALLOWED.has(coin)||!Number.isSafeInteger(from)||!Number.isSafeInteger(to)||
    from<=0||to<=from||to-from>45*DAY||to>Date.now()+5000||
    from%HOUR!==0)throw Error("INVALID_FUNDING_REQUEST");
 const result:HistoricalFundingRate[]=[];
 const upper=Math.floor(to/HOUR)*HOUR;
 let cursor=from+HOUR;
 for(let page=0;page<5&&cursor<=upper;page++){
  const reply=await fetch(API,{method:"POST",
   headers:{"Content-Type":"application/json"},
   body:JSON.stringify({type:"fundingHistory",coin,startTime:cursor,endTime:upper}),
   ...(signal?{signal}:{})});
  if(!reply.ok)throw Error("FUNDING_HTTP_"+reply.status);
  const values:unknown=await reply.json();
  if(!Array.isArray(values)||values.length===0||values.length>500)
   throw Error("FUNDING_HISTORY_UNAVAILABLE");
  let previous=cursor-HOUR;
  for(const row of values){
   if(!row||typeof row!=="object")throw Error("INVALID_FUNDING_SOURCE");
   const x=row as Record<string,unknown>;
   if(x['coin']!==coin||!Number.isSafeInteger(x['time'])||
      typeof x['fundingRate']!=="string"||!x['fundingRate'].trim())
    throw Error("INVALID_FUNDING_SOURCE");
   const at=x['time'] as number;
   const rate=Number(x['fundingRate']);
   if(at<cursor||at>upper||at%HOUR!==0||at<=previous||
     !Number.isFinite(rate)||Math.abs(rate)>0.04)
    throw Error("INVALID_FUNDING_SOURCE");
   // Every eligible hourly event must be accounted for. No interpolation,
   // carry-forward or treating unavailable data as a zero-funding hour.
   if(at!==previous+HOUR)throw Error("FUNDING_SOURCE_GAP");
   result.push({time:at,rate});previous=at;
  }
  cursor=previous+HOUR;
 }
 if(cursor<=upper)throw Error("FUNDING_HISTORY_INCOMPLETE");
 return result;
}
