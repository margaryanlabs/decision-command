import {ASSETS,decodeReply,replyOverview,record,type Asset} from "./veto-ai-dialogue.ts";
import type {ResearchInstrument} from "../../.pinned-source/src/domain/veto-global-instrument-registry";
import {projectFinancialContext,type FinancialContextV1} from "./veto-financial-context.ts";

/** Bridge the existing Binance.US USDT pilot only. Never silently translate a
 * Kraken/Coinbase USD listing or a Binance perpetual to this spot context.
 * The reply must originate from the authenticated, replay-verified server path.
 * This projection is not itself raw-source or actor verification.
 */
export function pilotCryptoInstrument(symbol:unknown):ResearchInstrument|null{
 if(typeof symbol!=="string"||!ASSETS.includes(symbol as Asset))return null;
 const base=symbol.slice(0,-4);
 return {id:"spot:binance_us:"+symbol,symbol:base,kind:"crypto_spot",venue:"Binance.US Spot",
  currency:"USDT",timezone:"UTC",baseCurrency:base,mic:null,issuerCountry:null,sector:null,underlying:null,twelveSymbol:null,twelveMic:null};
}
const hour=3600000;
const hash=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const stamp=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=1e12&&v<=4102444800000;
const finite=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
type Regime={trend:string;structure:string;volatilityState:string;efficiency24h:number};
export type CryptoResearch={version:"crypto-research-v1";state:"OBSERVED"|"UNAVAILABLE";reason:string;instrumentId:string|null;
 receiptId:string|null;artifactId:string|null;cutoffMs:number|null;
 snapshot:{close:number;return1h:number;return24h:number;observedMs:number}|null;
 regime:Regime|null;challenge:"UNPROVEN"|"UNAVAILABLE";memory:"EVIDENCE_BOUND"|"UNAVAILABLE";
 microstructure:"SEPARATE_SCOPE_REQUIRED";derivatives:"SEPARATE_SCOPE_REQUIRED";decision:"WAIT";authorizesTrade:false};

export function researchCrypto(context:FinancialContextV1,raw:unknown):CryptoResearch{
 const i=context?.instrument;
 const symbol=typeof i?.baseCurrency==="string"?i.baseCurrency+"USDT":"";
 const pilot=pilotCryptoInstrument(symbol);
 const valid=context?.version==="financial-context-v1"&&context.authorizesTrade===false&&!!pilot&&
  i.id===pilot.id&&i.symbol===pilot.symbol&&i.kind===pilot.kind&&i.venue===pilot.venue&&i.currency==="USDT"&&stamp(context.cutoffMs);
 const blank:CryptoResearch={version:"crypto-research-v1",state:"UNAVAILABLE",reason:"INVALID_SCOPE",instrumentId:valid?i.id:null,
  receiptId:null,artifactId:null,cutoffMs:valid?context.cutoffMs:null,snapshot:null,regime:null,challenge:"UNAVAILABLE",memory:"UNAVAILABLE",
  microstructure:"SEPARATE_SCOPE_REQUIRED",derivatives:"SEPARATE_SCOPE_REQUIRED",decision:"WAIT",authorizesTrade:false};
 if(!valid)return blank;
 const o=context.observation;
 if(context.dataState!=="OBSERVED"||o?.source!=="binance_us_spot_klines"||o.observationKind!=="CLOSED_BAR"||o.interval!=="1h"||
  o.instrumentId!==i.id||!hash(o.evidenceId)||!stamp(o.observedMs)||!stamp(o.availableMs)||o.observedMs%hour!==0||
  o.observedMs>o.availableMs||o.availableMs>context.cutoffMs||context.cutoffMs-o.observedMs>=2*hour)
  return {...blank,reason:"UNVERIFIED_RECEIPT"};
 const reply=decodeReply(raw,symbol as Asset);
 if(!reply)return {...blank,reason:"INVALID_REPLY"};
 if(reply.research&&reply.research.as_of_ms!==context.cutoffMs)return {...blank,reason:"INVALID_REPLY"};
 const common=reply.evidence.filter(e=>["market","challenge","memory"].includes(e.tool)&&["OBSERVED","HISTORICAL_STALE"].includes(String(e.payload["state"])));
 const market=common.find(e=>e.tool==="market")?.payload;
 if(!market||!hash(market["artifact_id"]))return {...blank,reason:"MISSING_MARKET"};
 for(const {payload:p} of common){
  const scope=record(p["context"]);
  if(p["state"]!=="OBSERVED"||p["evidence_id"]!==o.evidenceId||p["artifact_id"]!==market["artifact_id"]||
   p["observed_ms"]!==o.observedMs||p["available_ms"]!==o.availableMs||scope?.["instrument"]!==symbol||
   scope["venue"]!=="binance_us"||scope["market_type"]!=="spot"||scope["timeframe"]!=="1h"||scope["quote"]!=="USDT")
   return {...blank,reason:"CONFLICTING_COMMON_EVIDENCE"};
 }
 if(market["decision"]!=="WAIT")return {...blank,reason:"INVALID_REPLY"};
 const snapshot=replyOverview(reply).snapshot;
 if(!snapshot||snapshot.stale||snapshot.observedMs!==o.observedMs||snapshot.close<=0)return {...blank,reason:"INVALID_MARKET"};
 const r=record(market["market_regime"]);
 let regime:Regime|null=null;
 if(r&&r["version"]==="closed-bar-regime-v1"&&r["evidence_id"]===o.evidenceId&&r["observed_ms"]===o.observedMs&&
  r["decision"]==="WAIT"&&r["grants_execution_authority"]===false&&r["liquidity_status"]==="NOT_MEASURED"&&
  typeof r["trend"]==="string"&&["TREND_UP","TREND_DOWN","FLAT","RANGE_LIKE","MIXED"].includes(r["trend"])&&
  typeof r["structure"]==="string"&&["HIGHER_HIGH_HIGHER_LOW","LOWER_HIGH_LOWER_LOW","INSIDE_OR_EQUAL","OUTSIDE","MIXED"].includes(r["structure"])&&
  typeof r["volatility_state"]==="string"&&["EXPANDING","CONTRACTING","COMPARABLE","BASELINE_ZERO"].includes(r["volatility_state"])&&
  finite(r["efficiency_24h"])&&r["efficiency_24h"]>=0&&r["efficiency_24h"]<=1)
  regime={trend:r["trend"],structure:r["structure"],volatilityState:r["volatility_state"],efficiency24h:r["efficiency_24h"]};
 const challenge=common.find(e=>e.tool==="challenge")?.payload,memory=common.find(e=>e.tool==="memory")?.payload;
 return {...blank,state:"OBSERVED",reason:"NONE",receiptId:o.evidenceId,artifactId:market["artifact_id"],
  snapshot:{close:snapshot.close,return1h:snapshot.return1h,return24h:snapshot.return24h,observedMs:snapshot.observedMs},
  regime,challenge:challenge?.["decision"]==="WAIT"&&challenge["risk_authority"]===false&&record(challenge["hypothesis"])?.["status"]==="UNPROVEN"?"UNPROVEN":"UNAVAILABLE",
  memory:memory?.["quality_claim"]==="NOT_ESTABLISHED"?"EVIDENCE_BOUND":"UNAVAILABLE"};
}

/** Shared web/mobile receipt adapter for a newly received public dialogue.
 * The receive clock is not a market observation or proof of server archive
 * integrity. For deep research use its earlier validated cutoff. No reuse
 * of historical conversations as live evidence and no new network calls.
 */
export function projectReceivedCryptoResearch(raw:unknown,symbol:unknown,receivedMs:number){
 const instrument=pilotCryptoInstrument(symbol);
 if(!instrument||!stamp(receivedMs))return null;
 const decoded=decodeReply(raw,symbol as Asset);
 if(!decoded)return null;
 const cutoff=decoded.research?.as_of_ms??receivedMs;
 if(cutoff>receivedMs||receivedMs-cutoff>120000)return null;
 const market=decoded.evidence.find(e=>e.tool==="market")?.payload;
 if(!market||market["state"]!=="OBSERVED")return null;
 const evidenceId=market["evidence_id"],observedMs=market["observed_ms"],availableMs=market["available_ms"];
 if(!hash(evidenceId)||!stamp(observedMs)||!stamp(availableMs))return null;
 const context=projectFinancialContext(instrument,cutoff,{instrumentId:instrument.id,source:"binance_us_spot_klines",
  evidenceId,observedMs,availableMs,interval:"1h",observationKind:"CLOSED_BAR"},
  {source:"binance_us_spot_klines",allowed:true,maxAgeMs:7200000});
 const research=researchCrypto(context,raw);
 if(research.state!=="OBSERVED"||!research.snapshot||receivedMs-observedMs>=2*hour)return null;
 return {version:"received-crypto-research-v1" as const,clockBasis:decoded.research?"SERVER_RESEARCH_CUTOFF" as const:"CLIENT_RECEIPT_TIME" as const,
  receivedMs,context,research,sourceVerification:"SERVER_REPORTED" as const,authorizesTrade:false as const};
}
