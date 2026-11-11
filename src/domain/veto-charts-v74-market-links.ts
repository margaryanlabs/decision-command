/**
 * VETO Charts V74 — a watchlist entry is a navigation preference, not proof
 * that an exchange still lists that instrument.
 *
 * Do not replace a verified exchange identity with a user-controlled URL.
 */
import {isChartMarketCoin,resolveVerifiedSelectedMarket,type VetoMarket}
  from "./veto-market-catalog.ts";
import {AUTO_CHART_INTERVALS,type AutoChartInterval} from "./auto-chart-analysis.ts";

const SAVED_MARKET_PATTERN=/^[A-Z0-9._-]{1,24}$/;

/** DB-compatible markets from the V73 email watchlist only. */
export function chartLinkForSavedMarket(symbol:string):string|null{
  return SAVED_MARKET_PATTERN.test(symbol)&&isChartMarketCoin(symbol)
    ? "/veto-charts?market="+encodeURIComponent(symbol) : null;
}

const validInterval=(value:string):value is AutoChartInterval=>
  Object.prototype.hasOwnProperty.call(AUTO_CHART_INTERVALS,value);
/** A saved local Watch has a verified instrument AND a precise bar interval.
 * Do not infer the timeframe from stale local chart preferences.
 */
export function chartLinkForSavedWatch(symbol:string,interval:string):string|null{
  const base=chartLinkForSavedMarket(symbol);
  return base&&validInterval(interval)?base+"&interval="+encodeURIComponent(interval):null;
}
/** Only an explicit, singular supported timeframe may override local preferences. */
export function readRequestedChartInterval(search:string):AutoChartInterval|null{
  if(typeof search!=="string"||search.length>256)return null;
  const params=new URLSearchParams(search);
  const values=params.getAll("interval");
  if(values.length!==1)return null;
  return validInterval(values[0]??"")?values[0] as AutoChartInterval:null;
}

/** Never accept an ambiguous duplicate market or oversized URL. */
export function readRequestedChartMarket(search:string):string|null{
  if(typeof search!=="string"||search.length>256)return null;
  const params=new URLSearchParams(search);
  const values=params.getAll("market");
  if(values.length!==1)return null;
  const symbol=values[0]??"";
  return SAVED_MARKET_PATTERN.test(symbol)&&isChartMarketCoin(symbol)?symbol:null;
}

/** Market metadata and the correct exchange feed must both be verified. */
export function verifyRequestedChartMarket(
  symbol:string,markets:readonly VetoMarket[],perpOk:boolean,spotOk:boolean,
):string|null{
  if(!SAVED_MARKET_PATTERN.test(symbol))return null;
  return resolveVerifiedSelectedMarket(symbol,markets,perpOk,spotOk)?.coin??null;
}
