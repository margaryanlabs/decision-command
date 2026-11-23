import "@tanstack/react-start/server-only";
import { ASSETS, type AssetDefinition } from "../domain/asset-catalog";
import {
  analyzeMultiAssetSeries, ecbCrossRate, isEcbReferencePair,
  type ResearchInterval, type ResearchPoint, type ResearchSeries, type ResearchClass,
} from "../domain/veto-multi-asset-research";

type Fetcher = typeof fetch;
export type MultiAssetResearchResult = {
  ok: true;
  series: ResearchSeries;
  readout: ReturnType<typeof analyzeMultiAssetSeries>;
} | { ok: false; code: string };

const TWELVE_BASE = "https://api.twelvedata.com/time_series";
const ECB_BASE = "https://data-api.ecb.europa.eu/service/data/EXR/";
const TIMEOUT_MS = 9_000;
const CACHE_MS = 3 * 60 * 60 * 1000;
const MAX_BYTES = 650_000;
const APPROVED_CLASSES = new Set<ResearchClass>(["fx","indices","stocks","etfs","commodities"]);
const INTERVALS = new Set<ResearchInterval>(["1day","1h","4h"]);
const INTRADAY_MS: Record<Exclude<ResearchInterval,"1day">,number> = { "1h":3600000,"4h":14400000 };
const cached = new Map<string, { expiresAt: number; result: MultiAssetResearchResult }>();

const positive = (n: unknown): number | null => {
  if (typeof n !== "string" && typeof n !== "number") return null;
  const value = Number(n);
  return Number.isFinite(value) && value > 0 ? value : null;
};
const record = (value: unknown): Record<string,unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string,unknown> : null;
function cleanDate(value: unknown, interval: ResearchInterval): { date:string; timeMs:number } | null {
  if (typeof value !== "string") return null;
  const day = interval === "1day";
  if (day && !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  if (!day && !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value)) return null;
  const normalized = day ? value + "T00:00:00Z" : value.replace(" ","T") + "Z";
  const timeMs = Date.parse(normalized);
  if (!Number.isSafeInteger(timeMs)) return null;
  if (day && new Date(timeMs).toISOString().slice(0,10) !== value) return null;
  return {date: value, timeMs};
}
/** CSV fields may be quoted and contain commas: never use a naive split(","). */
export function parseSdmxRow(line: string): string[] {
  const fields: string[] = [];
  let current = "", quoted = false;
  for (let i=0; i<line.length; i++) {
    const char=line[i]!;
    if (char==='"') {
      if (quoted && line[i+1]==='"') {current+='"';i++;}
      else quoted=!quoted;
    } else if (char==="," && !quoted) { fields.push(current);current=""; }
    else current+=char;
  }
  if (quoted) throw Error("ECB_INVALID_CSV");
  fields.push(current);
  return fields;
}
function parseEcbCsv(csv: string): Map<string, Record<string,number>> {
  const rows = csv.replace(/^\uFEFF/,"").split(/\r?\n/).filter(Boolean);
  if (rows.length > 1800 || rows.length < 2) throw Error("ECB_INVALID_CSV");
  const header = parseSdmxRow(rows[0]!);
  const currencyCol = header.indexOf("CURRENCY"), dateCol = header.indexOf("TIME_PERIOD"), valueCol = header.indexOf("OBS_VALUE");
  if (currencyCol < 0 || dateCol < 0 || valueCol < 0) throw Error("ECB_UNEXPECTED_SCHEMA");
  const result = new Map<string, Record<string,number>>();
  for (const row of rows.slice(1)) {
    const values = parseSdmxRow(row);
    if (values.length !== header.length) throw Error("ECB_INVALID_CSV");
    const currency = values[currencyCol]!, date = values[dateCol]!, value = positive(values[valueCol]);
    if (!/^[A-Z]{3}$/.test(currency) || !cleanDate(date,"1day")) throw Error("ECB_INVALID_SERIES");
    if (value === null) continue; // ECB missing observation is never a synthetic zero.
    const byDate = result.get(date) ?? {};
    if (byDate[currency] !== undefined) throw Error("ECB_DUPLICATE_OBSERVATION");
    byDate[currency] = value;
    result.set(date,byDate);
  }
  return result;
}
async function boundedFetch(url: string, init: RequestInit, fetcher: Fetcher): Promise<Response> {
  const response = await fetcher(url,{...init,signal:AbortSignal.timeout(TIMEOUT_MS),redirect:"error"});
  if (!response.ok) throw Error(response.status===429?"PROVIDER_RATE_LIMIT":"PROVIDER_UNAVAILABLE");
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_BYTES) throw Error("PROVIDER_PAYLOAD_OVERSIZED");
  return response;
}
async function ecbReferenceSeries(symbol:string,fetcher:Fetcher):Promise<ResearchSeries> {
  if (!isEcbReferencePair(symbol)) throw Error("FX_REFERENCE_NOT_SUPPORTED");
  const base=symbol.slice(0,3), quote=symbol.slice(3);
  const required=[...new Set([base,quote].filter(c=>c!=="EUR"))].sort();
  const url=ECB_BASE+"D."+required.join("+")+".EUR.SP00.A?lastNObservations=130&format=csvdata";
  const response=await boundedFetch(url,{headers:{Accept:"text/csv"}},fetcher);
  const raw=await response.text();
  if (raw.length > MAX_BYTES) throw Error("ECB_PAYLOAD_OVERSIZED");
  const byDate=parseEcbCsv(raw);
  const points:ResearchPoint[]=[...byDate.entries()].sort(([a],[b])=>a.localeCompare(b))
    .map(([date,rates])=>({date,timeMs:Date.parse(date+"T00:00:00Z"),
      close:ecbCrossRate(symbol,rates),open:null,high:null,low:null,volume:null}))
    .filter((item):item is ResearchPoint=>item.close!==null&&Number.isFinite(item.close)&&item.close>0)
    .slice(-120);
  if(points.length < 20)throw Error("ECB_SERIES_INCOMPLETE");
  return {
    symbol,providerSymbol:base+"/"+quote,assetClass:"fx",interval:"1day",
    source:"ECB_REFERENCE",kind:"REFERENCE_CLOSE",points,
    sourceUrl:"https://data.ecb.europa.eu/data/datasets/EXR",
    disclosure:"ECB daily euro foreign exchange reference rates; cross-rates calculated by VETO from identical dated observations. Informational reference, not an executable bid/ask or OHLC candle.",
    retrievedAt:new Date().toISOString(),providerTimezone:"Europe/Frankfurt (date only)",
  };
}
function providerSymbol(asset:AssetDefinition):string {
  if (asset.assetClass === "fx" && /^[A-Z]{6}$/.test(asset.symbol))
    return asset.symbol.slice(0,3)+"/"+asset.symbol.slice(3);
  if (asset.symbol==="XAU") return "XAU/USD";
  if (asset.symbol==="XAG") return "XAG/USD";
  // Do not guess WTI/Brent futures, derivative contracts or exchange index aliases.
  if (asset.assetClass==="commodities") throw Error("COMMODITY_CONTRACT_MAPPING_REQUIRED");
  if (asset.assetClass==="indices" && !["SPX","NDX"].includes(asset.symbol))
    throw Error("INDEX_PROVIDER_MAPPING_REQUIRED");
  if (!/^[A-Z0-9.]{1,12}$/.test(asset.symbol)) throw Error("PROVIDER_SYMBOL_UNVERIFIED");
  return asset.symbol;
}
function verifiedProviderType(asset:AssetDefinition, meta:Record<string,unknown>):boolean {
  const type=typeof meta.type==="string"?meta.type.toLowerCase():"";
  if (!type)return false; // Do not turn an index into a crypto perpetual by ticker coincidence.
  if (asset.assetClass==="fx") return /forex|currency|foreign exchange/.test(type);
  if (asset.assetClass==="stocks")return /^(SPY|QQQ|DIA|IWM|TLT|GLD|SLV|USO)$/.test(asset.symbol)
    ?/etf|exchange.traded fund/.test(type):/stock|equity|common share|common stock/.test(type);
  if (asset.assetClass==="etfs")return /etf|exchange.traded fund/.test(type);
  if (asset.assetClass==="indices")return /index|indices/.test(type);
  return /commodity|forex|currency|metal/.test(type);
}
async function twelveSeries(asset:AssetDefinition,interval:ResearchInterval,fetcher:Fetcher):Promise<ResearchSeries>{
  const key=process.env["VETO_CHARTS_TWELVEDATA_API_KEY"]??"";
  const licensed=process.env["VETO_CHARTS_MULTI_ASSET_DISPLAY_LICENSE_APPROVED"]==="true";
  if (!licensed || key.length<12) throw Error("LICENSED_FEED_NOT_CONFIGURED");
  const symbol=providerSymbol(asset);
  const query=new URLSearchParams({symbol,interval,outputsize:"150",format:"JSON",timezone:"UTC"});
  const response=await boundedFetch(TWELVE_BASE+"?"+query.toString(),{
    headers:{Accept:"application/json",Authorization:"apikey "+key},
  },fetcher);
  const raw=await response.text();
  if (raw.length > MAX_BYTES) throw Error("PROVIDER_PAYLOAD_OVERSIZED");
  let payload:unknown;
  try{payload=JSON.parse(raw);}catch{throw Error("PROVIDER_INVALID_JSON");}
  const data=record(payload),meta=record(data?.meta);
  if (!data || data.status==="error" || !meta || !Array.isArray(data.values))
    throw Error("PROVIDER_DATA_UNAVAILABLE");
  const actual=typeof meta.symbol==="string"?meta.symbol.replace(/[^A-Z0-9]/gi,"").toUpperCase():"";
  if (actual!==symbol.replace(/[^A-Z0-9]/gi,"").toUpperCase() ||
      !verifiedProviderType(asset,meta))throw Error("PROVIDER_INSTRUMENT_ID_UNVERIFIED");
  if (interval!=="1day" && meta.exchange_timezone===null)
    throw Error("PROVIDER_TIMEZONE_UNVERIFIED");
  const now=Date.now(), currentUtcDay=new Date(now).toISOString().slice(0,10);
  const rows:ResearchPoint[]=[];
  if (data.values.length > 180)throw Error("PROVIDER_TOO_MANY_BARS");
  for (const item of data.values) {
    const bar=record(item), time=cleanDate(bar?.datetime,interval);
    if(!bar || !time)throw Error("INVALID_PROVIDER_CANDLE");
    // Intraday timestamps are UTC by contract; daily dates are exchange-local labels.
    if ((interval==="1day" && time.date>=currentUtcDay) ||
        (interval!=="1day" && time.timeMs+INTRADAY_MS[interval]>now-120000)) continue;
    if(time.timeMs>now)throw Error("FUTURE_PROVIDER_CANDLE");
    const open=positive(bar.open), high=positive(bar.high),
          low=positive(bar.low), close=positive(bar.close);
    if(open===null||high===null||low===null||close===null||
       high<Math.max(open,close)||low>Math.min(open,close))
       throw Error("INVALID_PROVIDER_CANDLE");
    let volume:number|null=null;
    if(bar.volume!==undefined&&bar.volume!==null&&bar.volume!==""){
      const n=Number(bar.volume);
      if(!Number.isFinite(n)||n<0)throw Error("INVALID_PROVIDER_VOLUME");
      volume=n;
    }
    rows.push({date:time.date,timeMs:time.timeMs,open,high,low,close,volume});
  }
  rows.sort((a,b)=>a.timeMs-b.timeMs);
  for(let i=1;i<rows.length;i++)
    if(rows[i]!.timeMs===rows[i-1]!.timeMs)throw Error("DUPLICATE_PROVIDER_CANDLE");
  if (rows.length<20)throw Error("RESEARCH_SAMPLE_INSUFFICIENT");
  return {
    symbol:asset.symbol,providerSymbol:symbol,assetClass:asset.assetClass as ResearchClass,
    interval,source:"TWELVE_DATA",kind:"OHLC",points:rows,
    sourceUrl:"https://twelvedata.com/docs",retrievedAt:new Date().toISOString(),
    providerTimezone:interval==="1day"?(String(meta.exchange_timezone??"Exchange local day")):"UTC",
    disclosure:"Licensed Twelve Data OHLC history; volume may be unavailable. Historical analysis only, not an executable quote, certified strategy or trade instruction.",
  };
}
export async function getMultiAssetResearch(
  symbol: string, interval: string, fetcher: Fetcher = fetch,
):Promise<MultiAssetResearchResult>{
  if(!/^[A-Z0-9.]{1,16}$/.test(symbol)||!INTERVALS.has(interval as ResearchInterval))
    return {ok:false,code:"INVALID_RESEARCH_REQUEST"};
  const asset=ASSETS[symbol];
  if(!asset || !APPROVED_CLASSES.has(asset.assetClass as ResearchClass))
    return {ok:false,code:"RESEARCH_ASSET_UNSUPPORTED"};
  // Do not serve cached licensed observations if the commercial display gate was revoked.
  const useEcb=asset.assetClass==="fx" && interval==="1day" && isEcbReferencePair(symbol);
  if(!useEcb && (process.env["VETO_CHARTS_MULTI_ASSET_DISPLAY_LICENSE_APPROVED"]!=="true" ||
     (process.env["VETO_CHARTS_TWELVEDATA_API_KEY"]??"").length<12))
    return {ok:false,code:"LICENSED_FEED_NOT_CONFIGURED"};
  const key=symbol+":"+interval;
  const existing=cached.get(key),now=Date.now();
  if(existing?.expiresAt && existing.expiresAt>now)return existing.result;
  try{
    const series=useEcb
      ?await ecbReferenceSeries(symbol,fetcher)
      :await twelveSeries(asset,interval as ResearchInterval,fetcher);
    const result:MultiAssetResearchResult={ok:true,series,readout:analyzeMultiAssetSeries(series)};
    // Never cache auth/provider errors indefinitely; avoid misleading stale data.
    if (cached.size>120)cached.clear();
    cached.set(key,{expiresAt:Date.now()+(series.source==="ECB_REFERENCE"?CACHE_MS:60000),result});
    return result;
  }catch(error){
    const text=error instanceof Error?error.message:"SOURCE_UNAVAILABLE";
    const allowed=new Set(["FX_REFERENCE_NOT_SUPPORTED","ECB_SERIES_INCOMPLETE",
      "LICENSED_FEED_NOT_CONFIGURED","COMMODITY_CONTRACT_MAPPING_REQUIRED",
      "INDEX_PROVIDER_MAPPING_REQUIRED","PROVIDER_INSTRUMENT_ID_UNVERIFIED",
      "RESEARCH_SAMPLE_INSUFFICIENT","PROVIDER_RATE_LIMIT","PROVIDER_DATA_UNAVAILABLE"]);
    return {ok:false,code:allowed.has(text)?text:"RESEARCH_SOURCE_UNAVAILABLE"};
  }
}
