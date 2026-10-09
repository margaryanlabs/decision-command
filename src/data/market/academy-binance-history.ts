/**
 * Public, unauthenticated Binance USDⓈ-M perpetual 1h trade-candle history.
 * Read-only education service. This NEVER signs requests, submits orders, or
 * calls wallet/private exchange endpoints. CORS/geo/429 are surfaced as errors.
 * 4,320 hours ~= 180 days; five sequential requests of at most 1,000 each.
 *
 * https://developers.binance.com/docs/derivatives/usds-margined-futures/market-data/rest-api/Kline-Candlestick-Data
 */
import {
  EDUCATION_HOUR_MS,EDUCATION_VENUE_COINS,MarketHistoryError,
  normalizePublicVenueCandles,
  type AcademyVenueCoin,type EducationalCandle,type VenueResearchSeries
} from "../../domain/education/market-history-normalization.ts";

const BASE="https://fapi.binance.com/fapi/v1/klines";
export const LONG_HISTORY_HOURS=4320;
export const BINANCE_KLINE_PAGE_SIZE=1000;
type BinanceRow=readonly unknown[];
function parseRow(row:unknown):EducationalCandle {
  if(!Array.isArray(row)||row.length<9)throw new MarketHistoryError("Malformed Binance candlestick tuple");
  const at=(i:number)=>Number(row[i]);
  const numbers=[at(0),at(1),at(2),at(3),at(4),at(5),at(6),at(8)];
  if(numbers.some(x=>!Number.isFinite(x)))throw new MarketHistoryError("Nonfinite Binance candle data");
  return {openTime:numbers[0]!,open:numbers[1]!,high:numbers[2]!,low:numbers[3]!,
    close:numbers[4]!,volume:numbers[5]!,closeTime:numbers[6]!,trades:numbers[7]!};
}
export function parseBinanceKlinePage(raw:unknown):EducationalCandle[]{
  if(!Array.isArray(raw)||raw.length>BINANCE_KLINE_PAGE_SIZE)
    throw new MarketHistoryError("Unexpected Binance page size");
  return raw.map(parseRow);
}
export function planBinanceHourlyRequests(now:number,coin:AcademyVenueCoin){
  if(!EDUCATION_VENUE_COINS.includes(coin)||!Number.isFinite(now)||now<LONG_HISTORY_HOURS*EDUCATION_HOUR_MS)
    throw new MarketHistoryError("Invalid historical request");
  // Do not request a candle until at least 5 s after its scheduled close.
  const endExclusive=Math.floor((now-5000)/EDUCATION_HOUR_MS)*EDUCATION_HOUR_MS;
  const start=endExclusive-LONG_HISTORY_HOURS*EDUCATION_HOUR_MS;
  const requests:{coin:AcademyVenueCoin;start:number;count:number;url:string}[]=[];
  let remaining=LONG_HISTORY_HOURS;
  for(let cursor=start;remaining>0;){
    const count=Math.min(remaining,BINANCE_KLINE_PAGE_SIZE);
    const params=new URLSearchParams({
      symbol:coin+"USDT",interval:"1h",startTime:String(cursor),endTime:String(endExclusive-1),limit:String(count)
    });
    requests.push({coin,start:cursor,count,url:BASE+"?"+params});
    cursor+=count*EDUCATION_HOUR_MS;
    remaining-=count;
  }
  return {endExclusive,start,requests};
}
export async function fetchBinanceAcademyHistory(
  coin:AcademyVenueCoin,
  signal?:AbortSignal,
  now=Date.now(),
):Promise<VenueResearchSeries>{
  const plan=planBinanceHourlyRequests(now,coin);
  const candles:EducationalCandle[]=[];
  for(const page of plan.requests){
    if(signal?.aborted)throw new MarketHistoryError("History load cancelled");
    // Abort expensive/rate-limited historical requests instead of waiting forever.
    const timeout=new AbortController();
    const timeoutId=setTimeout(()=>timeout.abort(),15_000);
    const onAbort=()=>timeout.abort();
    signal?.addEventListener("abort",onAbort,{once:true});
    try{
      const response=await fetch(page.url,{method:"GET",headers:{Accept:"application/json"},signal:timeout.signal});
      if(!response.ok)throw new MarketHistoryError("Binance public candles HTTP "+response.status);
      const rows=parseBinanceKlinePage(await response.json());
      // No partial, missing or silently re-ordered pages. Fail instead of claiming continuity.
      if(rows.length!==page.count||rows[0]?.openTime!==page.start)
        throw new MarketHistoryError("Missing or incomplete Binance historical page");
      for(let i=0;i<rows.length;i++){
        if(rows[i]!.openTime!==page.start+i*EDUCATION_HOUR_MS)
          throw new MarketHistoryError("Out-of-order, duplicate or missing Binance bar");
      }
      candles.push(...rows);
    }catch(error){
      if(error instanceof MarketHistoryError)throw error;
      throw new MarketHistoryError(signal?.aborted?"History load cancelled":"Binance public history unavailable (network, CORS, region or timeout)");
    }finally{
      clearTimeout(timeoutId);
      signal?.removeEventListener("abort",onAbort);
    }
  }
  if(candles.length!==LONG_HISTORY_HOURS)
    throw new MarketHistoryError("Incomplete long historical response");
  return normalizePublicVenueCandles(candles,coin,now,"Binance USDⓈ-M");
}
