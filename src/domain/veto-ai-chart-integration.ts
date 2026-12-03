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
export async function requestChartIntelligence(token:string,request:ChartIntelligenceRequest,signal?:AbortSignal,review=false){
  const response=await fetch("/api/veto-synapse",{method:"POST",
    headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
    body:JSON.stringify(review?{action:"chart_context_review",payload:{...request,consent_to_reference:true}}:{action:"chart_intelligence",payload:request}),...(signal?{signal}:{})});
  if(!response.ok)throw Error("CHART_INTELLIGENCE_UNAVAILABLE");
  const raw:unknown=await response.json();
  const result=parseChartIntelligence(raw,request);
  const serverReview=review?parseServerContextReview(obj(raw)?.["server_review"]):null;
  if(!result||review&&(!serverReview||result.status!=="REFERENCE_ONLY"))throw Error("CHART_INTELLIGENCE_INVALID");
  return {...result,financialReference:projectChartFinancialReference(result,request),serverReview};
}


/** Explicit public-market reference only; no browser candles, private objects,
 * prompts, account identifiers or portfolio data accepted by this action. */
export function parseServerContextReviewRequest(value:unknown,now=Date.now()):ChartIntelligenceRequest|null{
 const p=obj(value);
 const keys=["version","request_id","venue","market_type","instrument","base","quote","timeframe","anchor_close_ms","replay","intent","consent_to_reference"];
 if(!p||Object.keys(p).length!==keys.length||keys.some(k=>!Object.hasOwn(p,k))||
  p["version"]!==CHART_INTELLIGENCE_VERSION||p["consent_to_reference"]!==true||
  typeof p["request_id"]!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(p["request_id"])||
  !ts(now)||!ts(p["anchor_close_ms"])||p["anchor_close_ms"]>now||now-p["anchor_close_ms"]>8*86400000||
  p["replay"]!==false||p["intent"]!=="REFERENCE"||!["BTC","ETH","SOL"].includes(String(p["base"]))||
  !["1m","3m","5m","15m","30m","1h","2h","4h","8h","12h","1d","1w","1M"].includes(String(p["timeframe"])))return null;
 const base=p["base"];
 if(typeof base!=="string"||typeof p["timeframe"]!=="string"||
  !(p["venue"]==="hyperliquid"&&p["market_type"]==="perp"&&p["quote"]==="USD"&&p["instrument"]===base||
    p["venue"]==="binance"&&(p["market_type"]==="spot"||p["market_type"]==="perp")&&p["quote"]==="USDT"&&p["instrument"]===base+"USDT"))return null;
 const {consent_to_reference:_,...request}=p;
 return request as ChartIntelligenceRequest;
}
export type ServerContextReview={version:"server-context-review-v1";mode:"RULE_BASED";status:"PARTIAL"|"REFERENCE_COVERAGE";
 chartEvidence:"NOT_TRANSMITTED";marketEvidence:"INDEPENDENT_REFERENCE";officialEyeCount:number|null;
 eyeRelation:"CURRENT_ONLY"|"UNAVAILABLE";historicalJoin:false;causalAttribution:false;authorizesTrade:false;decision:"WAIT"};
/** Called with the authenticated upstream receipt and an optional rights-admitted
 * server EYE projection. Deliberately no historical or causal join. */
export function buildServerContextReview(value:unknown,request:ChartIntelligenceRequest,eye:unknown,now:number){
 const r=parseChartIntelligence(value,request,now);
 if(!ts(now)||!r||r.status!=="REFERENCE_ONLY"||!r.evidence||r.as_of_ms>now||now-r.evidence.observed_ms>=7200000||!projectChartFinancialReference(r,request,now))return null;
 const e=obj(eye),w=obj(e?.["world"]);
 const publications=w?.["publications"];
 const observed=e?.["version"]==="eye-world-context-v1"&&e["scope"]==="OFFICIAL_PUBLICATION_METADATA_ONLY"&&
  e["state"]==="SOURCE_BACKED"&&e["causalAttribution"]===false&&e["authorizesTrade"]===false&&
  w?.["version"]==="financial-world-v1"&&w["causalAttribution"]===false&&w["authorizesTrade"]===false&&
  ts(w["cutoffMs"])&&w["cutoffMs"]<=now&&now-w["cutoffMs"]<=120000&&Array.isArray(publications)&&publications.length>0&&publications.length<=100&&
  publications.every(item=>{const p=obj(item);return !!p&&ts(p["sourceTimeMs"])&&ts(p["availableMs"])&&p["sourceTimeMs"]<=p["availableMs"]&&p["availableMs"]<=Number(w["cutoffMs"]);});
 const review:ServerContextReview={version:"server-context-review-v1",mode:"RULE_BASED",status:observed?"REFERENCE_COVERAGE":"PARTIAL",
  chartEvidence:"NOT_TRANSMITTED",marketEvidence:"INDEPENDENT_REFERENCE",officialEyeCount:observed?publications.length:null,
  eyeRelation:observed?"CURRENT_ONLY":"UNAVAILABLE",historicalJoin:false,causalAttribution:false,authorizesTrade:false,decision:"WAIT"};
 // Whitelist response fields rather than echoing any extra upstream data.
 return {version:r.version,request_id:r.request_id,status:r.status,as_of_ms:r.as_of_ms,decision:r.decision,
  grants_execution_authority:false,can_create_watch:false,can_overlay:false,
  requested_scope:Object.fromEntries(fields.map(k=>[k,request[k]])),
  evidence:{scope:{instrument:r.evidence.scope.instrument,venue:"binance_us",market_type:"spot",timeframe:"1h",quote:"USDT"},
   id:r.evidence.id,artifact_id:r.evidence.artifact_id,observed_ms:r.evidence.observed_ms,available_ms:r.evidence.available_ms},
  reference:r.reference,server_review:review};
}
export function parseServerContextReview(value:unknown):ServerContextReview|null{
 const r=obj(value);
 if(!r||Object.keys(r).length!==11||r["version"]!=="server-context-review-v1"||r["mode"]!=="RULE_BASED"||
  r["chartEvidence"]!=="NOT_TRANSMITTED"||r["marketEvidence"]!=="INDEPENDENT_REFERENCE"||
  r["historicalJoin"]!==false||r["causalAttribution"]!==false||r["authorizesTrade"]!==false||r["decision"]!=="WAIT")return null;
 const count=r["officialEyeCount"];
 if(r["status"]==="PARTIAL"&&r["eyeRelation"]==="UNAVAILABLE"&&count===null||
  r["status"]==="REFERENCE_COVERAGE"&&r["eyeRelation"]==="CURRENT_ONLY"&&typeof count==="number"&&Number.isSafeInteger(count)&&count>0&&count<=100)
  return r as ServerContextReview;
 return null;
}
