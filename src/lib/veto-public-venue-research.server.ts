import "@tanstack/react-start/server-only";
import { ASSETS } from "../domain/asset-catalog";
import type { ResearchInstrument } from "../domain/veto-global-instrument-registry";
import { analyzeMultiAssetSeries, type ResearchInterval, type ResearchSeries } from "../domain/veto-multi-asset-research";
import { parsePublicSpotCandles, PUBLIC_SPOT_INTERVAL_MINUTES, PUBLIC_SPOT_PAIRS,
  type PublicSpotSymbol, type PublicSpotVenue } from "../domain/veto-public-venue-candles";

const cache = new Map<string, { until: number; series: ResearchSeries }>();
const MAX_BYTES = 350_000;
const VENUES = new Set(["kraken", "coinbase"]);
const INTERVALS = new Set(["1day", "1h", "4h"]);
export type PublicSpotResult = { ok: true; series: ResearchSeries; readout: ReturnType<typeof analyzeMultiAssetSeries> } |
 { ok: false; code: string };

async function fetchPublicJson(url: string, fetcher: typeof fetch): Promise<unknown> {
  const response = await fetcher(url, {
    headers: { Accept: "application/json" },
    redirect: "error", signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw Error(response.status === 429 ? "VENUE_RATE_LIMIT" : "VENUE_SOURCE_UNAVAILABLE");
  if (!response.body || Number(response.headers.get("content-length")) > MAX_BYTES)
    throw Error("VENUE_SOURCE_UNAVAILABLE");
  const reader = response.body.getReader(), decoder = new TextDecoder("utf-8", {fatal:true});
  let total = 0, content = "";
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      total += chunk.value.byteLength;
      if (total > MAX_BYTES) throw Error("VENUE_SOURCE_UNAVAILABLE");
      content += decoder.decode(chunk.value, {stream:true});
    }
    content += decoder.decode();
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  try { return JSON.parse(content) as unknown; }
  catch { throw Error("VENUE_SOURCE_UNAVAILABLE"); }
}
export async function publicSpotResearch(
  symbolInput: string, intervalInput: string, venueInput: string,
  fetcher: typeof fetch = fetch,
): Promise<PublicSpotResult> {
  if (!Object.hasOwn(PUBLIC_SPOT_PAIRS, symbolInput) ||
      !INTERVALS.has(intervalInput) || !VENUES.has(venueInput))
    return { ok:false, code:"UNSUPPORTED_PUBLIC_SPOT_PAIR" };
  const symbol = symbolInput as PublicSpotSymbol;
  const interval = intervalInput as ResearchInterval;
  const venue = venueInput as PublicSpotVenue;
  const key = [venue, symbol, interval].join(":");
  const prior = cache.get(key), now = Date.now();
  if (prior && prior.until > now) return { ok:true, series:prior.series, readout:analyzeMultiAssetSeries(prior.series) };
  const pair = PUBLIC_SPOT_PAIRS[symbol];
  const minutes = PUBLIC_SPOT_INTERVAL_MINUTES[interval];
  const url = venue === "kraken"
    ? "https://api.kraken.com/0/public/OHLC?" + new URLSearchParams({pair:pair.kraken,interval:String(minutes)})
    : "https://api.exchange.coinbase.com/products/" + pair.coinbase + "/candles?" +
      new URLSearchParams({granularity:String(minutes*60)});
  try {
    const payload = await fetchPublicJson(url, fetcher);
    const points = parsePublicSpotCandles(payload, venue, symbol, interval, Date.now());
    const instrument: ResearchInstrument = {
      id: "spot:" + venue + ":" + pair[venue], symbol, kind:"crypto_spot",
      venue:venue === "kraken" ? "Kraken Spot" : "Coinbase Exchange Spot",
      currency:"USD", timezone:"UTC",baseCurrency:symbol,mic:null,
      issuerCountry:null,sector:null,underlying:null,twelveSymbol:null,twelveMic:null,
    };
    const series: ResearchSeries = {
      symbol, instrument, providerSymbol:pair[venue], assetClass:"crypto",
      interval, adjustment:"none", kind:"OHLC",
      source:venue === "kraken" ? "KRAKEN_PUBLIC" : "COINBASE_PUBLIC",
      sourceUrl:venue === "kraken"
        ? "https://docs.kraken.com/api/docs/rest-api/get-ohlc-data"
        : "https://docs.cdp.coinbase.com/exchange/reference/exchangerestapi_getproductcandles",
      points, retrievedAt:new Date().toISOString(), providerTimezone:"UTC",
      disclosure:"Observed, completed USD spot candles from " + instrument.venue +
        ". Free public endpoint; no derivatives, no broker execution, no consolidated best bid or guaranteed redistribution rights.",
    };
    analyzeMultiAssetSeries(series);
    if (cache.size > 80) cache.clear();
    cache.set(key,{until:Date.now()+45_000,series});
    return {ok:true,series,readout:analyzeMultiAssetSeries(series)};
  } catch(error) {
    const code = error instanceof Error ? error.message : "";
    const allowed = new Set(["VENUE_RATE_LIMIT","VENUE_PAIR_MISMATCH","VENUE_HISTORY_INSUFFICIENT","VENUE_HISTORY_STALE"]);
    return {ok:false,code:allowed.has(code)?code:"VENUE_SOURCE_UNAVAILABLE"};
  }
}
