import {projectFinancialContext,type FinancialContextV1} from "./veto-financial-context.ts";
import {pilotCryptoInstrument} from "./veto-crypto-research.ts";
/** Proposed Chart V2 handoff: no imports from Chart UI, no automatic actions.
 * Caller owns exact chart scope and converts inclusive candle close to exclusive
 * boundary when known. No ticker fallback or automatic reference selection. */
export const CHART_INTELLIGENCE_VERSION="chart-intelligence-v1" as const;
export type ChartIntelligenceRequest={
  version:typeof CHART_INTELLIGENCE_VERSION;request_id:string;
  venue:"hyperliquid"|"binance"|"binance_us";market_type:"spot"|"perp";
  instrument:string;base:string;quote:string;
  timeframe:"1m"|"3m"|"5m"|"15m"|"30m"|"1h"|"2h"|"4h"|"8h"|"12h"|"1d"|"1w"|"1M";
  anchor_close_ms:number;replay:boolean;intent:"EXACT"|"REFERENCE";
};
type Evidence={scope:{instrument:string;venue:"binance_us";market_type:"spot";timeframe:"1h";quote:"USDT"};
  id:string;artifact_id:string;observed_ms:number;available_ms:number};
type Result={version:typeof CHART_INTELLIGENCE_VERSION;request_id:string;status:string;as_of_ms:number;
  decision:"WAIT";grants_execution_authority:false;can_create_watch:false;can_overlay:false;
  evidence:Evidence|null;requested_scope:Record<string,unknown>;
  market?:unknown;hypothesis?:unknown;memory?:unknown;reference?:unknown;limitations?:string[]};
const obj=(x:unknown):Record<string,unknown>|null=>x!==null&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,unknown>:null;
const ts=(x:unknown):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=1e12&&x<=4102444800000;
const hash=(x:unknown):x is string=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const states=new Set(["UNSUPPORTED_CONTEXT","STALE_OR_FUTURE_ANCHOR","SOURCE_SCOPE_MISMATCH","ANCHOR_ALIGNMENT_MISMATCH",
 "EVIDENCE_UNAVAILABLE","NO_VERIFIED_OBSERVATION","EVIDENCE_SCOPE_OR_TIME_MISMATCH","ANCHOR_MISMATCH","EXACT_CONTEXT","REFERENCE_ONLY"]);
const fields=["venue","market_type","instrument","base","quote","timeframe","anchor_close_ms","intent"] as const;
export function parseChartIntelligence(value:unknown,request:ChartIntelligenceRequest,now=Date.now()):Result|null{
  const r=obj(value),scope=obj(r?.["requested_scope"]),e=obj(r?.["evidence"]);
  if(!r||!scope||r["version"]!==CHART_INTELLIGENCE_VERSION||r["request_id"]!==request.request_id||
    r["decision"]!=="WAIT"||r["grants_execution_authority"]!==false||r["can_create_watch"]!==false||r["can_overlay"]!==false||
    !states.has(String(r["status"]))||!ts(r["as_of_ms"])||r["as_of_ms"]>now+60000||now-r["as_of_ms"]>120000||
    fields.some(k=>scope[k]!==request[k]))return null;
  const ready=r["status"]==="EXACT_CONTEXT"||r["status"]==="REFERENCE_ONLY";
  if(!ready)return r["evidence"]===null&&!["market","hypothesis","memory","reference"].some(k=>Object.hasOwn(r,k))?value as Result:null;
  const source=obj(e?.["scope"]);
  if(request.replay||!e||!source||source["instrument"]!==request.base+"USDT"||source["venue"]!=="binance_us"||
    source["market_type"]!=="spot"||source["quote"]!=="USDT"||source["timeframe"]!=="1h"||
    !["BTC","ETH","SOL"].includes(request.base)||!hash(e["id"])||!hash(e["artifact_id"])||
    !ts(e["observed_ms"])||!ts(e["available_ms"])||e["observed_ms"]%3600000!==0||
    e["observed_ms"]>e["available_ms"]||e["available_ms"]>r["as_of_ms"]||
    e["observed_ms"]>request.anchor_close_ms||r["as_of_ms"]-e["observed_ms"]>=7200000)return null;
  if(r["status"]==="EXACT_CONTEXT"){
    if(request.intent!=="EXACT"||request.venue!=="binance_us"||request.market_type!=="spot"||
      request.quote!=="USDT"||request.instrument!==source["instrument"]||request.timeframe!=="1h"||
      request.anchor_close_ms!==e["observed_ms"]||!obj(r["market"])||!obj(r["hypothesis"])||Object.hasOwn(r,"reference"))return null;
  }else{
    const ref=obj(r["reference"]);
    if(request.intent!=="REFERENCE"||!ref||["market","hypothesis","memory"].some(k=>Object.hasOwn(r,k))||
      Object.keys(ref).sort().join(",")!=="alignment,return_1h_pct,return_24h_pct"||
      !["ALIGNED","CONFLICT"].includes(String(ref["alignment"]))||
      !["return_1h_pct","return_24h_pct"].every(k=>typeof ref[k]==="number"&&Number.isFinite(ref[k])))return null;
  }
  return value as Result;
}
/** V3 metadata for an already authenticated chart-intelligence response.
 * Never promote a browser candle or a reference from another venue to chart
 * evidence. A receipt is server-reported, not independently replay-verified
 * on this client. No historical join or additional network request.
 */
export type ChartFinancialReference={version:"chart-financial-reference-v1";relation:"EXACT_SCOPE"|"INDEPENDENT_REFERENCE";
 context:FinancialContextV1;artifactId:string;chartAnchorMs:number;
 availability:"AFTER_CHART_ANCHOR"|"AT_OR_BEFORE_CHART_ANCHOR";historicalJoin:false;authorizesTrade:false};
export function projectChartFinancialReference(value:unknown,request:ChartIntelligenceRequest,now=Date.now()):ChartFinancialReference|null{
 const r=parseChartIntelligence(value,request,now);
 if(!r||!r.evidence||request.replay||r.as_of_ms>now||request.anchor_close_ms>now||
  !["EXACT_CONTEXT","REFERENCE_ONLY"].includes(r.status))return null;
 const e=r.evidence,i=pilotCryptoInstrument(e.scope.instrument);
 if(!i)return null;
 const context=projectFinancialContext(i,r.as_of_ms,{instrumentId:i.id,source:"binance_us_spot_klines",
  evidenceId:e.id,observedMs:e.observed_ms,availableMs:e.available_ms,interval:"1h",observationKind:"CLOSED_BAR"},
  {source:"binance_us_spot_klines",allowed:true,maxAgeMs:7200000});
 if(context.dataState!=="OBSERVED")return null;
 return {version:"chart-financial-reference-v1",relation:r.status==="EXACT_CONTEXT"?"EXACT_SCOPE":"INDEPENDENT_REFERENCE",
  context,artifactId:e.artifact_id,chartAnchorMs:request.anchor_close_ms,
  availability:e.available_ms>request.anchor_close_ms?"AFTER_CHART_ANCHOR":"AT_OR_BEFORE_CHART_ANCHOR",
  historicalJoin:false,authorizesTrade:false};
}
export async function requestChartIntelligence(token:string,request:ChartIntelligenceRequest,signal?:AbortSignal){
  const response=await fetch("/api/veto-synapse",{method:"POST",
    headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
    body:JSON.stringify({action:"chart_intelligence",payload:request}),...(signal?{signal}:{})});
  if(!response.ok)throw Error("CHART_INTELLIGENCE_UNAVAILABLE");
  const result=parseChartIntelligence(await response.json(),request);
  if(!result)throw Error("CHART_INTELLIGENCE_INVALID");
  return {...result,financialReference:projectChartFinancialReference(result,request)};
}
