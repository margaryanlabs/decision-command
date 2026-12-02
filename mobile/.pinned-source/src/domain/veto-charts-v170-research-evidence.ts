/**
 * VETO Charts V170 — local, point-in-time research evidence registry.
 *
 * A SHA-256 digest detects accidental changes to a downloaded snapshot.
 * It is NOT an exchange signature, server ledger, prospective registration,
 * validated alpha, trade instruction or an immutable storage guarantee.
 * The V122 server owner-evidence and V140 Paper ledger remain independent.
 */
import {
  evaluateV168Strategy,
  V168_RESEARCH_RULES,
  type V168ResearchInput,
  type V168ProtocolResult,
  type V168Strategy,
} from "./veto-charts-v168-strategy-research.ts";

export const V170_REGISTRY_VERSION = "VETO_CHARTS_RESEARCH_REGISTRY_V170" as const;
export const V170_RECEIPT_KIND = "VETO_CHARTS_LOCAL_RESEARCH_EVIDENCE_V170" as const;
export type V170RegistryRecord = {
  id: "VETO_ADAPTIVE_TREND" | "VETO_CONFIRMED_BREAKOUT";
  protocol: V168Strategy;
  implementation: "V168_RESEARCH_1";
  evidenceFormat: typeof V170_RECEIPT_KIND;
  stage: "RESEARCH_ONLY";
  timeframes: readonly ["1d", "4h"];
  parameters: typeof V168_RESEARCH_RULES;
  hasIndependentOutOfSample: false;
  hasProspectiveServerRecord: false;
  liveEligible: false;
};
export const V170_STRATEGY_REGISTRY: readonly V170RegistryRecord[] = Object.freeze([
  Object.freeze({
    id:"VETO_ADAPTIVE_TREND",
    protocol:"ADAPTIVE_TREND" as const,
    implementation:"V168_RESEARCH_1" as const,
    evidenceFormat:V170_RECEIPT_KIND,
    stage:"RESEARCH_ONLY" as const,
    timeframes:Object.freeze(["1d","4h"] as const),
    parameters:V168_RESEARCH_RULES,
    hasIndependentOutOfSample:false as const,
    hasProspectiveServerRecord:false as const,
    liveEligible:false as const,
  }),
  Object.freeze({
    id:"VETO_CONFIRMED_BREAKOUT",
    protocol:"CONFIRMED_BREAKOUT" as const,
    implementation:"V168_RESEARCH_1" as const,
    evidenceFormat:V170_RECEIPT_KIND,
    stage:"RESEARCH_ONLY" as const,
    timeframes:Object.freeze(["1d","4h"] as const),
    parameters:V168_RESEARCH_RULES,
    hasIndependentOutOfSample:false as const,
    hasProspectiveServerRecord:false as const,
    liveEligible:false as const,
  }),
]);
export function v170StrategyRecord(protocol: V168Strategy): V170RegistryRecord | null {
  return V170_STRATEGY_REGISTRY.find(item=>item.protocol===protocol)??null;
}

export type V170ResearchReceipt = {
  kind: typeof V170_RECEIPT_KIND;
  registryVersion: typeof V170_REGISTRY_VERSION;
  decisionId: string;
  sha256: string;
  rulesSha256: string;
  sourceSha256: string;
  registryId: V170RegistryRecord["id"];
  implementation: "V168_RESEARCH_1";
  stage: "RESEARCH_ONLY";
  // Captured input includes the *actual research candles*, not a fake fill.
  // It can be independently re-evaluated against the declared algorithm version.
  input: V168ResearchInput;
  evaluation: V168ProtocolResult;
  sourceBound: true;
  localSnapshotOnly: true;
  persistedToOwnerLedger: false;
  independentExchangeAttestation: false;
  prospectiveServerRegistration: false;
  independentlyValidated: false;
  paperRunId: null;
  executionId: null;
  outcomeId: null;
  realizedPnlUsd: null;
  authorizesPaperOrder: false;
  authorizesLiveOrder: false;
};

const shaHex = async (payload: string): Promise<string|null> => {
  // Crypto support is mandatory. Never downgrade to a weak integer checksum.
  if(typeof TextEncoder==="undefined" || !globalThis.crypto?.subtle) return null;
  try{
    const buffer=await globalThis.crypto.subtle.digest(
      "SHA-256",new TextEncoder().encode(payload));
    return Array.from(new Uint8Array(buffer),byte=>byte.toString(16).padStart(2,"0")).join("");
  }catch{return null;}
};
const candleCopy = (rows: V168ResearchInput["daily"]) =>
  rows.map(row=>({
    openTime:row.openTime,open:row.open,high:row.high,
    low:row.low,close:row.close,volume:row.volume,
  }));
const sourceCopy=(input:V168ResearchInput):V168ResearchInput=>({
  symbol:input.symbol,
  instrumentId:input.instrumentId,
  source:{
    instrumentId:input.source.instrumentId,
    observedAt:input.source.observedAt,
    ...(input.source.dailyFetchedAt!==undefined?
      {dailyFetchedAt:input.source.dailyFetchedAt}:{}),
    ...(input.source.fourHourFetchedAt!==undefined?
      {fourHourFetchedAt:input.source.fourHourFetchedAt}:{}),
    verifiedClosedBars:input.source.verifiedClosedBars,
  },
  asOf:input.asOf,
  daily:candleCopy(input.daily),
  fourHour:candleCopy(input.fourHour),
  ...(input.costs?{costs:{
    equityUsd:input.costs.equityUsd,riskPct:input.costs.riskPct,
    feeBpsPerSide:input.costs.feeBpsPerSide,
    slippageBpsPerSide:input.costs.slippageBpsPerSide,
  }}:{}),
});
const compactResult=(r:V168ProtocolResult):V168ProtocolResult=>({
  protocol:r.protocol,version:r.version,status:r.status,reason:r.reason,
  regime:r.regime,instrumentId:r.instrumentId,asOf:r.asOf,
  dailyClosedAt:r.dailyClosedAt,fourHourClosedAt:r.fourHourClosedAt,
  evidenceId:r.evidenceId,dailySma200:r.dailySma200,
  fourHourAtr14:r.fourHourAtr14,observationClose:r.observationClose,
  invalidationReference:r.invalidationReference,
  sizing:r.sizing?{
    modeledEntryReference:r.sizing.modeledEntryReference,
    modeledStopReference:r.sizing.modeledStopReference,
    modeledRoundTripCostBps:r.sizing.modeledRoundTripCostBps,
    riskBudgetUsd:r.sizing.riskBudgetUsd,
    estimatedNotionalUsd:r.sizing.estimatedNotionalUsd,
    estimatedQty:r.sizing.estimatedQty,
    modeledStopLossUsd:r.sizing.modeledStopLossUsd,
    exposureCapPct:25,
    gapAndExecutionRiskExcluded:true,
  }:null,
  independentEdgeValidated:false,authorizesPaperOrder:false,
  authorizesLiveOrder:false,modeledPnlUsd:null,
});

/**
 * Build a portable, locally verifiable receipt for both accepted and rejected
 * research hypotheses. Never fabricate a receipt when source or clock WITHHELD.
 * No network, persistent storage, broker calls, or hidden server side effects.
 */
export async function createV170ResearchReceipt(
  input:V168ResearchInput, protocol:V168Strategy,
):Promise<V170ResearchReceipt|null>{
  const registered=v170StrategyRecord(protocol);
  if(!registered || !Array.isArray(input?.daily) ||
     !Array.isArray(input?.fourHour) || !input.source) return null;
  // JSON must preserve every supplied numeric field. NaN/Infinity otherwise
  // turn into null during export and silently change the auditable evidence.
  if(input.costs && ![
    input.costs.equityUsd,input.costs.riskPct,
    input.costs.feeBpsPerSide,input.costs.slippageBpsPerSide,
  ].every(n=>typeof n==="number"&&Number.isFinite(n))) return null;
  let snapshot:V168ResearchInput;
  let result:V168ProtocolResult;
  try{
    snapshot=sourceCopy(input);
    result=evaluateV168Strategy(snapshot,protocol);
  }catch{return null;}
  if(result.status==="WITHHELD" || result.version!==registered.implementation ||
     result.instrumentId!==snapshot.instrumentId ||
     result.authorizesPaperOrder!==false ||
     result.authorizesLiveOrder!==false ||
     result.independentEdgeValidated!==false || result.modeledPnlUsd!==null)
    return null;
  const rulesSha256=await shaHex(JSON.stringify({
    registryVersion:V170_REGISTRY_VERSION,
    id:registered.id,implementation:registered.implementation,
    parameters:registered.parameters,timeframes:registered.timeframes,
  }));
  const sourceSha256=await shaHex(JSON.stringify(snapshot));
  if(!rulesSha256||!sourceSha256)return null;
  const unsigned={
    kind:V170_RECEIPT_KIND,registryVersion:V170_REGISTRY_VERSION,
    rulesSha256,sourceSha256,registryId:registered.id,
    implementation:registered.implementation,stage:"RESEARCH_ONLY" as const,
    input:snapshot,evaluation:compactResult(result),
    sourceBound:true as const,localSnapshotOnly:true as const,
    persistedToOwnerLedger:false as const,independentExchangeAttestation:false as const,
    prospectiveServerRegistration:false as const,independentlyValidated:false as const,
    paperRunId:null,executionId:null,outcomeId:null,realizedPnlUsd:null,
    authorizesPaperOrder:false as const,authorizesLiveOrder:false as const,
  };
  const sha256=await shaHex(JSON.stringify(unsigned));
  if(!sha256)return null;
  return {...unsigned,sha256,decisionId:"v170-local-"+sha256};
}

/**
 * Integrity comparison for downloaded local evidence. A forger can recompute
 * hashes: this does NOT authenticate an exchange or establish provenance.
 */
export async function verifyV170ResearchReceipt(raw:unknown):Promise<boolean>{
  try{
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return false;
  const received=raw as Partial<V170ResearchReceipt>;
  if(received.kind!==V170_RECEIPT_KIND ||
     received.registryVersion!==V170_REGISTRY_VERSION ||
     received.localSnapshotOnly!==true ||
     received.persistedToOwnerLedger!==false ||
     received.prospectiveServerRegistration!==false ||
     received.independentExchangeAttestation!==false ||
     received.authorizesPaperOrder!==false ||
     received.authorizesLiveOrder!==false ||
     received.paperRunId!==null || received.executionId!==null ||
     received.outcomeId!==null || received.realizedPnlUsd!==null ||
     received.evaluation?.status==="WITHHELD")return false;
  const inp=received.input,protocol=received.evaluation?.protocol;
  if(!inp || (protocol!=="ADAPTIVE_TREND" && protocol!=="CONFIRMED_BREAKOUT"))
    return false;
  const expected=await createV170ResearchReceipt(inp,protocol);
  return expected!==null && JSON.stringify(expected)===JSON.stringify(raw);

  }catch{return false;}
}