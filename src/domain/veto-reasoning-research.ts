import {researchCrypto} from "./veto-crypto-research.ts";
import {decodeReply,record,type Asset} from "./veto-ai-dialogue.ts";
import {researchCrossMarket,type CrossMarketResearch} from "./veto-cross-market-research.ts";
import type {FinancialContextV1} from "./veto-financial-context";
import type {WorldModel} from "./veto-financial-world";

/** Reconcile the existing Python financial_reasoning.synthesize contract,
 * not a second reasoning engine. Trusted server inputs only; no raw-source
 * verification, causal inference, private memory or external model invocation.
 */
type Direction="UP"|"DOWN"|"FLAT";
type Conflict="FOUR_HOUR_VS_DAILY"|"HOURLY_VS_DAILY"|"REGIME_VS_DAILY";
const requiredMissing=["VALIDATED_EDGE","CALIBRATED_PROBABILITY","EXECUTION_COSTS","RISK_MANDATE","CAUSAL_EVIDENCE"] as const;
export type ReasoningResearch={version:"financial-reasoning-projection-v1";state:"DESCRIPTIVE_ONLY"|"UNAVAILABLE";reason:string;
 instrumentId:string|null;receiptId:string|null;cutoffMs:number|null;
 directions:{hour1:Direction;hour4:Direction;hour24:Direction}|null;contradictions:Conflict[];
 conclusion:"DIRECTION_CONFLICT"|"NO_DIRECTION"|"DIRECTIONAL_OBSERVATION_ONLY"|null;
 supplemental:CrossMarketResearch["links"];missing:readonly string[];
 independentDirectionalSources:0|1;probability:null;expectedValue:null;decision:"WAIT";authorizesTrade:false};
const finite=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
const direction=(v:number):Direction=>v>0?"UP":v<0?"DOWN":"FLAT";
const equals=(a:unknown,b:readonly string[])=>Array.isArray(a)&&a.length===b.length&&a.every((v,i)=>v===b[i]);

export function reconcileFinancialReasoning(context:FinancialContextV1,world:WorldModel,rawReply:unknown,rawCross:unknown=null):ReasoningResearch{
 const market=researchCrypto(context,rawReply);
 const blank:ReasoningResearch={version:"financial-reasoning-projection-v1",state:"UNAVAILABLE",reason:"MISSING_MARKET",
  instrumentId:market.instrumentId,cutoffMs:market.cutoffMs,receiptId:null,directions:null,contradictions:[],conclusion:null,
  supplemental:[],missing:requiredMissing,independentDirectionalSources:0,probability:null,expectedValue:null,decision:"WAIT",authorizesTrade:false};
 if(market.state!=="OBSERVED"||!market.snapshot||!market.receiptId)return blank;
 if(world?.version!=="financial-world-v1"||world.cutoffMs!==context.cutoffMs||world.causalAttribution!==false||world.authorizesTrade!==false||
  !Array.isArray(world.instruments)||world.instruments.length>256)return {...blank,reason:"INVALID_WORLD"};
 const matches=world.instruments.filter(i=>i.id===market.instrumentId),o=context.observation;
 const item=matches[0],w=item?.observation;
 if(matches.length!==1||!item||item.state!=="OBSERVED"||item.kind!==context.instrument.kind||item.symbol!==context.instrument.symbol||
  item.venue!==context.instrument.venue||item.currency!==context.instrument.currency||!o||!w||
  w.instrumentId!==o.instrumentId||w.evidenceId!==o.evidenceId||w.source!==o.source||w.observedMs!==o.observedMs||
  w.availableMs!==o.availableMs||w.interval!==o.interval||w.observationKind!==o.observationKind)
  return {...blank,reason:"WORLD_RECEIPT_MISMATCH"};
 const reply=decodeReply(rawReply,(context.instrument.baseCurrency+"USDT") as Asset);
 const m=reply?.evidence.find(e=>e.tool==="market")?.payload,c=reply?.evidence.find(e=>e.tool==="challenge")?.payload;
 const r=record(c?.["reasoning"]),f=record(m?.["facts"]),rf=record(r?.["facts"]),scope=record(r?.["scope"]);
 if(market.challenge!=="UNPROVEN"||!r||!f||!rf||!scope||r["version"]!=="financial-reasoning-v1"||
  r["evidence_id"]!==market.receiptId||r["observed_ms"]!==market.snapshot.observedMs||r["as_of_ms"]!==context.cutoffMs||
  scope["instrument"]!==context.instrument.baseCurrency+"USDT"||scope["venue"]!=="binance_us"||scope["market_type"]!=="spot"||
  scope["quote"]!=="USDT"||scope["timeframe"]!=="1h"||r["decision"]!=="WAIT"||r["grants_execution_authority"]!==false||
  r["evidence_sufficiency"]!=="DESCRIPTIVE_ONLY"||r["independent_directional_sources"]!==1||r["probability"]!==null||r["expected_value"]!==null||
  !equals(r["missing"],requiredMissing)||!equals(r["alternative_scenarios"],["UP_FIRST","DOWN_FIRST","NO_EXIT"]))
  return {...blank,reason:"MISSING_OR_INVALID_REASONING"};
 const ret4=f["last_complete_4h_return_pct"],end4=f["last_complete_4h_end_ms"];
 if(!finite(ret4)||ret4<=-100||end4!==Math.floor(market.snapshot.observedMs/14400000)*14400000)
  return {...blank,reason:"INVALID_FOUR_HOUR_OBSERVATION"};
 const d1=direction(market.snapshot.return1h),d4=direction(ret4),d24=direction(market.snapshot.return24h);
 if(rf["direction_1h"]!==d1||rf["direction_4h"]!==d4||rf["direction_24h"]!==d24||
  m?.["alignment"]!==(d4===d24?"ALIGNED":"CONFLICT")||record(c?.["hypothesis"])?.["direction"]!==d24||
  (rf["regime"]!==undefined&&rf["regime"]!==market.regime?.trend))return {...blank,reason:"INCONSISTENT_FACTS"};
 const contradictions:Conflict[]=[];
 if(d4!==d24)contradictions.push("FOUR_HOUR_VS_DAILY");
 if(d1!==d24)contradictions.push("HOURLY_VS_DAILY");
 if((rf["regime"]==="TREND_UP"&&d24==="DOWN")||(rf["regime"]==="TREND_DOWN"&&d24==="UP"))contradictions.push("REGIME_VS_DAILY");
 const conclusion=contradictions.length?"DIRECTION_CONFLICT":d24==="FLAT"?"NO_DIRECTION":"DIRECTIONAL_OBSERVATION_ONLY";
 if(!equals(r["contradictions"],contradictions)||r["conclusion"]!==conclusion)return {...blank,reason:"INCONSISTENT_CONCLUSION"};
 const snapshot=market.snapshot;
 const cross=researchCrossMarket(world,rawCross);
 const supplemental=cross.anchorId===market.instrumentId?cross.links.filter(l=>{
  const first=l.windows[0];
  return l.leftReceiptId===market.receiptId&&first?.endMs===snapshot.observedMs&&
   Math.abs(first.leftReturnPct-snapshot.return24h)<=1e-7*Math.max(1,Math.abs(snapshot.return24h));
 }):[];
 return {...blank,state:"DESCRIPTIVE_ONLY",reason:"NONE",receiptId:market.receiptId,
  directions:{hour1:d1,hour4:d4,hour24:d24},contradictions,conclusion,supplemental,independentDirectionalSources:1};
}
