import "@tanstack/react-start/server-only";
import {createHash} from "node:crypto";
import {v3RightsAdmission} from "../domain/veto-ai-v3-data-rights";
import {projectFxReference} from "../domain/veto-financial-rate-research";
import { ASSETS, type AssetDefinition } from "../domain/asset-catalog";
import { matchesTwelveDataInstrument, researchInstrument, type ResearchInstrument } from "../domain/veto-global-instrument-registry";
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
  const iso = new Date(timeMs).toISOString();
  if (day ? iso.slice(0, 10) !== value : iso.slice(0, 19).replace("T", " ") !== value) return null;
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
function parseEcbCsv(csv: string, required: readonly string[], today: string): Map<string, Record<string,number>> {
  const rows = csv.replace(/^\uFEFF/,"").split(/\r?\n/).filter(Boolean);
  if (rows.length > 1800 || rows.length < 2) throw Error("ECB_INVALID_CSV");
  const header = parseSdmxRow(rows[0]!);
  const columns = ["KEY", "FREQ", "CURRENCY", "CURRENCY_DENOM", "EXR_TYPE", "EXR_SUFFIX", "TIME_PERIOD", "OBS_VALUE"];
  const indexes = columns.map(column => header.indexOf(column));
  if (indexes.some(index => index < 0) || new Set(header).size !== header.length) {
    throw Error("ECB_UNEXPECTED_SCHEMA");
  }
  const result = new Map<string, Record<string, number>>();
  const seen = new Set<string>();
  for (const row of rows.slice(1)) {
    const values = parseSdmxRow(row);
    if (values.length !== header.length) throw Error("ECB_INVALID_CSV");
    const [key, freq, currency, denom, type, suffix, date, rawValue] = indexes.map(index => values[index]!);
    if (!date || !currency || !required.includes(currency)
      || key !== `EXR.D.${currency}.EUR.SP00.A`
      || freq !== "D" || denom !== "EUR" || type !== "SP00" || suffix !== "A"
      || !cleanDate(date, "1day") || date > today) throw Error("ECB_INVALID_SERIES");
    const dateCurrency = date + ":" + currency;
    if (seen.has(dateCurrency)) throw Error("ECB_DUPLICATE_OBSERVATION");
    seen.add(dateCurrency);
    if (rawValue === "") continue;
    const value = positive(rawValue);
    if (value === null) throw Error("ECB_INVALID_SERIES");
    const byDate = result.get(date) ?? {};
    byDate[currency] = value;
    result.set(date, byDate);
  }
  return result;
}
async function boundedFetch(url: string, init: RequestInit, fetcher: Fetcher): Promise<string> {
  const response = await fetcher(url,{...init,signal:AbortSignal.timeout(TIMEOUT_MS),redirect:"error"});
  if (!response.ok) throw Error(response.status===429?"PROVIDER_RATE_LIMIT":"PROVIDER_UNAVAILABLE");
  if (Number(response.headers.get("content-length")) > MAX_BYTES || !response.body) {
    await response.body?.cancel();
    throw Error("PROVIDER_PAYLOAD_INVALID");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", {fatal: true});
  let bytes = 0;
  let body = "";
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) return body + decoder.decode();
      bytes += chunk.value.length;
      if (bytes > MAX_BYTES) throw Error("PROVIDER_PAYLOAD_OVERSIZED");
      body += decoder.decode(chunk.value, {stream: true});
    }
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    throw error;
  } finally {
    reader.releaseLock();
  }
}

function dateInTimezone(timestamp: number, timeZone: string): string {
  return new Intl.DateTimeFormat("sv-SE", {timeZone, year:"numeric", month:"2-digit", day:"2-digit"}).format(timestamp);
}

async function ecbReferenceSeries(instrument:ResearchInstrument,fetcher:Fetcher):Promise<ResearchSeries> {
  const {symbol, baseCurrency, currency} = instrument;
  if (!baseCurrency || !currency || !isEcbReferencePair(symbol)) throw Error("FX_REFERENCE_NOT_SUPPORTED");
  const required=[...new Set([baseCurrency,currency].filter(c=>c!=="EUR"))].sort();
  const url=ECB_BASE+"D."+required.join("+")+".EUR.SP00.A?lastNObservations=130&format=csvdata";
  const raw=await boundedFetch(url,{headers:{Accept:"text/csv"}},fetcher);
  const byDate=parseEcbCsv(raw,required,dateInTimezone(Date.now(),"Europe/Berlin"));
  const points:ResearchPoint[]=[...byDate.entries()].sort(([a],[b])=>a.localeCompare(b))
    .flatMap(([date,rates])=>{
      const close=ecbCrossRate(symbol,rates);
      return close!==null&&Number.isFinite(close)&&close>0
        ? [{date,timeMs:Date.parse(date+"T00:00:00Z"),close,open:null,high:null,low:null,volume:null}]
        : [];
    })
    .slice(-120);
  if(points.length < 20)throw Error("ECB_SERIES_INCOMPLETE");
  return {
    symbol, instrument, providerSymbol:baseCurrency+"/"+currency, assetClass:"fx", interval:"1day",
    adjustment: "none",
    source:"ECB_REFERENCE",kind:"REFERENCE_CLOSE",points,
    sourceUrl:"https://data.ecb.europa.eu/data/datasets/EXR",
    disclosure:"ECB daily euro foreign exchange reference rates; cross-rates calculated by VETO from identical dated observations. Informational reference, not an executable bid/ask or OHLC candle.",
    retrievedAt:new Date().toISOString(),providerTimezone:"Europe/Berlin (date only)",
  };
}
async function twelveSeries(
  asset: AssetDefinition, instrument: ResearchInstrument, interval: ResearchInterval, fetcher: Fetcher,
): Promise<ResearchSeries> {
  const key=process.env["VETO_CHARTS_TWELVEDATA_API_KEY"]??"";
  const licensed=process.env["VETO_CHARTS_MULTI_ASSET_DISPLAY_LICENSE_APPROVED"]==="true";
  if (!licensed || key.length<12) throw Error("LICENSED_FEED_NOT_CONFIGURED");
  const symbol=instrument.twelveSymbol;
  if (!symbol) throw Error("PROVIDER_INSTRUMENT_MAPPING_REQUIRED");
  const query=new URLSearchParams({symbol,interval,outputsize:"150",format:"JSON",timezone:"UTC"});
  if (instrument.twelveMic) {
    query.set("mic_code", instrument.twelveMic);
    query.set("adjust", "splits");
  }
  const raw=await boundedFetch(TWELVE_BASE+"?"+query.toString(),{
    headers:{Accept:"application/json",Authorization:"apikey "+key},
  },fetcher);
  let payload:unknown;
  try{payload=JSON.parse(raw);}catch{throw Error("PROVIDER_INVALID_JSON");}
  const data=record(payload),meta=record(data?.["meta"]);
  if (!data || data["status"]==="error" || !meta || !Array.isArray(data["values"]))
    throw Error("PROVIDER_DATA_UNAVAILABLE");
  if (!matchesTwelveDataInstrument(instrument, interval, meta)) {
    throw Error("PROVIDER_INSTRUMENT_ID_UNVERIFIED");
  }
  const now=Date.now();
  const dailyTimezone = instrument.timezone ?? "Australia/Sydney";
  const currentMarketDay=dateInTimezone(now,dailyTimezone);
  const rows:ResearchPoint[]=[];
  if (data["values"].length > 180)throw Error("PROVIDER_TOO_MANY_BARS");
  for (const item of data["values"]) {
    const bar=record(item), time=cleanDate(bar?.["datetime"],interval);
    if(!bar || !time)throw Error("INVALID_PROVIDER_CANDLE");
    // Daily labels use the provider's market timezone. Intraday times were requested in UTC.
    if (interval==="1day" ? time.date>currentMarketDay : time.timeMs>now) throw Error("FUTURE_PROVIDER_CANDLE");
    if ((interval==="1day" && time.date===currentMarketDay) ||
        (interval!=="1day" && time.timeMs+INTRADAY_MS[interval]>now-120000)) continue;
    const open=positive(bar["open"]), high=positive(bar["high"]),
          low=positive(bar["low"]), close=positive(bar["close"]);
    if(open===null||high===null||low===null||close===null||
       high<Math.max(open,close)||low>Math.min(open,close))
       throw Error("INVALID_PROVIDER_CANDLE");
    let volume:number|null=null;
    if(bar["volume"]!==undefined&&bar["volume"]!==null&&bar["volume"]!==""){
      const n=Number(bar["volume"]);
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
    symbol:asset.symbol, instrument, providerSymbol:symbol,
    assetClass:instrument.kind==="etf"||instrument.kind==="exchange_traded_product"?"etfs":asset.assetClass as ResearchClass,
    adjustment: instrument.mic ? "splits" : "none",
    interval,source:"TWELVE_DATA",kind:"OHLC",points:rows,
    sourceUrl:"https://twelvedata.com/docs",retrievedAt:new Date().toISOString(),
    providerTimezone:interval==="1day"?dailyTimezone+" (date only)":"UTC",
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
  const instrument=researchInstrument(asset);
  if (!instrument) return {ok:false,code:"PROVIDER_INSTRUMENT_MAPPING_REQUIRED"};
  // Do not serve cached licensed observations if the commercial display gate was revoked.
  const useEcb=asset.assetClass==="fx" && interval==="1day" && isEcbReferencePair(symbol);
  if(!useEcb && !instrument.twelveSymbol)
    return {ok:false,code:"PROVIDER_INSTRUMENT_MAPPING_REQUIRED"};
  if(!useEcb && (process.env["VETO_CHARTS_MULTI_ASSET_DISPLAY_LICENSE_APPROVED"]!=="true" ||
     (process.env["VETO_CHARTS_TWELVEDATA_API_KEY"]??"").length<12))
    return {ok:false,code:"LICENSED_FEED_NOT_CONFIGURED"};
  const key=instrument.id+":"+interval;
  const existing=cached.get(key),now=Date.now();
  if(existing?.expiresAt && existing.expiresAt>now)return existing.result;
  try{
    const series=useEcb
      ?await ecbReferenceSeries(instrument,fetcher)
      :await twelveSeries(asset,instrument,interval as ResearchInterval,fetcher);
    const result:MultiAssetResearchResult={ok:true,series,readout:analyzeMultiAssetSeries(series)};
    // Never cache auth/provider errors indefinitely; avoid misleading stale data.
    if (cached.size>120)cached.clear();
    cached.set(key,{expiresAt:Date.now()+(series.source==="ECB_REFERENCE"?CACHE_MS:60000),result});
    return result;
  }catch(error){
    const text=error instanceof Error?error.message:"SOURCE_UNAVAILABLE";
    const allowed=new Set(["FX_REFERENCE_NOT_SUPPORTED","ECB_SERIES_INCOMPLETE",
      "LICENSED_FEED_NOT_CONFIGURED","PROVIDER_INSTRUMENT_MAPPING_REQUIRED","PROVIDER_INSTRUMENT_ID_UNVERIFIED",
      "RESEARCH_SAMPLE_INSUFFICIENT","PROVIDER_RATE_LIMIT","PROVIDER_DATA_UNAVAILABLE"]);
    return {ok:false,code:allowed.has(text)?text:"RESEARCH_SOURCE_UNAVAILABLE"};
  }
}

export async function fxV3CurrentContext(symbol:string){
 const rights=v3RightsAdmission("ECB_REFERENCE",process.env,Date.now());
 if(!rights.allowed||!isEcbReferencePair(symbol)||!Object.hasOwn(ASSETS,symbol)||ASSETS[symbol]?.assetClass!=="fx")return null;
 const result=await getMultiAssetResearch(symbol,"1day");
 const now=Date.now(),current=v3RightsAdmission("ECB_REFERENCE",process.env,now);
 if(!current.allowed||current.reviewId!==rights.reviewId||!result.ok||result.series.source!=="ECB_REFERENCE")return null;
 const s=result.series;
 const id=createHash("sha256").update(JSON.stringify(["fx-normalized-capture-v1",s.instrument.id,s.retrievedAt,s.points])).digest("hex");
 return projectFxReference(s,symbol,id,now);
}
