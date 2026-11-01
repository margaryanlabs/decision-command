/**
 * PUBLIC VETO ENGINE READ MODEL — presentation only.
 * The original VETO worker publishes these rows. This module never runs
 * research models, predicts admission, or authorizes order execution.
 */
import { evidenceFresh, ADMISSION_MAX_AGE_MS, HEARTBEAT_MAX_AGE_MS, SAFETY_MAX_AGE_MS, timestampMs, finiteRange } from "./evidence-freshness.ts";
import { trustedAdmission } from "./decision-presentation.ts";
import { canonicalInstrumentId, isProductionDecisionSymbol } from "./instrument-identity.ts";
import type { TradeAdmissionSnapshot } from "../data/intelligence/use-trade-admission.ts";
import type { MarketStateSnapshot } from "../data/intelligence/use-market-state.ts";
import type { MarketSafetySnapshot } from "../data/intelligence/use-market-safety.ts";
import type { RuntimeHealth } from "../data/intelligence/use-runtime-health.ts";
import type { MultimodelConsensusRow } from "../data/intelligence/use-multimodel-live.ts";

export type EngineSourceState="OBSERVED"|"DEGRADED"|"OFFLINE";
export type EngineReadOnlyPacket={
  symbol:string;
  state:EngineSourceState;
  reason:string;
  checkedAt:number;
  /** Hard deadline of the earliest required source, not merely when HTTP returned. */
  validUntil:number;
  workerHeartbeatAt:number|null;
  workerStatus:string|null;
  marketState:string|null;
  marketStateAt:number|null;
  safetyVerdict:string|null;
  safetyScore:number|null;
  safetyAt:number|null;
  admission:{
    status:"FRESH_PUBLICATION"|"UNVERIFIED";
    // Published evidence only, never a current executable instruction.
    observedAction:string|null;
    at:number|null;
    evidenceCoverage:number|null;
    modelVersion:string|null;
  };
  consensus:{
    state:"READY"|"INSUFFICIENT"|"STALE"|"UNAVAILABLE";
    at:number|null;
    activeProviders:string[];
    disagreement:number|null;
  };
  executionEnabled:false;
  source:"VETO_PUBLIC_READ_MODEL";
};
export type EngineReadRows={
  runtime:readonly RuntimeHealth[]|null;
  state:readonly MarketStateSnapshot[]|null;
  safety:readonly MarketSafetySnapshot[]|null;
  admission:readonly TradeAdmissionSnapshot[]|null;
  consensus:readonly MultimodelConsensusRow[]|null;
};
const recent=<T extends {event_ts:string;symbol:string}>(rows:readonly T[]|null,symbol:string):T|null=>
 (rows??[]).filter(row=>row?.symbol?.toUpperCase()===symbol)
  .sort((a,b)=>(timestampMs(b.event_ts)??0)-(timestampMs(a.event_ts)??0))[0]??null;
const safeStr=(value:unknown,max=90)=>typeof value==="string"?value.slice(0,max):null;
const strings=(raw:unknown,max=3)=>Array.isArray(raw)?
 raw.filter((v):v is string=>typeof v==="string"&&v.length<=60).slice(0,max):[];
/** Fail closed: do not call this a live VETO decision without an independently fresh quote. */
export function projectEngineReadOnly(symbolRaw:string,rows:EngineReadRows,now:number):EngineReadOnlyPacket {
 const symbol=symbolRaw.trim().toUpperCase();
 if(!isProductionDecisionSymbol(symbol))throw new Error("ENGINE_SYMBOL_NOT_ALLOWED");
 const worker=[...(rows.runtime??[])].sort((a,b)=>
  (timestampMs(b.heartbeat_at)??0)-(timestampMs(a.heartbeat_at)??0))[0]??null;
 const heartbeatAt=timestampMs(worker?.heartbeat_at)??null;
 const heartFresh=worker?.status==="HEALTHY"&&evidenceFresh(worker.heartbeat_at,now,HEARTBEAT_MAX_AGE_MS);
 const market=recent(rows.state,symbol);
 const safety=recent(rows.safety,symbol);
 const stateFresh=market!==null&&evidenceFresh(market.event_ts,now,SAFETY_MAX_AGE_MS)&&
  (market.market_state==="NO_DATA" || (
   finiteRange(market.data_quality_score,0,100)&&
   ["GOOD","DEGRADED"].includes(market.data_quality_status)&&
   ["READY","OBSERVE","WAIT","VETO"].includes(market.market_state)
  ));
 const safetyFresh=safety!==null&&evidenceFresh(safety.event_ts,now,SAFETY_MAX_AGE_MS)&&
   finiteRange(safety.safety_score,0,100)&&
   ["CLEAN","CAUTION","HIGH_RISK","VETO"].includes(safety.verdict);
 const allCoreReadable=rows.runtime!==null&&rows.state!==null&&rows.safety!==null&&rows.admission!==null;
 const source:EngineSourceState=!heartFresh?"OFFLINE":!allCoreReadable||!stateFresh||!safetyFresh?"DEGRADED":"OBSERVED";
 const reason=rows.runtime===null?"READ_MODEL_UNREACHABLE":
  !heartFresh?"WORKER_HEARTBEAT_MISSING_OR_STALE":
  !allCoreReadable?"READ_MODEL_UNREACHABLE":
  !stateFresh?"MARKET_STATE_MISSING_OR_STALE":
  !safetyFresh?"SAFETY_MISSING_OR_STALE":"FRESH_PUBLIC_EVIDENCE";
 // The LATEST observation for each direction wins, including an explicit WAIT
 // or VETO. An older ENTER must never be resurrected merely because the most
 // recent WAIT fails trustedAdmission or the API returns multiple rows.
 const latestPerDirection=new Map<"long"|"short",TradeAdmissionSnapshot>();
 for(const candidate of [...(rows.admission??[])]
   .filter(a=>a?.symbol?.toUpperCase()===symbol&&
     (a.direction==="long"||a.direction==="short"))
   .sort((a,b)=>(timestampMs(b.event_ts)??-Infinity)-
                (timestampMs(a.event_ts)??-Infinity))){
   if(!latestPerDirection.has(candidate.direction))
     latestPerDirection.set(candidate.direction,candidate);
 }
 const selected=[...latestPerDirection.values()];
 // A trusted publication is still not an execution permit. In particular,
 // any later WAIT or VETO supersedes a historical ENTER for that direction.
 const trustedRows=source==="OBSERVED"&&market?.market_state==="READY"&&
   safety?.verdict==="CLEAN"?selected.filter(a=>trustedAdmission(a,now)):[];
 const conflicting=trustedRows.some(a=>a.action==="ENTER_LONG")&&
   trustedRows.some(a=>a.action==="ENTER_SHORT");
 const admission=conflicting?null:
   trustedRows.find(a=>a.action==="VETO")??
   trustedRows.find(a=>a.action==="WAIT")??
   trustedRows[0]??null;
 // The consensus view may return several versions; use only the newest
 // observed one and never accidentally promote an older READY row.
 const consensusRow=[...(rows.consensus??[])]
  .filter(c=>c?.instrument_id===canonicalInstrumentId(symbol))
  .sort((a,b)=>(timestampMs(b.observed_at)??-Infinity)-
               (timestampMs(a.observed_at)??-Infinity))[0]??null;
 const consensusAt=timestampMs(consensusRow?.observed_at)??null;
 const consensusFresh=source==="OBSERVED"&&rows.consensus!==null&&consensusRow!==null&&
   evidenceFresh(consensusRow.observed_at,now,15*60_000);
 // A single published model cannot be advertised as verified multimodel
 // consensus, even when an upstream row is incorrectly labeled READY.
 const consensusProviders=consensusFresh?strings(consensusRow?.active_providers,8)
   .map(value=>value.toUpperCase()):[];
 const consensusReady=consensusFresh&&consensusRow?.state==="READY"&&
   consensusProviders.includes("VETO_CORE")&&consensusProviders.includes("KRONOS")&&
   finiteRange(consensusRow?.disagreement_score,0,100);
 // The UI must not claim a fresh Engine source until its HTTP packet expires
 // if heartbeat, safety or market state evidence expires sooner. Strictly
 // exclude the exact expiry boundary (timestamps have no grace beyond it).
 const requiredDeadlines=source==="OBSERVED"?[
   (heartbeatAt??-Infinity)+HEARTBEAT_MAX_AGE_MS,
   (timestampMs(market?.event_ts)??-Infinity)+SAFETY_MAX_AGE_MS,
   (timestampMs(safety?.event_ts)??-Infinity)+SAFETY_MAX_AGE_MS,
 ]:[];
 // Supplemental claims have their own deadlines. Do not continue displaying
 // an expired admission or consensus just because the worker is still healthy.
 if(admission){
   requiredDeadlines.push((timestampMs(admission.event_ts)??-Infinity)+ADMISSION_MAX_AGE_MS);
   requiredDeadlines.push(timestampMs(admission.expires_at)??-Infinity);
 }
 if(consensusReady)requiredDeadlines.push((consensusAt??-Infinity)+15*60_000);
 const validUntil=Math.min(now+25_000,...requiredDeadlines);
 return {
  symbol,state:source,reason,checkedAt:now,validUntil,
  workerHeartbeatAt:heartbeatAt,workerStatus:safeStr(worker?.status)??null,
  marketState:source==="OBSERVED"?safeStr(market?.market_state):null,
  marketStateAt:source==="OBSERVED"?timestampMs(market?.event_ts)??null:null,
  safetyVerdict:source==="OBSERVED"?safeStr(safety?.verdict):null,
  safetyScore:source==="OBSERVED"&&finiteRange(safety?.safety_score,0,100)?safety!.safety_score:null,
  safetyAt:source==="OBSERVED"?timestampMs(safety?.event_ts)??null:null,
  admission:{
   status:admission?"FRESH_PUBLICATION":"UNVERIFIED",
   observedAction:admission?safeStr(admission.action):null,
   at:admission?timestampMs(admission.event_ts):null,
   evidenceCoverage:admission&&finiteRange(admission.evidence_coverage,0,100)?admission.evidence_coverage:null,
   modelVersion:admission?safeStr(admission.model_version):null,
  },
  consensus:{
   state:consensusReady?"READY":consensusFresh?"INSUFFICIENT":consensusAt!==null?"STALE":"UNAVAILABLE",
   at:consensusAt,
   activeProviders:consensusProviders,
   disagreement:consensusReady?consensusRow!.disagreement_score:null,
  },
  executionEnabled:false,
  source:"VETO_PUBLIC_READ_MODEL",
 };
}

/** A packet is verifiable only while its underlying required publications remain fresh. */
export function freshEnginePacket(packet:EngineReadOnlyPacket|null,now:number):packet is EngineReadOnlyPacket{
 return packet!==null&&Number.isFinite(now)&&Number.isFinite(packet.checkedAt)&&
  Number.isFinite(packet.validUntil)&&
  packet.checkedAt<=now+1_000&&packet.checkedAt>=now-25_000&&
  packet.validUntil>now;
}

/**
 * Source AI selection gate. A transport error may preserve a previous
 * same-symbol, still-fresh publication; a received response is authoritative:
 * a stale, wrong-symbol or invalid publication clears the displayed packet.
 * New OFFLINE / DEGRADED responses therefore always supersede OBSERVED.
 */
export function selectFreshEnginePublication(
  previous:EngineReadOnlyPacket|null,
  received:EngineReadOnlyPacket|null,
  expectedSymbol:string,
  now:number,
  mode:"RECEIVED"|"TRANSPORT_ERROR",
):EngineReadOnlyPacket|null{
 const trusted=(packet:EngineReadOnlyPacket|null)=>freshEnginePacket(packet,now)&&
   packet.source==="VETO_PUBLIC_READ_MODEL" &&
   packet.symbol===expectedSymbol &&
   packet.executionEnabled===false;
 if(mode==="RECEIVED")return trusted(received)?received:null;
 return trusted(previous)?previous:null;
}

/** Explanations never upgrade publication freshness into execution permission. */
export function explainEngineReadOnly(packet:EngineReadOnlyPacket,ru:boolean):string{
 const stamp=(t:number|null)=>t===null?"—":new Date(t).toISOString().slice(0,19)+" UTC";
 if(packet.state!=="OBSERVED"){
  return ru?
   `VETO / ${packet.symbol}: свежая работа оригинального движка не подтверждена. Статус ${packet.state}; причина ${packet.reason}. Последний heartbeat: ${stamp(packet.workerHeartbeatAt)}. Система не может подтвердить направление, точку входа, SL/TP или рыночный прогноз. Проверить публикацию и рабочий процесс после восстановления read-model.`:
   `VETO / ${packet.symbol}: original engine freshness is unverified. State ${packet.state}; reason ${packet.reason}. Last heartbeat: ${stamp(packet.workerHeartbeatAt)}. No direction, entry, SL/TP or forecast is confirmed. Recheck the worker and published read model.`;
 }
 const observed=packet.admission.status==="FRESH_PUBLICATION"?
  (ru?`Опубликованная оценка admission: ${packet.admission.observedAction} (${stamp(packet.admission.at)}). Это только наблюдение, а не торговый допуск в Telegram.`:
      `Published admission observation: ${packet.admission.observedAction} (${stamp(packet.admission.at)}). Observation only, not Telegram trading admission.`):
  (ru?"Публикация Trade Admission для этого актива не подтверждена.":"Trade Admission publication is not verified for this asset.");
 return ru?
  `VETO / ${packet.symbol}: рабочий процесс публикует свежие результаты. Market State: ${packet.marketState??"—"}; Safety: ${packet.safetyVerdict??"—"} (${packet.safetyScore??"—"}/100); Multimodel: ${packet.consensus.state}. ${observed} Независимая свежая цена и разрешение торговли не проверены. Движок здесь используется только для чтения.`:
  `VETO / ${packet.symbol}: fresh worker publications observed. Market State: ${packet.marketState??"—"}; Safety: ${packet.safetyVerdict??"—"} (${packet.safetyScore??"—"}/100); Multimodel: ${packet.consensus.state}. ${observed} Independent fresh price and execution authority are not verified. Read-only engine evidence.`;
}
