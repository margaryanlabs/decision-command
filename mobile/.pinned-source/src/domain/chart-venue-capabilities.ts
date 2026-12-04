import type {AutoChartResult} from "./auto-chart-analysis.ts";
import type {ChartCandleSource,ChartIntelligenceObject} from "./chart-intelligence.ts";

/** A venue is NOT a feature flag: verified capabilities depend on the exact
 * currently selected source receipt, live candle status and matching evidence.
 * Never treat equity-linked perpetual contracts as actual shares. */
export type ChartVenue="HYPERLIQUID"|"BINANCE_SPOT"|"BINANCE_USDM"|"HIP3";
export type ChartVenueCapabilities={
  venue:ChartVenue;
  candleSource:ChartCandleSource;
  chart:boolean;
  technical:boolean;
  conditionalScenarios:boolean;
  askEvidence:boolean;
  localMemory:boolean;
  verifiedMarket:boolean;
  paperBot:boolean;
  orderBook:boolean;
  enrichedDecision:boolean;
  reason:"READY"|"CATALOG_UNVERIFIED"|"CANDLES_UNVERIFIED"|"MIXED_SOURCE_EVIDENCE";
};

export function chartVenueForSymbol(symbol:string):ChartVenue {
 if(/^BINANCE:SPOT:[A-Z0-9]{3,32}$/.test(symbol))return "BINANCE_SPOT";
 if(/^BINANCE:USDM:[A-Z0-9]{3,32}$/.test(symbol))return "BINANCE_USDM";
 if(symbol.startsWith("BINANCE:"))return "BINANCE_SPOT"; // Unverified, never action-ready.
 return symbol.includes(":")?"HIP3":"HYPERLIQUID";
}
export function chartCandleSourceForSymbol(symbol:string):ChartCandleSource {
 return symbol.startsWith("BINANCE:")?"Binance/klines":"Hyperliquid/candleSnapshot";
}

export function chartVenueCapabilities(input:{
  symbol:string;
  verifiedMarket:boolean;
  result:Pick<AutoChartResult,"status"|"rows"|"lastCloseTime">;
  objects:readonly ChartIntelligenceObject[];
  requestedSource:ChartCandleSource;
}):ChartVenueCapabilities {
 const venue=chartVenueForSymbol(input.symbol);
 const expected=chartCandleSourceForSymbol(input.symbol);
 const candlesReady=input.result.status==="READY" &&
   input.result.rows.length>=60 && input.result.lastCloseTime!==null;
 // No weakening this when a venue label is missing or metadata failed.
 const catalogVerified=input.verifiedMarket;
 const correctSource=expected===input.requestedSource;
 const evidenceVerified=correctSource&&input.objects.every(o=>
   o.symbol===input.symbol &&
   o.source===expected &&
   o.confirmedAt<=input.result.lastCloseTime! &&
   o.anchors.every(a=>a.confirmedAt<=input.result.lastCloseTime!));
 const ready=catalogVerified&&candlesReady&&evidenceVerified;
 const native=venue==="HYPERLIQUID";
 return {
  venue,candleSource:expected,
  chart:catalogVerified&&candlesReady&&correctSource,
  technical:ready,conditionalScenarios:ready,
  askEvidence:ready,localMemory:ready,verifiedMarket:catalogVerified,
  // Existing Paper, rich Decision and L2 microstructure remain scoped to the
  // separately validated native market until execution/risk adapters pass QA.
  paperBot:ready&&native,orderBook:ready&&native,enrichedDecision:ready&&native,
  reason:!catalogVerified?"CATALOG_UNVERIFIED":
    !candlesReady?"CANDLES_UNVERIFIED":
    !evidenceVerified?"MIXED_SOURCE_EVIDENCE":"READY",
 };
}
