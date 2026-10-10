/**
 * VETO Alpha Factory / AF-01
 * Browser-initiated batch of two FROZEN protocols on genuine public hourly
 * perpetual candles. Never creates trades, winners, alpha claims or live policy.
 * It uses the existing Academy Discovery 011 + Walk-forward 009 mathematics.
 */
import { runDiscoveryBench, discoveryCore, DISCOVERY_PROTOCOL } from "./education/discovery-bench.ts";
import { runWalkForwardResearch } from "./education/research-lab.ts";
import type { VenueResearchSeries, AcademyVenueCoin } from "./education/market-history-normalization.ts";

export const FACTORY_PROTOCOL="veto-alpha-factory-af01-v1" as const;
export const FACTORY_ASSETS=["BTC","ETH","SOL"] as const;
export const FACTORY_FEES_BPS=10 as const;
export type FactoryCoin=(typeof FACTORY_ASSETS)[number];
export type FactoryVenue="Hyperliquid"|"Binance USDⓈ-M";

export type FactorySuccessfulRun={
  symbol:FactoryCoin; status:"RESEARCH_ONLY";
  series:VenueResearchSeries;
  discovery: ReturnType<typeof runDiscoveryBench>;
  walkforward: ReturnType<typeof runWalkForwardResearch>;
};
export type FactoryFailedRun={symbol:FactoryCoin;status:"SOURCE_UNAVAILABLE";reason:string};
export type FactoryRun=FactorySuccessfulRun|FactoryFailedRun;
export type FactoryBatch={
  protocol:typeof FACTORY_PROTOCOL;
  source:"PUBLIC_PERPETUAL_CANDLES_UNATTESTED";
  authority:"QUARANTINED_RESEARCH_ONLY";
  canTrade:false;canPromote:false;autoScheduled:false;
  venue:FactoryVenue;feeBps:number;
  startedAt:string;finishedAt:string;
  runs:FactoryRun[];
};
export function runFactoryAnalysis(
  symbol:FactoryCoin,series:VenueResearchSeries,feeBps:number=FACTORY_FEES_BPS,
):FactorySuccessfulRun{
  if(!FACTORY_ASSETS.includes(symbol)||series.kind!=="venue"||series.instrument!==symbol||
    series.contract!=="perpetual"||series.interval!=="1h"||
    !["Hyperliquid","Binance USDⓈ-M"].includes(series.venue) ||
    !Number.isInteger(feeBps)||feeBps<1||feeBps>100 ||
    series.rows.length!==series.bars ||
    series.rows.length<DISCOVERY_PROTOCOL.minimumRows ||
    series.rows.length>DISCOVERY_PROTOCOL.maximumRows ||
    !Number.isSafeInteger(series.firstClosedAt)||!Number.isSafeInteger(series.lastClosedAt) ||
    series.firstClosedAt!==series.rows[0]?.time ||
    series.lastClosedAt!==series.rows.at(-1)?.time
  )throw new Error("INVALID_FACTORY_SOURCE_OR_PROTOCOL");
  const discovery=runDiscoveryBench(series);
  const walkforward=runWalkForwardResearch(series,feeBps);
  if(discovery.canTrade||discovery.validation!=="NOT_STATISTICALLY_VALIDATED"||
    !walkforward.insufficientEvidence||walkforward.verdict!=="NOT_STATISTICALLY_VALIDATED"
  )throw new Error("UNEXPECTED_RESEARCH_AUTHORITY");
  return {symbol,status:"RESEARCH_ONLY",series,discovery,walkforward};
}
export async function runFactoryBatch(
  fetcher:(coin:FactoryCoin,signal?:AbortSignal)=>Promise<VenueResearchSeries>,
  venue:FactoryVenue,
  signal?:AbortSignal,
  now:()=>number=Date.now,
):Promise<FactoryBatch>{
  if(!["Hyperliquid","Binance USDⓈ-M"].includes(venue))throw new Error("INVALID_FACTORY_VENUE");
  const startedAt=new Date(now()).toISOString();
  // Concurrency <= 3, immutable preregistered universe; one network request
  // per supported source per instrument (Binance has its own bounded paginator).
  const runs=await Promise.all(FACTORY_ASSETS.map(async(symbol):Promise<FactoryRun>=>{
    if(signal?.aborted)return {symbol,status:"SOURCE_UNAVAILABLE",reason:"CANCELLED"};
    try{
      const series=await fetcher(symbol,signal);
      if(signal?.aborted)return {symbol,status:"SOURCE_UNAVAILABLE",reason:"CANCELLED"};
      if(series.venue!==venue)throw new Error("VENUE_MISMATCH");
      return runFactoryAnalysis(symbol,series);
    }catch(err){
      const reason=signal?.aborted?"CANCELLED":
        err instanceof Error?err.message:"SOURCE_UNAVAILABLE";
      return {symbol,status:"SOURCE_UNAVAILABLE",reason:reason.slice(0,160)};
    }
  }));
  return {
    protocol:FACTORY_PROTOCOL,
    source:"PUBLIC_PERPETUAL_CANDLES_UNATTESTED",
    authority:"QUARANTINED_RESEARCH_ONLY",
    canTrade:false,canPromote:false,autoScheduled:false,
    venue,feeBps:FACTORY_FEES_BPS,startedAt,finishedAt:new Date(now()).toISOString(),
    runs,
  };
}
/** Exact collected source observations and inspectable compact outputs, not
 * an independently signed source attestation or promotion request. */
export function exportFactoryEvidence(batch:FactoryBatch){
  if(batch.protocol!==FACTORY_PROTOCOL || batch.canTrade || batch.canPromote || batch.autoScheduled)
    throw new Error("INVALID_FACTORY_EXPORT_AUTHORITY");
  return {
    protocol:batch.protocol,authority:batch.authority,source:batch.source,
    validatedAlpha:false, independentSourceAttestation:false,
    tradingEnabled:false, promotionAuthorized:false,
    paperTradingConnected:false,
    venue:batch.venue,feeBps:batch.feeBps,
    startedAt:batch.startedAt,finishedAt:batch.finishedAt,
    runs:batch.runs.map(run=>run.status!=="RESEARCH_ONLY"?{
      symbol:run.symbol,status:run.status,reason:run.reason,
    }:{
      symbol:run.symbol,status:run.status,
      observedSource:{
        kind:run.series.kind,venue:run.series.venue,instrument:run.series.instrument,
        label:run.series.label,interval:run.series.interval,contract:run.series.contract,
        fetchedAt:new Date(run.series.fetchedAt).toISOString(),
        firstClosedAt:new Date(run.series.firstClosedAt).toISOString(),
        lastClosedAt:new Date(run.series.lastClosedAt).toISOString(),
        rows:run.series.rows,
      },
      discovery:discoveryCore(run.discovery),
      walkforward:{
        feeBps:run.walkforward.feeBps,trainLength:run.walkforward.trainLength,
        testLength:run.walkforward.testLength,folds:run.walkforward.folds,
        linkedOosReturnPct:run.walkforward.linkedOosReturnPct,
        linkedBenchmarkReturnPct:run.walkforward.linkedBenchmarkReturnPct,
        linkedDoubleFeeReturnPct:run.walkforward.linkedDoubleFeeReturnPct,
        verdict:run.walkforward.verdict,
      },
    }),
  };
}
