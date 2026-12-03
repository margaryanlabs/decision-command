import { calculateChartStudy } from "./chart-studies.ts";
import {nativeCandleSpan,type ChartCandleVenue} from "./chart-native-intervals.ts";
import type { Candle } from "@/data/market/market-intelligence";

/**
 * Deterministic, read-only auto technical analysis. The output is a hypothesis
 * about *observed closed candles*, not a trade admission or price prediction.
 * Consumers (web and Telegram) can share this engine and its contracts.
 */
export const AUTO_CHART_INTERVALS = {
  "5m": 300_000,
  "15m": 900_000,
  "1h": 3_600_000,
  "4h": 14_400_000,
  "1d": 86_400_000,
} as const;
export type AutoChartInterval = keyof typeof AUTO_CHART_INTERVALS;
/** Minimum closed-candle prefix needed for READY auto-chart evidence. */
export const MIN_AUTO_CHART_READY_BARS = 60;
export type AutoChartStatus = "READY" | "STALE" | "INSUFFICIENT";
export type AutoChartDirection = "UP" | "DOWN" | "RANGE";
export type AutoChartLevel = {
  kind: "support" | "resistance";
  price: number;
  touches: number;
  firstTime: number;
  lastTime: number;
  source: "confirmed_pivots";
  /** Exact members of this cluster, rather than a re-inferred tolerance match. */
  anchors?: AutoChartPivot[];
};
export type AutoChartFibonacci = {
  ratio: number;
  price: number;
};
export type AutoChartPivot = { index: number; price: number; time: number };
export type AutoChartResult = {
  status: AutoChartStatus;
  rows: Candle[];
  lastCloseTime: number | null;
  latestPrice: number | null;
  /** Open → close of the last fully settled candle; never a live quote. Optional on legacy snapshots. */
  closeToOpenPct?: number | null;
  /** Previous settled close → latest settled close (can include gaps). */
  closeToPrevClosePct?: number | null;
  /** Twenty closed bars, NOT the last bar's return; used by regime engine. */
  regimeReturn20BarsPct?: number | null;
  /** @deprecated Legacy twenty-bar return. Do not label as one candle. */
  lastChangePct: number | null;
  direction: AutoChartDirection | null;
  atr14: number | null;
  rsi14: number | null;
  ema20: Array<number | null>;
  ema50: Array<number | null>;
  supports: AutoChartLevel[];
  resistances: AutoChartLevel[];
  fibonacci: AutoChartFibonacci[];
  confirmedHighs: AutoChartPivot[];
  confirmedLows: AutoChartPivot[];
  swing: {
    startTime: number;
    endTime: number;
    startPrice: number;
    endPrice: number;
    confirmedAt?: number;
  } | null;
};
const validPrice = (v: number) => Number.isFinite(v) && v > 0;

/** No fabricated, future, duplicate or malformed exchange bars. */
export function settledAutoChartHistory(
  rows: readonly Candle[],
  interval: AutoChartInterval,
  now: number,
): Candle[] {
  return settledChartHistoryBySpan(rows,AUTO_CHART_INTERVALS[interval],now);
}
function settledChartHistoryBySpan(rows:readonly Candle[],span:number,now:number):Candle[]{
  if(!Array.isArray(rows)||!Number.isFinite(now)||!Number.isSafeInteger(span)||span<=0)return [];
  const byTime = new Map<number, Candle>();
  // Detect contradictory versions before filtering malformed OHLCV. Otherwise
  // a second version outside its own high/low silently disappears and the
  // remaining version is incorrectly presented as an uncontested observation.
  const versions = new Map<number, Candle>();
  for (const c of rows) {
    if (
      !c ||
      !Number.isFinite(c.openTime) ||
      !Number.isFinite(c.closeTime) ||
      c.openTime < now - span * 501 ||
      c.openTime > now ||
      // Exchange closeTime is an inclusive end ms; the bar is only final at T + 1.
      c.closeTime >= now
    )
      continue;
    const previous = versions.get(c.openTime);
    if (
      previous &&
      (previous.closeTime !== c.closeTime ||
        previous.open !== c.open ||
        previous.high !== c.high ||
        previous.low !== c.low ||
        previous.close !== c.close ||
        previous.volume !== c.volume ||
        previous.trades !== c.trades)
    )
      return [];
    versions.set(c.openTime, c);
  }
  for (const c of rows) {
    if (
      !c ||
      !Number.isFinite(c.openTime) ||
      !Number.isFinite(c.closeTime) ||
      c.openTime < now - span * 501 ||
      c.openTime > now ||
      c.closeTime - c.openTime < span - 1 ||
      c.closeTime - c.openTime > span ||
      // Exchange closeTime is an inclusive end ms; the bar is only final at T + 1.
      c.closeTime >= now ||
      ![c.open, c.high, c.low, c.close].every(validPrice) ||
      c.low > Math.min(c.open, c.close) ||
      c.high < Math.max(c.open, c.close) ||
      c.low > c.high ||
      !Number.isFinite(c.volume) ||
      c.volume < 0
    )
      continue;
    const existing = byTime.get(c.openTime);
    if (existing) {
      // A single provider response containing two different valid OHLCV
      // versions for the same interval cannot establish one observed price.
      // Reject the slice rather than silently making "last write wins" proof.
      if (
        existing.closeTime !== c.closeTime ||
        existing.open !== c.open ||
        existing.high !== c.high ||
        existing.low !== c.low ||
        existing.close !== c.close ||
        existing.volume !== c.volume ||
        existing.trades !== c.trades
      )
        return [];
      continue; // Identical duplicate: no second vote or extra bar.
    }
    byTime.set(c.openTime, c);
  }
  return [...byTime.values()].sort((a, b) => a.openTime - b.openTime);
}

export function closedAutoChartCandles(rows: readonly Candle[], interval: AutoChartInterval, now: number): Candle[] {
  return closedChartCandlesBySpan(rows,AUTO_CHART_INTERVALS[interval],now);
}
function closedChartCandlesBySpan(rows:readonly Candle[],span:number,now:number):Candle[]{
  const sorted=settledChartHistoryBySpan(rows,span,now);
  // A missing bar cannot be silently spanned by EMA, pivots or RSI.
  let start = sorted.length - 1;
  while (start > 0 && sorted[start]!.openTime - sorted[start - 1]!.openTime === span) start--;
  return sorted.slice(Math.max(0, start)).slice(-240);
}

function averageTrueRange(rows: readonly Candle[], period = 14): number | null {
  if (rows.length < period + 1) return null;
  let total = 0;
  for (let i = rows.length - period; i < rows.length; i++) {
    const c = rows[i]!,
      prev = rows[i - 1]!;
    total += Math.max(c.high - c.low, Math.abs(c.high - prev.close), Math.abs(c.low - prev.close));
  }
  return total / period;
}
function rsiWilder(rows: readonly Candle[], period = 14): number | null {
  if (rows.length < period + 1) return null;
  let gains = 0,
    losses = 0;
  for (let i = 1; i <= period; i++) {
    const change = rows[i]!.close - rows[i - 1]!.close;
    gains += Math.max(change, 0);
    losses += Math.max(-change, 0);
  }
  gains /= period;
  losses /= period;
  for (let i = period + 1; i < rows.length; i++) {
    const change = rows[i]!.close - rows[i - 1]!.close;
    gains = (gains * (period - 1) + Math.max(change, 0)) / period;
    losses = (losses * (period - 1) + Math.max(-change, 0)) / period;
  }
  if (losses === 0) return gains === 0 ? 50 : 100;
  return 100 - 100 / (1 + gains / losses);
}
function confirmedPivots(
  rows: readonly Candle[],
  kind: "high" | "low",
  wing = 3,
): AutoChartPivot[] {
  const pivots: AutoChartPivot[] = [];
  // The newest 3 bars are intentionally not confirmed by future bars.
  for (let i = wing; i < rows.length - wing; i++) {
    const price = kind === "high" ? rows[i]!.high : rows[i]!.low;
    let confirmed = true;
    for (let j = i - wing; j <= i + wing; j++) {
      if (j === i) continue;
      const compare = kind === "high" ? rows[j]!.high : rows[j]!.low;
      if (kind === "high" ? compare >= price : compare <= price) {
        confirmed = false;
        break;
      }
    }
    if (confirmed) pivots.push({ index: i, price, time: rows[i]!.closeTime });
  }
  return pivots;
}
function clusterLevels(
  pivots: AutoChartPivot[],
  kind: "support" | "resistance",
  last: number,
  tolerance: number,
): AutoChartLevel[] {
  type Group = { sum: number; points: AutoChartPivot[] };
  const groups: Group[] = [];
  for (const pivot of pivots) {
    if (kind === "support" ? pivot.price >= last : pivot.price <= last) continue;
    const match = groups.find((g) => Math.abs(g.sum / g.points.length - pivot.price) <= tolerance);
    if (match) {
      match.sum += pivot.price;
      match.points.push(pivot);
    } else groups.push({ sum: pivot.price, points: [pivot] });
  }
  return groups
    .map((g) => ({
      kind,
      price: g.sum / g.points.length,
      touches: g.points.length,
      firstTime: Math.min(...g.points.map((p) => p.time)),
      lastTime: Math.max(...g.points.map((p) => p.time)),
      source: "confirmed_pivots" as const,
      anchors: g.points.map((p) => ({ ...p })),
    }))
    .sort((a, b) => Math.abs(a.price - last) - Math.abs(b.price - last) || b.touches - a.touches)
    .slice(0, 4);
}
export function analyzeAutoChart(
  raw: readonly Candle[],
  interval: AutoChartInterval,
  now: number,
): AutoChartResult {
  return analyzeChartBySpan(raw,AUTO_CHART_INTERVALS[interval],now);
}

/** Read-only calculation candidate. No server, strategy, or alert permission.
 * Caller must supply the exact venue snapshot; never re-label another venue.
 * Fixed duration only. Strict timestamp geometry before using shared math. */
/** Shared strict admission for the native closed history and analyzer.
 * REST may carry a forming row; its validated OHLCV never enters the
 * closed prefix until the inclusive exchange close has elapsed. */
function nativeFixedSnapshotSpan(raw:readonly Candle[],venue:ChartCandleVenue,interval:string,now:number):number|null{
  const span=nativeCandleSpan(venue,interval);
  if(span===null||!Array.isArray(raw)||!Number.isSafeInteger(now)||now<=0)return null;
  const valid=raw.every(c=>c&&Number.isSafeInteger(c.openTime)&&Number.isSafeInteger(c.closeTime)&&
    c.openTime>=0&&c.openTime<=now&&c.openTime%span===0&&c.closeTime===c.openTime+span-1&&
    [c.open,c.high,c.low,c.close].every(validPrice)&&c.low<=Math.min(c.open,c.close)&&
    c.high>=Math.max(c.open,c.close)&&c.low<=c.high&&Number.isFinite(c.volume)&&c.volume>=0&&
    Number.isSafeInteger(c.trades)&&c.trades>=0);
  return valid?span:null;
}
export function closedNativeFixedCandles(raw:readonly Candle[],venue:ChartCandleVenue,interval:string,now:number):Candle[]{
  const span=nativeFixedSnapshotSpan(raw,venue,interval,now);
  return span===null?[]:closedChartCandlesBySpan(raw,span,now);
}
export function analyzeNativeFixedChart(raw:readonly Candle[],venue:ChartCandleVenue,interval:string,now:number):AutoChartResult{
  const span=nativeFixedSnapshotSpan(raw,venue,interval,now);
  return span===null?analyzeChartBySpan([],1,now):analyzeChartBySpan(raw,span,now);
}
function analyzeChartBySpan(raw:readonly Candle[],span:number,now:number):AutoChartResult{
  const rows=closedChartCandlesBySpan(raw,span,now);
  const last = rows.at(-1);
  const empty: AutoChartResult = {
    status: "INSUFFICIENT",
    rows,
    lastCloseTime: last?.closeTime ?? null,
    latestPrice: last?.close ?? null,
    closeToOpenPct: null,
    closeToPrevClosePct: null,
    regimeReturn20BarsPct: null,
    lastChangePct: null,
    direction: null,
    atr14: null,
    rsi14: null,
    ema20: [],
    ema50: [],
    supports: [],
    resistances: [],
    fibonacci: [],
    confirmedHighs: [],
    confirmedLows: [],
    swing: null,
  };
  if (rows.length < MIN_AUTO_CHART_READY_BARS || !last) return empty;
  const ema20 = calculateChartStudy(rows, span, { id: "ema", period: 20 })[0]!,
    ema50 = calculateChartStudy(rows, span, { id: "ema", period: 50 })[0]!;
  const atr14 = averageTrueRange(rows);
  const rsi14 = rsiWilder(rows);
  const ref = rows[rows.length - 21]!.close;
  const previousClose = rows[rows.length - 2]!.close;
  // These THREE returns describe different intervals. The regime engine uses
  // the twenty-bar change; the terminal labels the last bar's open → close.
  const boundedReturn = (from: number, to: number): number | null => {
    const change = (to / from - 1) * 100;
    return Number.isFinite(change) ? change : null;
  };
  const closeToOpenPct = boundedReturn(last.open, last.close);
  const closeToPrevClosePct = boundedReturn(previousClose, last.close);
  const regimeReturn20BarsPct = boundedReturn(ref, last.close);
  const fast = ema20.at(-1), slow = ema50.at(-1);
  // Input validation alone cannot prove that intermediate floating-point
  // arithmetic was representable. Never publish READY directional evidence
  // from an overflowed EMA seed, range sum or return.
  if(fast==null||slow==null||atr14===null||rsi14===null||
    closeToOpenPct===null||closeToPrevClosePct===null||regimeReturn20BarsPct===null||
    ![fast,slow,atr14,rsi14].every(Number.isFinite)||
    fast<=0||slow<=0||atr14<0||rsi14<0||rsi14>100||
    !ema20.every(v=>v===null||Number.isFinite(v)&&v>0)||
    !ema50.every(v=>v===null||Number.isFinite(v)&&v>0))return empty;
  const delta = regimeReturn20BarsPct;
  const floor = Math.max(0.2, ((atr14 ?? 0) / last.close) * 100 * 0.4);
  const direction: AutoChartDirection =
    fast != null && slow != null && fast > slow && delta > floor
      ? "UP"
      : fast != null && slow != null && fast < slow && delta < -floor
        ? "DOWN"
        : "RANGE";
  const confirmedHighs = confirmedPivots(rows, "high");
  const confirmedLows = confirmedPivots(rows, "low");
  const tolerance = Math.max(last.close * 0.003, (atr14 ?? 0) * 0.6);
  if(!Number.isFinite(floor)||!Number.isFinite(tolerance))return empty;
  const supports = clusterLevels(confirmedLows, "support", last.close, tolerance);
  const resistances = clusterLevels(confirmedHighs, "resistance", last.close, tolerance);
  if(![...supports,...resistances].every(level=>validPrice(level.price)))return empty;
  // Measured retracements require TWO confirmed, chronologically ordered swings.
  // Recent unconfirmed highs/lows cannot move a Fibonacci anchor.
  const pivots = [
    ...confirmedHighs.map((p) => ({ ...p, side: "high" as const })),
    ...confirmedLows.map((p) => ({ ...p, side: "low" as const })),
  ]
    .filter((p) => p.index >= rows.length - 90)
    .sort((a, b) => a.index - b.index || a.side.localeCompare(b.side));
  const end = pivots.at(-1);
  const start = end
    ? [...pivots].reverse().find((p) => p.index < end.index && p.side !== end.side)
    : undefined;
  const swing =
    start && end && start.price !== end.price
      ? {
          startTime: start.time,
          endTime: end.time,
          startPrice: start.price,
          endPrice: end.price,
          confirmedAt: rows[end.index + 3]!.closeTime,
        }
      : null;
  const fib = swing
    ? [0.236, 0.382, 0.5, 0.618, 0.786].map((ratio) => ({
        ratio,
        price: swing.endPrice + (swing.startPrice - swing.endPrice) * ratio,
      }))
    : [];
  if(!fib.every(level=>validPrice(level.price)))return empty;
  return {
    status: now - last.closeTime > span * 2 + 90_000 ? "STALE" : "READY",
    rows,
    lastCloseTime: last.closeTime,
    latestPrice: last.close,
    closeToOpenPct,
    closeToPrevClosePct,
    regimeReturn20BarsPct,
    lastChangePct: regimeReturn20BarsPct,
    direction,
    atr14,
    rsi14,
    ema20,
    ema50,
    supports,
    resistances,
    fibonacci: fib,
    confirmedHighs,
    confirmedLows,
    swing,
  };
}
