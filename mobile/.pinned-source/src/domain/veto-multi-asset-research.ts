import type { ResearchInstrument } from "./veto-global-instrument-registry";

/** VETO Charts multi-asset research: source-agnostic, non-executable evidence. */
export type ResearchInterval = "1day" | "1h" | "4h";
export type ResearchClass = "fx" | "stocks" | "etfs" | "indices" | "commodities" | "crypto";
export type ResearchPoint = {
  date: string;
  timeMs: number;
  close: number;
  open: number | null;
  high: number | null;
  low: number | null;
  volume: number | null;
};
export type ResearchSource = "ECB_REFERENCE" | "TWELVE_DATA" | "KRAKEN_PUBLIC" | "COINBASE_PUBLIC";
export type ResearchSeries = {
  symbol: string;
  instrument: ResearchInstrument;
  providerSymbol: string;
  adjustment: "none" | "splits";
  assetClass: ResearchClass;
  interval: ResearchInterval;
  source: ResearchSource;
  kind: "REFERENCE_CLOSE" | "OHLC";
  points: ResearchPoint[];
  sourceUrl: string;
  disclosure: string;
  retrievedAt: string;
  providerTimezone: string;
};
export type ResearchReadout = {
  observations: number;
  lastClose: number;
  firstDate: string;
  latestDate: string;
  oneObservationReturnPct: number | null;
  twentyObservationReturnPct: number | null;
  realizedVolatility20Pct: number | null;
  closeRange20Pct: number | null;
  movingAverage20: number | null;
  movingAverage50: number | null;
  trend: "RISING" | "FALLING" | "MIXED" | "INSUFFICIENT";
  maxDrawdown20Pct: number | null;
};
const finitePositive = (value: number) => Number.isFinite(value) && value > 0;
const pct = (a: number, b: number) => (finitePositive(a) && finitePositive(b) ? (b / a - 1) * 100 : null);

/** These are observations, not buy/sell signals, probabilities or venue order authority. */
export function analyzeMultiAssetSeries(series: ResearchSeries): ResearchReadout {
  const points = series.points;
  if (points.length < 2 || points.length > 800) throw Error("RESEARCH_SAMPLE_INSUFFICIENT");
  for (let i = 0; i < points.length; i++) {
    const p = points[i]!;
    if (!finitePositive(p.close) || !Number.isSafeInteger(p.timeMs) ||
        (i > 0 && p.timeMs <= points[i - 1]!.timeMs)) throw Error("INVALID_RESEARCH_SERIES");
    if (series.kind === "OHLC" && (
      p.open === null || p.high === null || p.low === null ||
      !finitePositive(p.open) || !finitePositive(p.high) || !finitePositive(p.low) ||
      p.high < Math.max(p.open, p.close) || p.low > Math.min(p.open, p.close)
    )) throw Error("INVALID_OHLC_SERIES");
    if (p.volume !== null && (!Number.isFinite(p.volume) || p.volume < 0))
      throw Error("INVALID_RESEARCH_VOLUME");
  }
  const closes = points.map(p => p.close);
  const latest = closes.at(-1)!;
  const avg = (size: number) => closes.length < size ? null :
    closes.slice(-size).reduce((a,b) => a + b, 0) / size;
  const movingAverage20 = avg(20);
  const movingAverage50 = avg(50);
  const trailing20 = closes.slice(-20);
  const high = Math.max(...trailing20);
  const low = Math.min(...trailing20);
  const trailing21 = closes.slice(-21);
  const returns = trailing21.slice(1).map((close, i) => 100 * Math.log(close / trailing21[i]!));
  const mean = returns.reduce((sum, value) => sum + value, 0) / returns.length;
  const volatility = returns.length === 20
    ? Math.sqrt(returns.reduce((sum, value) => sum + (value - mean) ** 2, 0) / returns.length)
    : null;
  let peak = 0, drawdown = 0;
  for (const close of trailing20) {
    peak = Math.max(peak, close);
    if (peak > 0) drawdown = Math.min(drawdown, 100 * (close / peak - 1));
  }
  let trend: ResearchReadout["trend"] = "INSUFFICIENT";
  if (movingAverage20 !== null && movingAverage50 !== null) {
    trend = latest > movingAverage20 && movingAverage20 > movingAverage50 ? "RISING" :
      latest < movingAverage20 && movingAverage20 < movingAverage50 ? "FALLING" : "MIXED";
  }
  return {
    observations: points.length,
    lastClose: latest,
    firstDate: points[0]!.date,
    latestDate: points.at(-1)!.date,
    oneObservationReturnPct: pct(closes.at(-2)!, latest),
    twentyObservationReturnPct: closes.length >= 21 ? pct(closes.at(-21)!, latest) : null,
    realizedVolatility20Pct: volatility,
    closeRange20Pct: pct(low, high),
    movingAverage20,
    movingAverage50,
    trend,
    maxDrawdown20Pct: trailing20.length >= 2 ? drawdown : null,
  };
}

const PAIRS = new Set([
 "EURUSD","GBPUSD","USDJPY","USDCHF","USDCAD","AUDUSD","NZDUSD",
 "EURGBP","EURJPY","EURCHF","EURAUD","EURCAD","EURNZD",
 "GBPJPY","GBPCHF","GBPAUD","GBPCAD","AUDJPY","AUDNZD","CADJPY",
 "CHFJPY","NZDJPY","EURSEK","EURNOK","USDSEK","USDNOK",
]);
export function isEcbReferencePair(symbol: string): boolean { return PAIRS.has(symbol); }
/** 1 EUR = rates[currency]; exact same ECB date required for numerator & denominator. */
export function ecbCrossRate(symbol: string, rates: Readonly<Record<string, number>>): number | null {
  if (!isEcbReferencePair(symbol)) return null;
  const base = symbol.slice(0,3), quote = symbol.slice(3);
  const b = base === "EUR" ? 1 : rates[base];
  const q = quote === "EUR" ? 1 : rates[quote];
  return b !== undefined && q !== undefined && finitePositive(b) && finitePositive(q) ? q / b : null;
}
