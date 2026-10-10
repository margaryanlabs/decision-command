/**
 * Financial Frontier 017 — bounded, on-demand server-side source refetch.
 *
 * The server independently obtains HTTPS Binance USDⓈ-M perpetual 1h
 * public candles for the EXACT source timestamps claimed in a user's
 * Discovery 011 capsule. It then independently replays Discovery 011 math.
 *
 * NOT an exchange-signed historical archive, independent timestamping,
 * complete audit of attempts, proof of an unseen holdout, statistical alpha,
 * or trading authority. No uploaded candle payload is persisted on Vercel.
 */
import {replayDiscoveryCapsule} from "./discovery-capsule.ts";
import {discoveryCore,runDiscoveryBench} from "./discovery-bench.ts";
import {EDUCATION_HOUR_MS} from "./market-history-normalization.ts";
import {parseBinanceKlinePage} from "../../data/market/academy-binance-history.ts";

export const PROVENANCE_PROTOCOL="VETO-FRONTIER-SERVER-REFETCH-017-v1" as const;
export const SOURCE_URL="https://fapi.binance.com/fapi/v1/klines";
export const SOURCE_MAX_BARS=750;
export const SOURCE_MIN_BARS=200;
export const SOURCE_MAX_BODY_BYTES=700_000;
export const SOURCE_MAX_PROVIDER_BYTES=400_000;
export type ProvenanceEvidence017={
  protocol:typeof PROVENANCE_PROTOCOL;
  status:"SERVER_REFETCH_MATCHED_UNATTESTED";
  origin:"BINANCE_USDM_PERPETUAL_1H_PUBLIC_HTTPS";
  instrument:"BTC"|"ETH"|"SOL";
  comparedBars:number;
  firstClosedUtc:string;
  lastClosedUtc:string;
  capsuleSha256:string;
  observedSourceSha256:string;
  discoveryModel:string;
  discoveryVerdict:string;
  recheckedAt:string;
  limitations:"PUBLIC_HTTPS_RESPONSE_NOT_EXCHANGE_SIGNED";
  claim:"DATASET_VALUES_REFETCHED_NOT_INDEPENDENT_MARKET_AUTHENTICATION";
  reviewerIndependence:false;
  statisticalValidation:false;
  sourceDigitallySigned:false;
  blindHoldoutAttested:false;
  canTrade:false;
  automaticPromotion:false;
  receiptSha256:string;
};
export type ProvenanceErrorCode=
  "BAD_CAPSULE"|"UNSUPPORTED_SOURCE"|"INVALID_TIME_RANGE"|
  "PROVIDER_UNAVAILABLE"|"SOURCE_MISMATCH"|"INCOMPLETE_PROVIDER_DATA";
export class ProvenanceError extends Error{
  readonly code:ProvenanceErrorCode;
  constructor(code:ProvenanceErrorCode,message:string){
    super(message);this.name="ProvenanceError";this.code=code;
  }
}
async function digest(v:unknown):Promise<string>{
  const data=new TextEncoder().encode(JSON.stringify(v));
  const hash=await globalThis.crypto.subtle.digest("SHA-256",data);
  return [...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,"0")).join("");
}
async function boundedText(response:Response,max:number):Promise<string>{
  const reader=response.body?.getReader();
  if(!reader)throw new ProvenanceError("PROVIDER_UNAVAILABLE","Provider body not available");
  const decoder=new TextDecoder(),chunks:string[]=[];
  let count=0;
  while(true){
    const {done,value}=await reader.read();
    if(done)break;
    count+=value.byteLength;
    if(count>max){
      await reader.cancel();
      throw new ProvenanceError("PROVIDER_UNAVAILABLE","Provider response exceeds bound");
    }
    chunks.push(decoder.decode(value,{stream:true}));
  }
  chunks.push(decoder.decode());
  return chunks.join("");
}
export async function verifyHistoricalSource017(
  rawCapsule:string,
  opts:{now?:number;fetchFn?:typeof fetch;timeoutMs?:number}={},
):Promise<ProvenanceEvidence017>{
  if(typeof rawCapsule!=="string"||new TextEncoder().encode(rawCapsule).byteLength>SOURCE_MAX_BODY_BYTES)
    throw new ProvenanceError("BAD_CAPSULE","Source capsule exceeds 700 KB");
  let doc:Record<string,unknown>,replay:Awaited<ReturnType<typeof replayDiscoveryCapsule>>;
  try{
    const parsed:unknown=JSON.parse(rawCapsule);
    if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))
      throw new Error("Invalid capsule object");
    doc=parsed as Record<string,unknown>;
    replay=await replayDiscoveryCapsule(rawCapsule);
  }catch{
    throw new ProvenanceError("BAD_CAPSULE","Discovery 011 capsule integrity or mathematical replay failed");
  }
  const payload=doc['payload'] as Record<string,unknown>|undefined;
  const source=payload?.['source'] as Record<string,unknown>|undefined;
  const label=source?.['originalLabel'];
  const match=typeof label==="string"?
    /^BINANCE USDⓈ-M · (BTC|ETH|SOL) PERPETUAL · 1H · PUBLIC READ ONLY$/.exec(label):null;
  if(!match||replay.originalCategory!=="venue"||source?.['independentlyAuthenticated']!==false)
    throw new ProvenanceError("UNSUPPORTED_SOURCE","Only explicit Binance USDⓈ-M BTC/ETH/SOL 1H public-venue Discovery 011 capsules are eligible");
  const instrument=match[1] as "BTC"|"ETH"|"SOL";
  const rows=replay.series.rows;
  if(rows.length<SOURCE_MIN_BARS||rows.length>SOURCE_MAX_BARS)
    throw new ProvenanceError("INVALID_TIME_RANGE","Use 200–750 consecutive hourly observations from a single source capsule");
  const first=rows[0]!.time,last=rows.at(-1)!.time;
  const now=opts.now??Date.now();
  if(!Number.isSafeInteger(now)||!Number.isSafeInteger(first)||!Number.isSafeInteger(last)||
    first%EDUCATION_HOUR_MS!==0||last%EDUCATION_HOUR_MS!==0||
    first<EDUCATION_HOUR_MS||last>now-10_000||
    (last-first)/EDUCATION_HOUR_MS!==rows.length-1)
    throw new ProvenanceError("INVALID_TIME_RANGE","The source must have consecutive, completed 1-hour UTC candles, strictly before observation time");
  for(let i=1;i<rows.length;i++){
    if(rows[i]!.time-rows[i-1]!.time!==EDUCATION_HOUR_MS)
      throw new ProvenanceError("INVALID_TIME_RANGE","Missing or reordered original hourly candles");
  }
  const params=new URLSearchParams({
    symbol:instrument+"USDT",
    interval:"1h",
    startTime:String(first-EDUCATION_HOUR_MS),
    endTime:String(last-1),
    limit:String(rows.length),
  });
  const url=SOURCE_URL+"?"+params;
  const abort=new AbortController();
  const timeout=setTimeout(()=>abort.abort(),opts.timeoutMs??12_000);
  let body:unknown;
  try{
    const response=await (opts.fetchFn??fetch)(url,{
      method:"GET",headers:{Accept:"application/json"},
      signal:abort.signal,redirect:"error",cache:"no-store",
    });
    if(!response.ok)
      throw new ProvenanceError("PROVIDER_UNAVAILABLE","Provider HTTP "+response.status+"; no synthetic fallback permitted");
    const contentLength=Number(response.headers.get("content-length"));
    if(Number.isFinite(contentLength)&&contentLength>SOURCE_MAX_PROVIDER_BYTES)
      throw new ProvenanceError("PROVIDER_UNAVAILABLE","Provider history exceeds response bound");
    body=JSON.parse(await boundedText(response,SOURCE_MAX_PROVIDER_BYTES));
  }catch(e){
    if(e instanceof ProvenanceError)throw e;
    throw new ProvenanceError("PROVIDER_UNAVAILABLE","Independent Binance HTTPS refetch unavailable or timed out");
  }finally{clearTimeout(timeout);}
  let candles:ReturnType<typeof parseBinanceKlinePage>;
  try{candles=parseBinanceKlinePage(body);}
  catch{throw new ProvenanceError("INCOMPLETE_PROVIDER_DATA","Provider response is malformed");}
  if(candles.length!==rows.length)
    throw new ProvenanceError("INCOMPLETE_PROVIDER_DATA","Provider returned a partial or differently bounded price series");
  const confirmed:{time:number;close:number}[]=[];
  for(let i=0;i<candles.length;i++){
    const candle=candles[i]!,original=rows[i]!;
    if(!Number.isSafeInteger(candle.openTime)||candle.openTime!==original.time-EDUCATION_HOUR_MS||
      candle.closeTime!==original.time-1||
      candle.openTime%EDUCATION_HOUR_MS!==0)
      throw new ProvenanceError("SOURCE_MISMATCH","Original candle timestamp does not match provider at observation "+i);
    if(candle.close!==original.close)
      throw new ProvenanceError("SOURCE_MISMATCH","Price mismatch against server-retrieved public Binance candle at observation "+i);
    if(!Number.isFinite(candle.high)||!Number.isFinite(candle.low)||!Number.isFinite(candle.open)||
      !Number.isFinite(candle.volume)||candle.high<Math.max(candle.open,candle.close)||
      candle.low>Math.min(candle.open,candle.close)||candle.volume<0)
      throw new ProvenanceError("INCOMPLETE_PROVIDER_DATA","Malformed provider OHLCV at observation "+i);
    confirmed.push({time:original.time,close:candle.close});
  }
  // Two independent calculations: original replay first verified the user's
  // report, then this replays with provider-returned exact time/close pairs.
  const result=runDiscoveryBench({kind:"uploaded",label:"SERVER-REFETCHED UNATTESTED BINANCE",rows:confirmed});
  const originalResult=runDiscoveryBench(replay.series);
  if(JSON.stringify(discoveryCore(result))!==JSON.stringify(discoveryCore(originalResult)))
    throw new ProvenanceError("SOURCE_MISMATCH","Server data do not reproduce the mathematical conclusion");
  const evidence={
    protocol:PROVENANCE_PROTOCOL,
    status:"SERVER_REFETCH_MATCHED_UNATTESTED" as const,
    origin:"BINANCE_USDM_PERPETUAL_1H_PUBLIC_HTTPS" as const,
    instrument,comparedBars:confirmed.length,
    firstClosedUtc:new Date(first).toISOString(),
    lastClosedUtc:new Date(last).toISOString(),
    capsuleSha256:replay.sha256,
    observedSourceSha256:await digest(confirmed.map(x=>[x.time,x.close])),
    discoveryModel:result.selectedCandidate,
    discoveryVerdict:result.verdict,
    recheckedAt:new Date(now).toISOString(),
    limitations:"PUBLIC_HTTPS_RESPONSE_NOT_EXCHANGE_SIGNED" as const,
    claim:"DATASET_VALUES_REFETCHED_NOT_INDEPENDENT_MARKET_AUTHENTICATION" as const,
    reviewerIndependence:false as const,statisticalValidation:false as const,
    sourceDigitallySigned:false as const,blindHoldoutAttested:false as const,
    canTrade:false as const,automaticPromotion:false as const,
  };
  return {...evidence,receiptSha256:await digest(evidence)};
}
