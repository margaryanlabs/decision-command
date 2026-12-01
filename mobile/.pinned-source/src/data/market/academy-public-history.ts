/**
 * Academy is read-only: reuse the PUBLIC candle feed already powering VETO
 * market intelligence. Never import account/order or trading-bot capabilities.
 */
import {fetchCandles} from "./market-intelligence";
import {
  normalizePublicVenueCandles,EDUCATION_VENUE_COINS,
  type AcademyVenueCoin,type VenueResearchSeries,
} from "@/domain/education/market-history-normalization";

export async function fetchAcademyPublicHistory(coin:AcademyVenueCoin):Promise<VenueResearchSeries>{
  if(!EDUCATION_VENUE_COINS.includes(coin))throw new Error("Unsupported education instrument");
  // 500 public hourly PERPETUAL candles, last unfinished bar discarded.
  // No secrets or trading permission are used by this existing public provider.
  const candles=await fetchCandles(coin,"1h",500);
  return normalizePublicVenueCandles(candles,coin,Date.now());
}
