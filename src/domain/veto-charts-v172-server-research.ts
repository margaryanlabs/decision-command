/**
 * VETO Charts V172: strictly read-only SERVER-SOURCE research projection.
 *
 * A V172 readout must be assembled on the Charts SSR server after an
 * independently authenticated owner request and a fresh provider fetch.
 * This reducer never receives a browser-supplied strategy or execution.
 *
 * NOTE: server-fetched != exchange-signed; server-recomputed != persisted.
 */
import {evaluateV168Strategy, type V168ProtocolResult} from "./veto-charts-v168-strategy-research.ts";
import type {V169InputReceipt} from "./veto-charts-v169-research-source.ts";

export const V172_SERVER_SOURCE_IDENTITY=[
  "HYPERLIQUID:PERP:BTC","HYPERLIQUID:PERP:ETH",
] as const;
export type V172SupportedInstrument=typeof V172_SERVER_SOURCE_IDENTITY[number];

export type V172ServerResearchStatus="READ_ONLY"|"WITHHELD";
export type V172ServerResearchReason=
  "SERVER_SOURCE_VERIFIED_STRUCTURALLY"|"UNSUPPORTED_SOURCE"|
  "SOURCE_WITHHELD"|"INVALID_SERVER_CLOCK"|"INVALID_SOURCE_IDENTITY"|
  "STRATEGY_WITHHELD";
export type V172ServerProtocolView=Pick<V168ProtocolResult,
 "protocol"|"version"|"status"|"reason"|"regime"|"instrumentId"|
 "asOf"|"dailyClosedAt"|"fourHourClosedAt"|"dailySma200"|"fourHourAtr14"|
 "observationClose"|"invalidationReference"> & {
   authorizesPaperOrder:false;
   authorizesLiveOrder:false;
   independentlyValidated:false;
   attributablePaperPnlUsd:null;
 };
export type V172ServerResearchView={
  kind:"VETO_CHARTS_SERVER_RESEARCH_READOUT_V172";
  status:V172ServerResearchStatus;
  reason:V172ServerResearchReason;
  instrumentId:V172SupportedInstrument|null;
  source:"HYPERLIQUID_PUBLIC_CANDLES" | null;
  serverComputedAt:number;
  observations:{
    dailyClosedBars:number;
    fourHourClosedBars:number;
    dailySourceFetchedAt:number;
    fourHourSourceFetchedAt:number;
  } |null;
  protocols:readonly V172ServerProtocolView[];
  ownerAuthenticatedByChartsServer:true;
  scope:"OWNER_SESSION_READ_ONLY";
  sourceTrust:"SERVER_FETCH_STRUCTURAL_NOT_EXCHANGE_SIGNED";
  persistedToOwnerLedger:false;
  registeredProspectively:false;
  linkedPaperRunId:null;
  linkedExecutionId:null;
  linkedOutcomeId:null;
  attributablePaperPnlUsd:null;
  authorizesPaperOrder:false;
  authorizesLiveOrder:false;
};

const validClock=(t:unknown):t is number=>typeof t==="number"&&
 Number.isSafeInteger(t)&&t>0;

export function isV172SupportedInstrument(x:unknown):x is V172SupportedInstrument{
  return typeof x==="string"&&
    (V172_SERVER_SOURCE_IDENTITY as readonly string[]).includes(x);
}

/** No unsigned or fabricated "ready" branch for a mismatched provider. */
export function projectV172ServerResearch(
  instrumentId:unknown, receipt:V169InputReceipt|null, at:number,
):V172ServerResearchView {
  const base:V172ServerResearchView={
    kind:"VETO_CHARTS_SERVER_RESEARCH_READOUT_V172",
    status:"WITHHELD",reason:"SOURCE_WITHHELD",
    instrumentId:isV172SupportedInstrument(instrumentId)?instrumentId:null,
    source:null,serverComputedAt:at,
    observations:null,protocols:[],
    ownerAuthenticatedByChartsServer:true,
    scope:"OWNER_SESSION_READ_ONLY",
    sourceTrust:"SERVER_FETCH_STRUCTURAL_NOT_EXCHANGE_SIGNED",
    persistedToOwnerLedger:false,registeredProspectively:false,
    linkedPaperRunId:null,linkedExecutionId:null,linkedOutcomeId:null,
    attributablePaperPnlUsd:null,
    authorizesPaperOrder:false,authorizesLiveOrder:false,
  };
  if(!validClock(at))return {...base,reason:"INVALID_SERVER_CLOCK"};
  if(!isV172SupportedInstrument(instrumentId))
    return {...base,reason:"UNSUPPORTED_SOURCE"};
  if(!receipt||receipt.status!=="READY"||!receipt.input)
    return {...base,reason:"SOURCE_WITHHELD"};
  const input=receipt.input;
  if(receipt.instrumentId!==instrumentId||
     input.instrumentId!==instrumentId||
     input.source.instrumentId!==instrumentId||
     input.symbol!==(instrumentId.endsWith(":BTC")?"BTC":"ETH")||
     input.source.verifiedClosedBars!==true||
     !validClock(input.asOf)||input.asOf>at||
     at-input.asOf>120_000||
     !validClock(input.source.dailyFetchedAt)||
     !validClock(input.source.fourHourFetchedAt)||
     input.source.dailyFetchedAt>input.asOf||
     input.source.fourHourFetchedAt>input.asOf||
     input.source.observedAt!==Math.max(input.source.dailyFetchedAt,input.source.fourHourFetchedAt)||
     input.daily.length!==receipt.dailyCount||
     input.fourHour.length!==receipt.fourHourCount)
    return {...base,reason:"INVALID_SOURCE_IDENTITY"};
  const results=[
    evaluateV168Strategy(input,"ADAPTIVE_TREND"),
    evaluateV168Strategy(input,"CONFIRMED_BREAKOUT"),
  ];
  if(results.some(x=>x.status==="WITHHELD"||
     x.independentEdgeValidated!==false||
     x.authorizesPaperOrder!==false||
     x.authorizesLiveOrder!==false||x.modeledPnlUsd!==null))
    return {...base,reason:"STRATEGY_WITHHELD"};
  const protocols:V172ServerProtocolView[]=results.map(x=>({
    protocol:x.protocol,version:x.version,status:x.status,reason:x.reason,
    regime:x.regime,instrumentId:x.instrumentId,asOf:x.asOf,
    dailyClosedAt:x.dailyClosedAt,fourHourClosedAt:x.fourHourClosedAt,
    dailySma200:x.dailySma200,fourHourAtr14:x.fourHourAtr14,
    observationClose:x.observationClose,
    invalidationReference:x.invalidationReference,
    authorizesPaperOrder:false,authorizesLiveOrder:false,
    independentlyValidated:false,attributablePaperPnlUsd:null,
  }));
  return {
    ...base,status:"READ_ONLY",reason:"SERVER_SOURCE_VERIFIED_STRUCTURALLY",
    source:"HYPERLIQUID_PUBLIC_CANDLES",
    observations:{
      dailyClosedBars:receipt.dailyCount,
      fourHourClosedBars:receipt.fourHourCount,
      dailySourceFetchedAt:input.source.dailyFetchedAt,
      fourHourSourceFetchedAt:input.source.fourHourFetchedAt,
    },
    protocols,
  };
}
