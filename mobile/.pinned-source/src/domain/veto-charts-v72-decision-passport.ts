/**
 * VETO Charts V72 — read-only research Decision Passport & prospective
 * chart-observation ledger. NO trade advice, fills, win rate or engine authority.
 *
 * A snapshot exists only after a human presses Record while a fresh
 * verified live chart is visible. Historical replay cannot create receipts.
 * Later closed-candle moves are observations, not simulated returns.
 */
import type { Candle } from "../data/market/market-intelligence.ts";
import type { AutoChartInterval } from "./auto-chart-analysis.ts";
import type { VetoMarket } from "./veto-market-catalog.ts";
import type { VetoNowSnapshot } from "./veto-charts-now.ts";
import type { VetoLivePulse } from "./veto-live-pulse.ts";
import type { VetoLiquidityResult } from "./veto-charts-v71-liquidity.ts";

export const VETO_PASSPORT_VERSION = "veto-charts-decision-research/1.0";
export const VETO_OBSERVATION_HORIZON_BARS = 4 as const;
export const VETO_OBSERVATION_LIMIT = 12 as const;
const INTERVAL_MS: Record<AutoChartInterval, number> = {
  "5m": 300_000, "15m": 900_000, "1h": 3_600_000,
  "4h": 14_400_000, "1d": 86_400_000,
};
const validTime = (n: number): boolean =>
  Number.isSafeInteger(n) && n > 0 && Number.isFinite(new Date(n).getTime());
const positive = (n: number): boolean => Number.isFinite(n) && n > 0;

export type VetoPassportReason =
  | "NOT_LIVE" | "WRONG_INSTRUMENT" | "CLOSED_CANDLES_UNVERIFIED"
  | "CLOSED_CANDLES_STALE" | "FLOW_UNVERIFIED"
  | "LIQUIDITY_UNVERIFIED" | "FLOW_BOOK_DIVERGENCE"
  | "OBSERVED_CONTEXT_ONLY";
export type VetoResearchPassport = {
  state: "WITHHELD" | "OBSERVED";
  reason: VetoPassportReason;
  version: typeof VETO_PASSPORT_VERSION;
  venue: "HYPERLIQUID";
  symbol: string;
  quote: string;
  interval: AutoChartInterval;
  candleCloseTime: number | null;
  candleClosePrice: number | null;
  direction: "UP" | "DOWN" | "RANGE" | null;
  flow: VetoLivePulse["kind"] | null;
  liquidityBidShare: number | null;
  boundary: {direction:"ABOVE"|"BELOW";price:number;watchable:boolean}|null;
  decisionEngine: "NOT_CONNECTED";
  tradeAuthorized: false;
  backtested: false;
  projectedReturn: null;
};
export type VetoPassportInput = {
  symbol: string; quote: string; interval: AutoChartInterval;
  market: VetoMarket | null; chart: VetoNowSnapshot | null;
  pulse: VetoLivePulse; liquidity: VetoLiquidityResult;
  enabled: boolean; feedLive: boolean; now: number;
};
export function buildVetoResearchPassport(input: VetoPassportInput): VetoResearchPassport {
  const base = {
    version: VETO_PASSPORT_VERSION as typeof VETO_PASSPORT_VERSION, venue: "HYPERLIQUID" as const,
    symbol: input.symbol, quote: input.quote, interval: input.interval,
    decisionEngine: "NOT_CONNECTED" as const,
    tradeAuthorized: false as const, backtested: false as const, projectedReturn: null,
  };
  const withheld = (reason: VetoPassportReason): VetoResearchPassport => ({
    ...base, state:"WITHHELD", reason, candleCloseTime:null,
    candleClosePrice:null, direction:null, flow:null, liquidityBidShare:null, boundary:null,
  });
  if (!input.enabled || !input.feedLive || !validTime(input.now))
    return withheld("NOT_LIVE");
  if (!input.market || input.market.kind !== "perp" ||
      input.market.coin !== input.symbol || input.market.quote !== input.quote)
    return withheld("WRONG_INSTRUMENT");
  const chart = input.chart;
  if (!chart || chart.state !== "LIVE" || chart.reason !== "READY" ||
      chart.observedBars < 60 || chart.lastCloseTime == null ||
      chart.latestClose == null || !validTime(chart.lastCloseTime) ||
      !positive(chart.latestClose) || chart.lastCloseTime >= input.now)
    return withheld("CLOSED_CANDLES_UNVERIFIED");
  if (input.now - chart.lastCloseTime > INTERVAL_MS[input.interval] * 2 + 5_000)
    return withheld("CLOSED_CANDLES_STALE");
  if (input.pulse.kind === "UNAVAILABLE") return withheld("FLOW_UNVERIFIED");
  const l = input.liquidity;
  if (l.state !== "OBSERVED" || l.venue !== "HYPERLIQUID_L2" ||
      l.observedTo == null || !validTime(l.observedTo) ||
      l.observedTo > input.now + 5_000 || l.observedTo < input.now - 15_000 ||
      l.bidShareWithinBand == null || !Number.isFinite(l.bidShareWithinBand) ||
      l.bidShareWithinBand < 0 || l.bidShareWithinBand > 1)
    return withheld("LIQUIDITY_UNVERIFIED");
  if (input.pulse.kind === "DIVERGENT") return withheld("FLOW_BOOK_DIVERGENCE");
  const boundary = chart.nearest;
  return {
    ...base, state:"OBSERVED",reason:"OBSERVED_CONTEXT_ONLY",
    candleCloseTime:chart.lastCloseTime,candleClosePrice:chart.latestClose,
    direction:chart.direction,flow:input.pulse.kind,
    liquidityBidShare:l.bidShareWithinBand,
    boundary:boundary && positive(boundary.trigger) &&
      (boundary.direction === "ABOVE" || boundary.direction === "BELOW")
      ? {direction:boundary.direction,price:boundary.trigger,watchable:boundary.watchable}
      : null,
  };
}

export type VetoResearchObservation = {
  id: string;
  source: "USER_CAPTURED_LIVE_CHART";
  version: typeof VETO_PASSPORT_VERSION;
  symbol: string;
  interval: AutoChartInterval;
  observedAt: number;
  anchorCloseTime: number;
  anchorClosePrice: number;
  anchorFingerprint: string;
  marketDirection: "UP"|"DOWN"|"RANGE"|null;
  tradeAuthorized: false;
};
export type VetoResearchOutcome =
  | {state:"PENDING";movePct:null;reason:"WAIT_FOR_FOUR_CLOSED_BARS"}
  | {state:"INVALIDATED";movePct:null;reason:"ANCHOR_MISSING_OR_CHANGED"|"GAPPED_OR_CORRECTED_HISTORY"|"INVALID_CLOCK"}
  | {state:"MEASURED";movePct:number;reason:"FOUR_FUTURE_CLOSED_BARS";settledAt:number};

function barValid(row:Candle, span:number):boolean {
  return !!row && validTime(row.openTime) && validTime(row.closeTime) &&
    row.closeTime-row.openTime >= span-1 &&
    row.closeTime-row.openTime <= span &&
    positive(row.open) && positive(row.high) && positive(row.low) && positive(row.close) &&
    row.high>=Math.max(row.open,row.close) && row.low<=Math.min(row.open,row.close) &&
    row.low<=row.high && Number.isFinite(row.volume) && row.volume>=0 &&
    Number.isSafeInteger(row.trades) && row.trades>=0;
}
function fingerprint(row:Candle):string {
  return [row.openTime,row.closeTime,row.open,row.high,row.low,row.close,
    row.volume,row.trades].join("|");
}
export function captureVetoResearchObservation(input:{
  passport:VetoResearchPassport; candles:readonly Candle[]; now:number;
}):VetoResearchObservation|null {
  const {passport,candles,now}=input;
  const span=INTERVAL_MS[passport.interval];
  const close=passport.candleCloseTime, price=passport.candleClosePrice;
  if (passport.state!=="OBSERVED" || passport.tradeAuthorized!==false ||
      close===null || price===null || !positive(price) ||
      !validTime(now) || !validTime(close) ||
      now<=close || now-close>span*2+5_000 || !Array.isArray(candles))
    return null;
  const finished=candles.filter(c=>c.closeTime<now);
  if (!finished.length || finished.some(c=>!barValid(c,span)))return null;
  const last=finished.at(-1)!;
  if(last.closeTime!==close || last.close!==price ||
     finished.filter(c=>c.closeTime===close).length!==1 ||
     finished.some((c,i)=>i>0 && c.closeTime<=finished[i-1]!.closeTime))
    return null;
  return {
    id:[passport.symbol,passport.interval,String(close)].join(":"),
    source:"USER_CAPTURED_LIVE_CHART",version:VETO_PASSPORT_VERSION,
    symbol:passport.symbol,interval:passport.interval,
    observedAt:now,anchorCloseTime:close,anchorClosePrice:price,
    anchorFingerprint:fingerprint(last),marketDirection:passport.direction,
    tradeAuthorized:false,
  };
}
export function resolveVetoResearchOutcome(
  observation:VetoResearchObservation, candles:readonly Candle[], now:number,
  symbol:string, interval:AutoChartInterval,
):VetoResearchOutcome {
  const invalid=(reason:"ANCHOR_MISSING_OR_CHANGED"|"GAPPED_OR_CORRECTED_HISTORY"|"INVALID_CLOCK"):VetoResearchOutcome=>
    ({state:"INVALIDATED",movePct:null,reason});
  if (!validTime(now) || !validTime(observation.observedAt) ||
      observation.observedAt>now+5_000 || observation.observedAt<=observation.anchorCloseTime)
    return invalid("INVALID_CLOCK");
  if(observation.symbol!==symbol || observation.interval!==interval ||
      observation.source!=="USER_CAPTURED_LIVE_CHART" ||
      observation.version!==VETO_PASSPORT_VERSION ||
      !Array.isArray(candles) || !positive(observation.anchorClosePrice))
    return invalid("ANCHOR_MISSING_OR_CHANGED");
  const span=INTERVAL_MS[interval];
  const finished=candles.filter(c=>c.closeTime<now);
  const anchors=finished.filter(c=>c.closeTime===observation.anchorCloseTime);
  if (anchors.length!==1 || !barValid(anchors[0]!,span) ||
      fingerprint(anchors[0]!)!==observation.anchorFingerprint)
    return invalid("ANCHOR_MISSING_OR_CHANGED");
  for (let i=1;i<=VETO_OBSERVATION_HORIZON_BARS;i++) {
    const expected=observation.anchorCloseTime+span*i;
    const matches=finished.filter(c=>c.closeTime===expected);
    if (matches.length>1)return invalid("GAPPED_OR_CORRECTED_HISTORY");
    if (matches.length===0) {
      if (finished.some(c=>c.closeTime>expected))
        return invalid("GAPPED_OR_CORRECTED_HISTORY");
      return {state:"PENDING",movePct:null,reason:"WAIT_FOR_FOUR_CLOSED_BARS"};
    }
    if (!barValid(matches[0]!,span))
      return invalid("GAPPED_OR_CORRECTED_HISTORY");
    if (i===VETO_OBSERVATION_HORIZON_BARS) {
      const movePct=(matches[0]!.close/observation.anchorClosePrice-1)*100;
      return Number.isFinite(movePct)
        ? {state:"MEASURED",reason:"FOUR_FUTURE_CLOSED_BARS",
           movePct,settledAt:expected}
        : invalid("GAPPED_OR_CORRECTED_HISTORY");
    }
  }
  return {state:"PENDING",movePct:null,reason:"WAIT_FOR_FOUR_CLOSED_BARS"};
}
