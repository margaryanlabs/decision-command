import "@tanstack/react-start/server-only";
import {canReuseBinanceCatalogue} from "../domain/veto-binance-catalogue-recovery.ts";
import {binanceSpotPublicGuard} from "../domain/veto-binance-public-guard.ts";
import {catalogueSnapshotFresh} from "../domain/veto-catalogue-cache-policy";
import {
  binanceSpotRetrySeconds,parseHelixInstruments,searchHelixInstruments,
  type HelixVenue,type HelixSegment,type HelixInstrument,
} from "../domain/veto-helix-market-universe.ts";

/** Public read-only market discovery. No user credentials or trading authority. */
type Cache = {rows:readonly HelixInstrument[]; fetchedAt:number; complete:boolean};
const cache=new Map<string,Cache>();
const pending=new Map<string,Promise<Cache>>();
const TTL_MS=60_000;
// Binance's complete public Spot exchangeInfo exceeded 19 MiB in the live
// 2026-11-23 probe. The old 12 MiB response guard rejected valid data.
// Keep a bounded 32 MiB limit, restricted to fixed official venue hosts.
const MAX_BYTES=32*1024*1024;
const BINANCE_SPOT_QUERY="?showPermissionSets=false&symbolStatus=TRADING";
const lastBinanceWarning=new Map<HelixSegment,number>();
const binanceRetryUntil=new Map<HelixSegment,number>();
export class BinanceCatalogueRateLimit extends Error {
  readonly retryAfterSeconds: number;
  constructor(retryAfterSeconds: number) {
    super("BINANCE_CATALOGUE_RATE_LIMIT");
    this.retryAfterSeconds = retryAfterSeconds;
  }
}
const PAGE_LIMIT=8;
const allowedVenues=new Set(["binance","bybit","okx"]);
const allowedSegments=new Set(["spot","usd_m","coin_m"]);

const asObj=(v:unknown):Record<string,unknown>|null=>
  v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:null;

export function parseHelixUniverseParams(url:string):
 {ok:true;venue:HelixVenue;segment:HelixSegment;q:string;offset:number;limit:number}|
 {ok:false;code:string}{
  const search=new URL(url).searchParams;
  if([...search.keys()].some(key=>!["venue","segment","q","offset","limit"].includes(key)))
    return {ok:false,code:"INVALID_UNIVERSE_QUERY"};
  const venue=search.get("venue")??"binance";
  const segment=search.get("segment")??"spot";
  const q=(search.get("q")??"").trim().toUpperCase();
  const offset=search.get("offset")??"0";
  const limit=search.get("limit")??"60";
  if(!allowedVenues.has(venue)||!allowedSegments.has(segment)||
     !/^[A-Z0-9._-]{0,24}$/.test(q)||!/^(0|[1-9][0-9]{0,4})$/.test(offset)||
     !/^(?:[1-9]|[1-9][0-9]|100)$/.test(limit))
    return {ok:false,code:"INVALID_UNIVERSE_QUERY"};
  return {ok:true,venue:venue as HelixVenue,segment:segment as HelixSegment,
    q,offset:Number(offset),limit:Number(limit)};
}

async function readJsonBounded(url:string,binanceSegment:HelixSegment|null):Promise<unknown>{
  // Full public exchange catalogues can legitimately exceed 19 MiB on Binance;
  // allow a bounded source read without hiding a slow provider as a fake list.
  const signal=AbortSignal.timeout(15_000);
  const response=await fetch(url,{
    signal,cache:"no-store",redirect:"error",headers:{Accept:"application/json"},
  });
  if(!response.ok){
    if(binanceSegment==="spot")binanceSpotPublicGuard.observe(response.status,response.headers.get("retry-after"));
    if(binanceSegment!==null){
      const delay=binanceSpotRetrySeconds(response.status,response.headers.get("retry-after"));
      if(delay!==null)binanceRetryUntil.set(binanceSegment,Date.now()+delay*1000);
    }
    throw Error(`UPSTREAM_HTTP_${response.status}`);
  }
  if(!response.body)throw Error("EXCHANGE_METADATA_UNAVAILABLE");
  const reader=response.body.getReader();
  const segments:Uint8Array[]=[];
  let total=0;
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      total+=value.byteLength;
      if(total>MAX_BYTES){await reader.cancel();throw Error("MARKET_METADATA_TOO_LARGE");}
      segments.push(value);
    }
  }finally{reader.releaseLock();}
  const bytes=new Uint8Array(total);
  let n=0;for(const chunk of segments){bytes.set(chunk,n);n+=chunk.byteLength;}
  return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes)) as unknown;
}

function fixedEndpoint(venue:HelixVenue,segment:HelixSegment,cursor=""):string{
  if(venue==="binance")return segment==="spot"
    ? "https://api.binance.com/api/v3/exchangeInfo"+BINANCE_SPOT_QUERY
    : segment==="usd_m"
      ? "https://fapi.binance.com/fapi/v1/exchangeInfo"
      : "https://dapi.binance.com/dapi/v1/exchangeInfo";
  if(venue==="bybit"){
    const category=segment==="spot"?"spot":segment==="usd_m"?"linear":"inverse";
    return "https://api.bybit.com/v5/market/instruments-info?category="+category+
      (segment==="spot"?"":"&limit=1000"+(cursor?"&cursor="+encodeURIComponent(cursor):""));
  }
  const type=segment==="spot"?"SPOT":"SWAP";
  return "https://www.okx.com/api/v5/public/instruments?instType="+type;
}

async function collect(venue:HelixVenue,segment:HelixSegment):Promise<Cache>{
  const rows:HelixInstrument[]=[];
  let complete=true;
  let cursor="";
  const visited=new Set<string>();
  const pages=venue==="bybit"&&segment!=="spot"?PAGE_LIMIT:1;
  const binanceSpot=venue==="binance"&&segment==="spot";
  const binanceSegment=venue==="binance"?segment:null;
  const retryUntil=()=>binanceSegment===null?0:Math.max(binanceRetryUntil.get(binanceSegment)??0,binanceSegment==="spot"?Date.now()+binanceSpotPublicGuard.remaining():0);
  const blockedFor=Math.ceil((retryUntil()-Date.now())/1000);
  if(blockedFor>0)throw new BinanceCatalogueRateLimit(blockedFor);
  for(let page=0;page<pages;page++){
    // Prefer Binance's official public market-data gateway for Spot. The
    // account API may return 451/503 from some Render regions. Both candidates
    // are Binance endpoints; NEVER silently substitute another exchange.
    const endpoints=binanceSpot
      ? ["https://data-api.binance.vision/api/v3/exchangeInfo"+BINANCE_SPOT_QUERY,fixedEndpoint(venue,segment,cursor)]
      : [fixedEndpoint(venue,segment,cursor)];
    let raw:unknown=null;
    let confirmed=false;
    const failures:string[]=[];
    for(const endpoint of endpoints){
      try{
        const candidate=await readJsonBounded(endpoint,binanceSegment);
        const envelope=asObj(candidate);
        const valid=venue==="binance"?Array.isArray(envelope?.["symbols"])
          :venue==="bybit"?envelope?.["retCode"]===0&&
            Array.isArray(asObj(envelope?.["result"])?.["list"])
          :envelope?.["code"]==="0"&&Array.isArray(envelope?.["data"]);
        if(!valid){failures.push("INVALID_ENVELOPE");continue;}
        raw=candidate;
        confirmed=true;
        break;
      }catch(problem){
        // The next endpoint is an approved host for this SAME venue only.
        const message=problem instanceof Error?problem.message:"";
        failures.push(/^UPSTREAM_HTTP_\d{3}$/.test(message)||message==="MARKET_METADATA_TOO_LARGE"
          ? message : problem instanceof Error&&problem.name==="TimeoutError" ? "TIMEOUT" : "READ_FAILED");
        if(Date.now()<retryUntil()||/^UPSTREAM_HTTP_(401|403|451)$/.test(message))break;
      }
    }
    const retrySeconds=Math.max(0,Math.ceil((retryUntil()-Date.now())/1000));
    if(!confirmed&&binanceSegment!==null&&Date.now()-(lastBinanceWarning.get(binanceSegment)??0)>=TTL_MS){
      lastBinanceWarning.set(binanceSegment,Date.now());
      console.warn("[HELIX_MARKET_DATA] Binance exchangeInfo unavailable",binanceSegment,failures.join(","),"retrySeconds",retrySeconds);
    }
    if(!confirmed&&retrySeconds>0)throw new BinanceCatalogueRateLimit(retrySeconds);
    if(!confirmed)throw Error("EXCHANGE_METADATA_UNAVAILABLE");
    rows.push(...parseHelixInstruments(venue,segment,raw));
    if(venue!=="bybit"||segment==="spot")break;
    const next=asObj(asObj(raw)?.["result"])?.["nextPageCursor"];
    if(typeof next!=="string"||!next)break;
    if(next.length>800||visited.has(next))throw Error("EXCHANGE_CURSOR_INVALID");
    visited.add(next);
    cursor=next;
    if(page===pages-1)complete=false;
  }
  const unique=new Map(rows.map(item=>[item.symbol,item]));
  const finalRows=[...unique.values()].sort((a,b)=>a.symbol.localeCompare(b.symbol,"en"));
  return {rows:finalRows,fetchedAt:Date.now(),complete};
}

export async function readHelixUniverse(
  venue:HelixVenue,segment:HelixSegment,q:string,offset:number,limit:number,
  allowStaleDiscovery=false,
){
  const key=venue+":"+segment;
  const now=Date.now();
  let snapshot=cache.get(key);
  let stale=false;
  let retryAfterSeconds:number|null=null;
  if(!snapshot||!catalogueSnapshotFresh(venue,snapshot.fetchedAt,now)){
    let promise=pending.get(key);
    if(!promise){
      promise=collect(venue,segment);
      pending.set(key,promise);
    }
    try{
      snapshot=await promise;
      cache.set(key,snapshot);
    }catch(error){
      if(!allowStaleDiscovery||!(error instanceof BinanceCatalogueRateLimit)||!snapshot||!canReuseBinanceCatalogue(venue,snapshot.fetchedAt,Date.now(),error.retryAfterSeconds))throw error;
      stale=true;retryAfterSeconds=error.retryAfterSeconds;
    }finally{
      if(pending.get(key)===promise)pending.delete(key);
    }
  }
  if(!snapshot)throw Error("EXCHANGE_METADATA_UNAVAILABLE");
  const all=searchHelixInstruments(snapshot.rows,q,snapshot.rows.length);
  const items=all.slice(offset,offset+limit);
  return {
    ok:true as const,venue,segment,q,offset,limit,items,total:all.length,
    hasMore:offset+items.length<all.length,
    complete:snapshot.complete,
    observedAt:new Date(snapshot.fetchedAt).toISOString(),
    stale,retryAfterSeconds,
    liveExecutionAuthorized:false as const,
    disclosure:"Public exchange instrument listings only. Live order authority is independently verified per account, strategy, risk mandate, market and server release.",
  };
}
