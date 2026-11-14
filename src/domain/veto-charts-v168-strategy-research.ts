/**
 * VETO Charts V168 — point-in-time, read-only research strategy director.
 *
 * Research signals are NOT orders, edge certification, paper fills or live
 * permissions. Caller must authenticate the source receipt independently.
 * A frozen candidate is evaluated only after both bars have closed.
 */
export type V168Candle = {
  openTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};
export type V168Strategy = "ADAPTIVE_TREND" | "CONFIRMED_BREAKOUT";
export type V168Regime = "UPTREND" | "DOWNTREND" | "UNDETERMINED";
export type V168Status = "WITHHELD" | "NO_TRADE" | "RESEARCH_CANDIDATE";
export type V168Reason =
  | "INVALID_SOURCE_RECEIPT" | "UNSUPPORTED_INSTRUMENT" | "INVALID_CLOCK"
  | "INCOMPLETE_HISTORY" | "INVALID_OR_GAPPED_CANDLES" | "UNCLOSED_OR_STALE_BARS"
  | "REGIME_NOT_UPTREND" | "VOLATILITY_OUTSIDE_RESEARCH_RANGE"
  | "NO_ADAPTIVE_TREND_CONFIRMATION" | "NO_CONFIRMED_BREAKOUT"
  | "CANDIDATE_FOR_RESEARCH_ONLY" | "UNKNOWN_PROTOCOL";
export type V168CostAssumptions = {
  equityUsd: number;
  riskPct: number;
  feeBpsPerSide: number;
  slippageBpsPerSide: number;
};
export type V168ResearchInput = {
  symbol: "BTC" | "ETH";
  instrumentId: string;
  source: {
    instrumentId: string;
    observedAt: number;
    /** Optional exact arrival clocks; required when issued through V169. */
    dailyFetchedAt?: number;
    fourHourFetchedAt?: number;
    verifiedClosedBars: boolean;
  };
  asOf: number;
  daily: readonly V168Candle[];
  fourHour: readonly V168Candle[];
  costs?: V168CostAssumptions;
};
export type V168SizingPreview = {
  modeledEntryReference: number;
  modeledStopReference: number;
  modeledRoundTripCostBps: number;
  riskBudgetUsd: number;
  estimatedNotionalUsd: number;
  estimatedQty: number;
  modeledStopLossUsd: number;
  exposureCapPct: 25;
  gapAndExecutionRiskExcluded: true;
};
export type V168ProtocolResult = {
  protocol: V168Strategy;
  version: "V168_RESEARCH_1";
  status: V168Status;
  reason: V168Reason;
  regime: V168Regime | null;
  instrumentId: string;
  asOf: number;
  dailyClosedAt: number | null;
  fourHourClosedAt: number | null;
  evidenceId: string | null;
  dailySma200: number | null;
  fourHourAtr14: number | null;
  observationClose: number | null;
  invalidationReference: number | null;
  sizing: V168SizingPreview | null;
  independentEdgeValidated: false;
  authorizesPaperOrder: false;
  authorizesLiveOrder: false;
  modeledPnlUsd: null;
};

/**
 * Frozen protocol parameters are the single source of truth for both runtime
 * research and the V170 exported registry. Changing any value requires a
 * NEW protocol version, independent results and a new evidence series.
 */
export const V168_RESEARCH_RULES = Object.freeze({
  dailyTrendFast: 50,
  dailyTrendSlow: 200,
  fourHourEma: 20,
  fourHourAtr: 14,
  fourHourBreakoutLookback: 20,
  breakoutAtrBuffer: 0.1,
  trendInvalidationAtr: 2.5,
  breakoutInvalidationAtr: 2,
  minAtrFraction: 0.002,
  maxAtrFraction: 0.08,
  maximumRiskPercent: 2,
  maximumExposurePercent: 25 as const,
  initialHistoryDaily: 201,
  initialHistoryFourHour: 60,
  sourceMaxAgeMs: 120_000,
});

const DAY = 86_400_000;
const FOUR_HOURS = 14_400_000;
const SOURCE_DELAY_MS = V168_RESEARCH_RULES.sourceMaxAgeMs;
const BAR_HISTORY_DAILY = V168_RESEARCH_RULES.initialHistoryDaily;
const BAR_HISTORY_4H = V168_RESEARCH_RULES.initialHistoryFourHour;
const v = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const average = (items: readonly number[]): number =>
  items.reduce((sum, n) => sum + n, 0) / items.length;
const sma = (list: readonly number[], n: number): number =>
  average(list.slice(-n));
const max = (items: readonly number[]): number => Math.max(...items);
const median = (items: readonly number[]): number => {
  const sorted = [...items].sort((a, b) => a - b);
  return (sorted[(sorted.length - 1) >> 1]! + sorted[sorted.length >> 1]!) / 2;
};
const validInstrument = (id: string, symbol: string): boolean =>
  (id === "BINANCE:SPOT:" + symbol + "USDT" ||
   id === "BINANCE:USDM:" + symbol + "USDT" ||
   id === "HYPERLIQUID:PERP:" + symbol);

function validBars(bars: readonly V168Candle[], period: number, asOf: number): boolean {
  if (bars.length < (period === DAY ? BAR_HISTORY_DAILY : BAR_HISTORY_4H) ||
      bars.length > 30_000) return false;
  // Array.every skips sparse holes: a missing observation must fail closed.
  for (let i = 0; i < bars.length; i++) if (!(i in bars)) return false;
  return bars.every((bar, i) =>
    bar !== null && typeof bar === "object" &&
    [bar.openTime, bar.open, bar.high, bar.low, bar.close, bar.volume].every(v) &&
    bar.openTime > 0 && bar.openTime % period === 0 &&
    bar.openTime + period <= asOf &&
    bar.open > 0 && bar.close > 0 && bar.low > 0 && bar.volume >= 0 &&
    bar.high >= Math.max(bar.open, bar.close, bar.low) &&
    bar.low <= Math.min(bar.open, bar.close) &&
    (i === 0 || bar.openTime === bars[i - 1]!.openTime + period)
  );
}
function emaAt(bars: readonly V168Candle[], n: number, endExclusive: number): number {
  const k = 2 / (n + 1);
  let ema = bars[0]!.close;
  for (let i = 1; i < endExclusive; i++) {
    ema = bars[i]!.close * k + ema * (1 - k);
  }
  return ema;
}
function atr14(bars: readonly V168Candle[]): number {
  const tr: number[] = [];
  for (let i = bars.length - V168_RESEARCH_RULES.fourHourAtr; i < bars.length; i++) {
    const b = bars[i]!;
    const prev = bars[i - 1]!.close;
    tr.push(Math.max(b.high - b.low, Math.abs(b.high - prev), Math.abs(b.low - prev)));
  }
  return average(tr);
}
function sizingPreview(
  assumptions: V168CostAssumptions | undefined,
  close: number, stop: number,
): V168SizingPreview | null {
  if (!assumptions) return null;
  const { equityUsd, riskPct, feeBpsPerSide, slippageBpsPerSide } = assumptions;
  if (![equityUsd, riskPct, feeBpsPerSide, slippageBpsPerSide].every(v) ||
      equityUsd < 100 || equityUsd > 1e9 || riskPct <= 0 || riskPct > V168_RESEARCH_RULES.maximumRiskPercent ||
      feeBpsPerSide < 0 || feeBpsPerSide > 200 ||
      slippageBpsPerSide < 0 || slippageBpsPerSide > 500 ||
      !(stop > 0 && stop < close)) return null;
  const roundTripBps = 2 * (feeBpsPerSide + slippageBpsPerSide);
  const lossPerNotional = (close - stop) / close + roundTripBps / 10_000;
  const riskBudgetUsd = equityUsd * riskPct / 100;
  const notional = Math.min(equityUsd * V168_RESEARCH_RULES.maximumExposurePercent / 100, riskBudgetUsd / lossPerNotional);
  if (!v(notional) || notional <= 0) return null;
  return {
    modeledEntryReference: close,
    modeledStopReference: stop,
    modeledRoundTripCostBps: roundTripBps,
    riskBudgetUsd,
    estimatedNotionalUsd: notional,
    estimatedQty: notional / close,
    modeledStopLossUsd: notional * lossPerNotional,
    exposureCapPct: V168_RESEARCH_RULES.maximumExposurePercent,
    gapAndExecutionRiskExcluded: true,
  };
}

/** Stateless, deterministic protocol; never calls any broker, RPC or database. */
export function evaluateV168Strategy(
  input: V168ResearchInput, protocol: V168Strategy,
): V168ProtocolResult {
  const base: V168ProtocolResult = {
    protocol, version: "V168_RESEARCH_1", status: "WITHHELD",
    reason: "INVALID_SOURCE_RECEIPT", regime: null,
    instrumentId: input.instrumentId, asOf: input.asOf,
    dailyClosedAt: null, fourHourClosedAt: null,
    evidenceId: null, dailySma200: null, fourHourAtr14: null,
    observationClose: null, invalidationReference: null, sizing: null,
    independentEdgeValidated: false, authorizesPaperOrder: false,
    authorizesLiveOrder: false, modeledPnlUsd: null,
  };
  const withheld = (reason: V168Reason): V168ProtocolResult =>
    ({ ...base, reason });
  if (!v(input.asOf) || input.asOf <= 0) return withheld("INVALID_CLOCK");
  if (protocol !== "ADAPTIVE_TREND" && protocol !== "CONFIRMED_BREAKOUT")
    return withheld("UNKNOWN_PROTOCOL");
  if (!Array.isArray(input.daily) || !Array.isArray(input.fourHour))
    return withheld("INCOMPLETE_HISTORY");
  if ((input.symbol !== "BTC" && input.symbol !== "ETH") ||
      !validInstrument(input.instrumentId, input.symbol))
    return withheld("UNSUPPORTED_INSTRUMENT");
  const source = input.source;
  if (!source || source.verifiedClosedBars !== true ||
      source.instrumentId !== input.instrumentId ||
      !v(source.observedAt) || source.observedAt > input.asOf + 1000)
    return withheld("INVALID_SOURCE_RECEIPT");
  if (input.daily.length < BAR_HISTORY_DAILY || input.fourHour.length < BAR_HISTORY_4H)
    return withheld("INCOMPLETE_HISTORY");
  if (!validBars(input.daily, DAY, input.asOf) ||
      !validBars(input.fourHour, FOUR_HOURS, input.asOf))
    return withheld("INVALID_OR_GAPPED_CANDLES");
  const dLast = input.daily.at(-1)!;
  const hLast = input.fourHour.at(-1)!;
  const dClosed = dLast.openTime + DAY;
  const hClosed = hLast.openTime + FOUR_HOURS;
  // Optional arrival clocks preserve the real point-in-time boundary for
  // each independently fetched timeframe. A later response cannot promote
  // a candle that was still forming in an earlier response.
  const dailyAt=source.dailyFetchedAt;
  const fourHourAt=source.fourHourFetchedAt;
  if(dailyAt!==undefined || fourHourAt!==undefined){
    if(!v(dailyAt)||!v(fourHourAt)||dailyAt>input.asOf||
       fourHourAt>input.asOf||input.asOf-dailyAt>SOURCE_DELAY_MS||
       input.asOf-fourHourAt>SOURCE_DELAY_MS||
       source.observedAt!==Math.max(dailyAt,fourHourAt)||
       dClosed>dailyAt||hClosed>fourHourAt)
      return withheld("UNCLOSED_OR_STALE_BARS");
  }
  if (dClosed > hClosed || input.asOf - dClosed > DAY + SOURCE_DELAY_MS ||
      input.asOf - hClosed > FOUR_HOURS + SOURCE_DELAY_MS ||
      source.observedAt < hClosed || input.asOf - source.observedAt > SOURCE_DELAY_MS)
    return withheld("UNCLOSED_OR_STALE_BARS");
  const closes = input.daily.map(b => b.close);
  const sma200 = sma(closes, V168_RESEARCH_RULES.dailyTrendSlow);
  const sma50 = sma(closes, V168_RESEARCH_RULES.dailyTrendFast);
  const prevSma50 = average(closes.slice(-(V168_RESEARCH_RULES.dailyTrendFast + 1), -1));
  const atr = atr14(input.fourHour);
  const close = hLast.close;
  const bullish = dLast.close > sma200 && sma50 > sma200 && sma50 > prevSma50;
  const bearish = dLast.close < sma200 && sma50 < sma200 && sma50 < prevSma50;
  const regime: V168Regime = bullish ? "UPTREND" : bearish ? "DOWNTREND" : "UNDETERMINED";
  const shared = {
    ...base, status: "NO_TRADE" as const, regime,
    dailyClosedAt: dClosed, fourHourClosedAt: hClosed,
    dailySma200: sma200, fourHourAtr14: atr, observationClose: close,
  };
  if (!bullish) return { ...shared, reason: "REGIME_NOT_UPTREND" };
  const volatility = atr / close;
  if (!v(volatility) || volatility < V168_RESEARCH_RULES.minAtrFraction || volatility > V168_RESEARCH_RULES.maxAtrFraction)
    return { ...shared, reason: "VOLATILITY_OUTSIDE_RESEARCH_RANGE" };
  let confirmed = false;
  if (protocol === "ADAPTIVE_TREND") {
    const prev = input.fourHour[input.fourHour.length - 2]!;
    const emaPrev = emaAt(input.fourHour, V168_RESEARCH_RULES.fourHourEma, input.fourHour.length - 1);
    const emaNow = emaAt(input.fourHour, V168_RESEARCH_RULES.fourHourEma, input.fourHour.length);
    confirmed = prev.close <= emaPrev && close > emaNow && close > prev.close && emaNow > emaPrev;
  } else if (protocol === "CONFIRMED_BREAKOUT") {
    const previous = input.fourHour.slice(-(V168_RESEARCH_RULES.fourHourBreakoutLookback + 1), -1);
    const previousHigh = max(previous.map(b => b.high));
    const previousVolume = median(previous.map(b => b.volume));
    confirmed = close > previousHigh + atr * V168_RESEARCH_RULES.breakoutAtrBuffer &&
      hLast.volume > 0 && hLast.volume >= previousVolume;
  }
  if (!confirmed) return {
    ...shared,
    reason: protocol === "ADAPTIVE_TREND" ?
      "NO_ADAPTIVE_TREND_CONFIRMATION" : "NO_CONFIRMED_BREAKOUT",
  };
  const stop = close - atr * (protocol === "ADAPTIVE_TREND" ? V168_RESEARCH_RULES.trendInvalidationAtr : V168_RESEARCH_RULES.breakoutInvalidationAtr);
  const evidenceId = [input.instrumentId, protocol, "V168_RESEARCH_1", hClosed].join("/");
  return {
    ...shared, status: "RESEARCH_CANDIDATE",
    reason: "CANDIDATE_FOR_RESEARCH_ONLY",
    evidenceId, invalidationReference: stop > 0 ? stop : null,
    sizing: stop > 0 ? sizingPreview(input.costs, close, stop) : null,
  };
}
