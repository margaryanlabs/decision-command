import "@tanstack/react-start/server-only";
import type { ResearchInstrument } from "../domain/veto-global-instrument-registry";
import { analyzeMultiAssetSeries, type ResearchInterval, type ResearchSeries } from "../domain/veto-multi-asset-research";
import { parsePublicSpotCandles, parsePublicSpotUniverse, PUBLIC_SPOT_INTERVAL_MINUTES,
  type PublicSpotPair, type PublicSpotVenue } from "../domain/veto-public-venue-candles";

const seriesCache = new Map<string,{until:number;series:ResearchSeries}>();
const inventoryCache = new Map<PublicSpotVenue,{until:number;observedAt:string;pairs:PublicSpotPair[]}>();
const VENUES = new Set(["kraken","coinbase"]);
const INTERVALS = new Set(["1day","1h","4h"]);
const SYMBOL = /^[A-Z0-9]{2,20}$/;
const VENUE_ROOT = {
  kraken: "https://api.kraken.com/0/public/",
  coinbase: "https://api.exchange.coinbase.com/",
};
export type PublicSpotResult =
  {ok:true;series:ResearchSeries;readout:ReturnType<typeof analyzeMultiAssetSeries>}|
  {ok:false;code:string};
export type PublicSpotUniverseResult =
  {ok:true;venue:PublicSpotVenue;symbols:string[];observedAt:string}|
  {ok:false;code:string};

async function fetchPublicJson(url:string, fetcher:typeof fetch, maxBytes:number):Promise<unknown> {
  const response=await fetcher(url,{
    headers:{Accept:"application/json"},
    redirect:"error",signal:AbortSignal.timeout(9_000),
  });
  if (!response.ok) throw Error(response.status===429?"VENUE_RATE_LIMIT":"VENUE_SOURCE_UNAVAILABLE");
  if (!response.body || Number(response.headers.get("content-length"))>maxBytes)
    throw Error("VENUE_SOURCE_UNAVAILABLE");
  const reader=response.body.getReader(), decoder=new TextDecoder("utf-8",{fatal:true});
  let total=0,content="";
  try {
    while(true) {
      const chunk=await reader.read();
      if (chunk.done) break;
      total+=chunk.value.byteLength;
      if(total>maxBytes) throw Error("VENUE_SOURCE_UNAVAILABLE");
      content+=decoder.decode(chunk.value,{stream:true});
    }
    content+=decoder.decode();
  } finally {
    await reader.cancel().catch(()=>undefined);
    reader.releaseLock();
  }
  try {return JSON.parse(content) as unknown;}catch{throw Error("VENUE_SOURCE_UNAVAILABLE");}
}
async function pairsForVenue(venue:PublicSpotVenue, fetcher:typeof fetch) {
  const now=Date.now(),cached=inventoryCache.get(venue);
  if (cached && cached.until>now) return cached;
  const url=venue==="kraken"?VENUE_ROOT.kraken+"AssetPairs":VENUE_ROOT.coinbase+"products";
  const payload=await fetchPublicJson(url,fetcher,2_500_000);
  const pairs=parsePublicSpotUniverse(payload,venue);
  if (pairs.length===0) throw Error("VENUE_DIRECTORY_UNAVAILABLE");
  const snapshot={until:Date.now()+15*60_000,pairs,observedAt:new Date().toISOString()};
  inventoryCache.set(venue,snapshot);
  return snapshot;
}
export async function publicSpotUniverse(
  venueInput:string,fetcher:typeof fetch=fetch,
):Promise<PublicSpotUniverseResult> {
  if (!VENUES.has(venueInput)) return {ok:false,code:"UNSUPPORTED_SPOT_VENUE"};
  const venue=venueInput as PublicSpotVenue;
  try {
    const {pairs,observedAt}=await pairsForVenue(venue,fetcher);
    return {ok:true,venue,symbols:pairs.map(pair=>pair.symbol),observedAt};
  }catch(error) {
    const code=error instanceof Error&&error.message==="VENUE_RATE_LIMIT"?"VENUE_RATE_LIMIT":"VENUE_DIRECTORY_UNAVAILABLE";
    return {ok:false,code};
  }
}
export async function publicSpotResearch(
  symbolInput:string,intervalInput:string,venueInput:string,
  fetcher:typeof fetch=fetch,
):Promise<PublicSpotResult>{
  if (!SYMBOL.test(symbolInput)||!INTERVALS.has(intervalInput)||!VENUES.has(venueInput))
    return {ok:false,code:"UNSUPPORTED_PUBLIC_SPOT_PAIR"};
  const interval=intervalInput as ResearchInterval;
  const venue=venueInput as PublicSpotVenue;
  const key=[venue,symbolInput,interval].join(":");
  const prior=seriesCache.get(key), now=Date.now();
  if (prior && prior.until>now)
    return {ok:true,series:prior.series,readout:analyzeMultiAssetSeries(prior.series)};
  try {
    const pair=(await pairsForVenue(venue,fetcher)).pairs.find(entry=>entry.symbol===symbolInput);
    if (!pair) return {ok:false,code:"VENUE_PAIR_NOT_LISTED"};
    const minutes=PUBLIC_SPOT_INTERVAL_MINUTES[interval];
    const url=venue==="kraken"
      ? VENUE_ROOT.kraken+"OHLC?"+new URLSearchParams({pair:pair.pairId,interval:String(minutes)})
      : VENUE_ROOT.coinbase+"products/"+encodeURIComponent(pair.pairId)+"/candles?"+
        new URLSearchParams({granularity:String(interval==="4h"?3600:minutes*60)});
    const payload=await fetchPublicJson(url,fetcher,400_000);
    const points=parsePublicSpotCandles(payload,pair,interval,Date.now());
    const instrument:ResearchInstrument={
      id:"spot:"+venue+":"+pair.pairId,symbol:pair.symbol,kind:"crypto_spot",
      venue:venue==="kraken"?"Kraken Spot":"Coinbase Exchange Spot",
      currency:"USD",timezone:"UTC",baseCurrency:pair.symbol,mic:null,
      issuerCountry:null,sector:null,underlying:null,twelveSymbol:null,twelveMic:null,
    };
    const series:ResearchSeries={
      symbol:pair.symbol,instrument,providerSymbol:pair.pairId,assetClass:"crypto",
      interval,adjustment:"none",kind:"OHLC",
      source:venue==="kraken"?"KRAKEN_PUBLIC":"COINBASE_PUBLIC",
      sourceUrl:venue==="kraken"
        ?"https://docs.kraken.com/api/docs/rest-api/get-ohlc-data"
        :"https://docs.cdp.coinbase.com/exchange/reference/exchangerestapi_getproductcandles",
      points,retrievedAt:new Date().toISOString(),providerTimezone:"UTC",
      disclosure:"Observed, completed USD spot candles from "+instrument.venue+
        ". Free public endpoint; not derivatives, execution prices, a consolidated market or a grant of unlimited data redistribution rights.",
    };
    const readout=analyzeMultiAssetSeries(series);
    if(seriesCache.size>200)seriesCache.clear();
    seriesCache.set(key,{until:Date.now()+45_000,series});
    return {ok:true,series,readout};
  }catch(error){
    const code=error instanceof Error?error.message:"";
    const allowed=new Set(["VENUE_RATE_LIMIT","VENUE_PAIR_MISMATCH","VENUE_PAIR_NOT_LISTED",
      "VENUE_HISTORY_INSUFFICIENT","VENUE_HISTORY_STALE","VENUE_DIRECTORY_UNAVAILABLE"]);
    return {ok:false,code:allowed.has(code)?code:"VENUE_SOURCE_UNAVAILABLE"};
  }
}
