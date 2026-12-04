/**
 * Research-only market-history ingress: normalizes publicly published exchange
 * candles. No auth, orders, portfolio data, backtesting authority or signals.
 */
import type {CsvSeries} from "./research-lab.ts";
export const EDUCATION_HOUR_MS=3_600_000;
export const EDUCATION_VENUE_COINS=["BTC","ETH","SOL"] as const;
export type AcademyVenueCoin=(typeof EDUCATION_VENUE_COINS)[number];
export type EducationalCandle={
  openTime:number;closeTime:number;open:number;high:number;low:number;
  close:number;volume:number;trades:number;
};
export class MarketHistoryError extends Error {
  constructor(message:string){super(message);this.name="MarketHistoryError";}
}
export type VenueResearchSeries=CsvSeries &{
  kind:"venue";venue:"Hyperliquid"|"Binance USDⓈ-M";instrument:AcademyVenueCoin;
  contract:"perpetual";interval:"1h";fetchedAt:number;
  firstClosedAt:number;lastClosedAt:number;bars:number;
};
export function normalizePublicVenueCandles(
  raw:readonly EducationalCandle[],
  coin:AcademyVenueCoin,
  now:number,
  venue:"Hyperliquid"|"Binance USDⓈ-M"="Hyperliquid",
):VenueResearchSeries {
  if(!EDUCATION_VENUE_COINS.includes(coin))throw new MarketHistoryError("Unsupported instrument");
  if(!Number.isFinite(now)||now<EDUCATION_HOUR_MS)throw new MarketHistoryError("Invalid retrieval clock");
  if(!Array.isArray(raw)||raw.length>5000||raw.length<140)throw new MarketHistoryError("Insufficient or oversized public candle response");
  const completed=raw.filter(row=>Number.isFinite(row?.closeTime)&&row.closeTime<=now-5000);
  if(completed.length<140)throw new MarketHistoryError("Less than 140 completed hourly bars");
  const rows:CsvSeries["rows"]=[];
  let previousOpen:number|null=null;
  for(let i=0;i<completed.length;i++){
    const c=completed[i]!;
    if(![c.openTime,c.closeTime,c.open,c.high,c.low,c.close,c.volume,c.trades].every(Number.isFinite)
      ||c.open<=0||c.high<=0||c.low<=0||c.close<=0||c.volume<0||c.trades<0
      ||c.high<Math.max(c.open,c.close,c.low)||c.low>Math.min(c.open,c.close,c.high))
      throw new MarketHistoryError("Invalid OHLCV at index "+i);
    // Hyperliquid T is inclusive last millisecond of the bar.
    if(c.openTime%EDUCATION_HOUR_MS!==0
      ||Math.abs(c.closeTime-(c.openTime+EDUCATION_HOUR_MS-1))>1)
      throw new MarketHistoryError("Unexpected candle interval at index "+i);
    if(previousOpen!==null&&c.openTime-previousOpen!==EDUCATION_HOUR_MS)
      throw new MarketHistoryError("Missing, duplicated or reordered hourly bar at index "+i);
    rows.push({time:c.closeTime+1,close:c.close});
    previousOpen=c.openTime;
  }
  const lastClosedAt=rows.at(-1)!.time;
  if(now-lastClosedAt>EDUCATION_HOUR_MS*3)
    throw new MarketHistoryError("Market history is stale (last close older than 3 hours)");
  return {
    kind:"venue",rows,label:`${venue==="Hyperliquid"?"HYPERLIQUID":"BINANCE USDⓈ-M"} · ${coin} PERPETUAL · 1H · PUBLIC READ ONLY`,
    venue,instrument:coin,contract:"perpetual",interval:"1h",
    fetchedAt:now,firstClosedAt:rows[0]!.time,lastClosedAt,bars:rows.length,
  };
}
