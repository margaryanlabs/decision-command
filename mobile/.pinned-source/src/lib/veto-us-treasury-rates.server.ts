import "@tanstack/react-start/server-only";
import {summarizeTreasuryRates,type TreasuryRatesResult} from "../domain/veto-us-treasury-rates";

type RatesResponse={ok:true;rates:TreasuryRatesResult}|{ok:false;code:string};
const cache=new Map<number,{expires:number;value:TreasuryRatesResult}>();
const MAX_BYTES=95_000;
const SOURCE="https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/";
const query=(year:number)=>SOURCE+year+"/all?"+new URLSearchParams({
  type:"daily_treasury_yield_curve",field_tdr_date_value:String(year),_format:"csv",
});
async function fetchText(url:string,fetcher:typeof fetch):Promise<string>{
  const response=await fetcher(url,{headers:{Accept:"text/csv"},redirect:"error",
    signal:AbortSignal.timeout(10_000)});
  if(!response.ok)throw Error(response.status===429?"TREASURY_RATE_LIMIT":"TREASURY_SOURCE_UNAVAILABLE");
  if(!response.body||Number(response.headers.get("content-length"))>MAX_BYTES)
    throw Error("TREASURY_SOURCE_UNAVAILABLE");
  const reader=response.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
  let total=0,text="";
  try {
    while(true){
      const next=await reader.read();
      if(next.done)break;
      total+=next.value.byteLength;
      if(total>MAX_BYTES)throw Error("TREASURY_SOURCE_UNAVAILABLE");
      text+=decoder.decode(next.value,{stream:true});
    }
    return text+decoder.decode();
  }finally{
    await reader.cancel().catch(()=>undefined);
    reader.releaseLock();
  }
}
export async function treasuryRateResearch(
  yearInput:string,fetcher:typeof fetch=fetch,now:number=Date.now(),
):Promise<RatesResponse>{
  const currentYear=new Date(now).getUTCFullYear();
  if(!/^\d{4}$/.test(yearInput))return {ok:false,code:"TREASURY_INVALID_YEAR"};
  const year=Number(yearInput);
  if(year<1990||year>currentYear)return {ok:false,code:"TREASURY_INVALID_YEAR"};
  const existing=cache.get(year);
  if(existing&&existing.expires>now)return {ok:true,rates:existing.value};
  try {
    const csv=await fetchText(query(year),fetcher);
    const data=summarizeTreasuryRates(csv,year,now);
    if(cache.size>12)cache.clear();
    cache.set(year,{value:data,expires:Date.now()+(year===currentYear?90*60_000:24*60*60_000)});
    return {ok:true,rates:data};
  }catch(error){
    const code=error instanceof Error?error.message:"";
    const allowed=new Set(["TREASURY_RATE_LIMIT","TREASURY_SCHEMA_MISMATCH",
      "TREASURY_INSUFFICIENT_HISTORY","TREASURY_MISSING_BENCHMARKS"]);
    return {ok:false,code:allowed.has(code)?code:"TREASURY_SOURCE_UNAVAILABLE"};
  }
}
