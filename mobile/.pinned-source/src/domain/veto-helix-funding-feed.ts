/**
 * VETO HELIX — public, SETTLED Binance USDⓈ-M funding-rate reader.
 *
 * This endpoint has no exchange credentials, does not access an account and
 * never infers user funding cashflows. The historical funding time, rate and
 * mark price are facts from a PUBLIC market-data service. Any future Paper
 * cashflow will be a separately audited MODEL on a simulated position.
 *
 * DO NOT conflate premiumIndex.lastFundingRate with a finalized settlement.
 * The official funding-history API allows millisecond timestamps that are
 * not necessarily exactly aligned to an 8h boundary.
 */
export type HelixFundingSymbol="BTC"|"ETH"|"SOL";
export type HelixSettledFundingObservation={
  eventId:string;
  source:"BINANCE_USDM_PUBLIC_FUNDING_HISTORY";
  symbol:HelixFundingSymbol;
  fundingTime:number;
  fundingRate:number;
  markPrice:number;
  sourceObservedAt:number;
  rateType:"Regular";
  sourceIndependentlyAttested:false;
  actualAccountCashflow:false;
};
export type HelixFundingHistoryResult={
  symbol:HelixFundingSymbol;
  observedAt:number;
  settled:readonly HelixSettledFundingObservation[];
  source:"BINANCE_USDM_PUBLIC_FUNDING_HISTORY";
  // Page under provider limit; NOT proof of a complete funding timeline.
  pageExhaustedWithoutTruncation:true;
  settlementScheduleVerified:false;
  actualAccountCashflow:false;
};
export class HelixFundingFeedError extends Error{
  readonly code:string;
  constructor(code:string){super(code);this.name="HelixFundingFeedError";this.code=code;}
}
const DAY=86_400_000;
const MATURITY_LAG_MS=60_000;
const MAX_BACKFILL_MS=7*DAY;
const MAX_PAGE=100;
const asFinite=(x:unknown):number|null=>{
  if(typeof x!=="string"&&typeof x!=="number")return null;
  if(typeof x==="string"&&x["trim"]()==="")return null;
  const value=Number(x);return Number.isFinite(value)?value:null;
};
const validClock=(x:unknown):x is number=>
  typeof x==="number"&&Number.isSafeInteger(x)&&x>0;
type Fetcher=(url:string,init?:RequestInit)=>Promise<Response>;
export async function captureHelixSettledFunding(
  symbol:HelixFundingSymbol,
  sinceExclusive:number,
  clock:()=>number=()=>Date.now(),
  fetcher:Fetcher=fetch,
):Promise<HelixFundingHistoryResult>{
  const now=clock();
  if(!["BTC","ETH","SOL"].includes(symbol)||!validClock(now)||
    !Number.isSafeInteger(sinceExclusive)||sinceExclusive<=0||
    sinceExclusive>now||now-sinceExclusive>MAX_BACKFILL_MS)
    throw new HelixFundingFeedError("INVALID_FUNDING_WINDOW");
  const to=now-MATURITY_LAG_MS;
  const empty:HelixFundingHistoryResult={
    symbol,observedAt:now,settled:[],
    source:"BINANCE_USDM_PUBLIC_FUNDING_HISTORY",
    pageExhaustedWithoutTruncation:true,settlementScheduleVerified:false,
    actualAccountCashflow:false,
  };
  if(to<=sinceExclusive)return empty;
  const request=new URL("https://fapi.binance.com/fapi/v1/fundingRate");
  request.searchParams.set("symbol",symbol+"USDT");
  request.searchParams.set("startTime",String(sinceExclusive+1));
  request.searchParams.set("endTime",String(to));
  request.searchParams.set("limit",String(MAX_PAGE));
  let response:Response;
  try{
    response=await fetcher(request.href,{
      method:"GET",
      headers:{"Accept":"application/json","Cache-Control":"no-cache"},
      cache:"no-store",signal:AbortSignal.timeout(6500),
    });
  }catch{
    throw new HelixFundingFeedError("PUBLIC_FUNDING_NETWORK_UNAVAILABLE");
  }
  if(!response.ok)
    throw new HelixFundingFeedError("PUBLIC_FUNDING_HTTP_"+response.status);
  const age=response.headers.get("age");
  if(age!==null){
    const ageSeconds=Number(age);
    if(!Number.isFinite(ageSeconds)||ageSeconds<0||ageSeconds>60)
      throw new HelixFundingFeedError("PUBLIC_FUNDING_CACHE_UNTRUSTED");
  }
  let raw:unknown;
  try{raw=await response.json();}
  catch{throw new HelixFundingFeedError("PUBLIC_FUNDING_INVALID_JSON");}
  const seenAt=clock();
  if(!validClock(seenAt)||seenAt<now||seenAt-now>20_000)
    throw new HelixFundingFeedError("PUBLIC_FUNDING_CAPTURE_TOO_SLOW");
  if(!Array.isArray(raw)||raw.length>MAX_PAGE)
    throw new HelixFundingFeedError("PUBLIC_FUNDING_HISTORY_SHAPE_INVALID");
  // The endpoint's ascending, limited page is not proof of full coverage
  // when exactly the page limit was returned; require an audited paginator.
  if(raw.length===MAX_PAGE)
    throw new HelixFundingFeedError("PUBLIC_FUNDING_HISTORY_PAGINATION_REQUIRED");
  const settled:HelixSettledFundingObservation[]=[];
  let previous=sinceExclusive;
  for(const row of raw){
    if(!row||typeof row!=="object"||Array.isArray(row))
      throw new HelixFundingFeedError("PUBLIC_FUNDING_ROW_INVALID");
    const x=row as Record<string,unknown>;
    const fundingTime=x["fundingTime"];
    const rate=asFinite(x["fundingRate"]);
    const mark=asFinite(x["markPrice"]);
    if(x["symbol"]!==symbol+"USDT"||
      !validClock(fundingTime)||fundingTime<=previous||fundingTime>to||
      rate===null||Math.abs(rate)>0.01||mark===null||mark<=0||
      x["rateType"]!=="Regular")
      throw new HelixFundingFeedError("PUBLIC_FUNDING_ROW_INVALID");
    settled.push({
      eventId:"helix_funding_"+symbol+"_"+fundingTime,
      source:"BINANCE_USDM_PUBLIC_FUNDING_HISTORY",
      symbol,fundingTime,fundingRate:rate,markPrice:mark,
      sourceObservedAt:seenAt,rateType:"Regular",
      sourceIndependentlyAttested:false,actualAccountCashflow:false,
    });
    previous=fundingTime;
  }
  return {...empty,observedAt:seenAt,settled};
}
