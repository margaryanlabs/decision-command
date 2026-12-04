import type { Candle } from "@/data/market/market-intelligence";
import { isChartMarketCoin } from "./veto-market-catalog.ts";
import { AUTO_CHART_INTERVALS, type AutoChartInterval, type AutoChartLevel } from "./auto-chart-analysis.ts";

export type ScenarioWatchStatus = "WATCHING" | "CONFIRMED" | "DATA_GAP";
export type ScenarioWatch = {
  id: string;
  symbol: string;
  interval: AutoChartInterval;
  levelKind: AutoChartLevel["kind"];
  threshold: number;
  confirmationBars: 1 | 2;
  createdAt: number;
  anchorCloseTime: number;
  lastEvaluatedAt: number;
  consecutiveCloses: number;
  confirmingBars: number[];
  status: ScenarioWatchStatus;
  confirmedAt: number | null;
  source: "LOCAL_ONLY";
};

/** A missing post-anchor candle must never be relabelled as a future watch event.
 * If a newer bar could already have closed, refresh the source before starting. */
export function isFreshScenarioWatchAnchor(
  interval: AutoChartInterval,
  anchorCloseTime: number,
  createdAt: number,
): boolean {
  const span = AUTO_CHART_INTERVALS[interval];
  return Number.isFinite(span) && Number.isSafeInteger(anchorCloseTime) &&
    Number.isSafeInteger(createdAt) && anchorCloseTime > 0 &&
    anchorCloseTime <= createdAt && createdAt < anchorCloseTime + span;
}

/** Creation is only allowed on a valid *observed closed* chart bar. */
export function createScenarioWatch(args: {
  id: string; symbol: ScenarioWatch["symbol"]; interval: AutoChartInterval;
  level: AutoChartLevel; confirmationBars: 1 | 2;
  createdAt: number; anchorCloseTime: number;
}): ScenarioWatch | null {
  const { id, symbol, interval, level, confirmationBars, createdAt, anchorCloseTime } = args;
  if (typeof id !== "string" || !id || id.length > 250 ||
      !isChartMarketCoin(symbol) ||
      !(interval in AUTO_CHART_INTERVALS) ||
      (level.kind !== "support" && level.kind !== "resistance") ||
      // Domain consumers must not bypass the UI's current-pivot guard:
      // neither a user-drawn level nor future/forged pivot chronology
      // is valid evidence for a new saved Watch.
      level.source !== "confirmed_pivots" ||
      !Number.isSafeInteger(level.touches) || level.touches < 1 ||
      !Number.isSafeInteger(level.firstTime) || level.firstTime <= 0 ||
      !Number.isSafeInteger(level.lastTime) ||
      level.lastTime < level.firstTime || level.lastTime > anchorCloseTime ||
      !Number.isFinite(level.price) || level.price <= 0 ||
      ![1, 2].includes(confirmationBars) ||
      !isFreshScenarioWatchAnchor(interval, anchorCloseTime, createdAt)) return null;
  return {
    id, symbol, interval, levelKind: level.kind, threshold: level.price,
    confirmationBars, createdAt, anchorCloseTime, lastEvaluatedAt: anchorCloseTime,
    consecutiveCloses: 0, confirmingBars: [], status: "WATCHING",
    confirmedAt: null, source: "LOCAL_ONLY",
  };
}

/**
 * Advances a watch using only NEW consecutive closed bars supplied from a
 * validated market data source. Never checks the anchor bar or retroactively
 * relabels old bars as post-creation confirmations.
 *
 * Any missing closed-bar interval marks a data gap; the watch must be replaced,
 * rather than "proving" a sequence with unverifiable missing observations.
 */
/** Reject inconsistent future OHLCV before evaluating a hypothesis. A
 * contradictory duplicate for a confirmation candle is not a valid signal. */
const validWatchCandle = (b: Candle, span: number): boolean =>
  Number.isSafeInteger(b.openTime) && Number.isSafeInteger(b.closeTime) &&
  b.openTime > 0 &&
  // Hyperliquid uses an inclusive closeTime (span - 1 ms); tolerate
  // exclusive-end providers but never accept a one-minute bar as 1h proof.
  (b.closeTime - b.openTime === span - 1 ||
    b.closeTime - b.openTime === span) &&
  Number.isFinite(b.open) && b.open > 0 &&
  Number.isFinite(b.close) && b.close > 0 &&
  Number.isFinite(b.high) && b.high >= Math.max(b.open, b.close) &&
  Number.isFinite(b.low) && b.low > 0 && b.low <= Math.min(b.open, b.close) &&
  Number.isFinite(b.volume) && b.volume >= 0 &&
  Number.isSafeInteger(b.trades) && b.trades >= 0;

const sameWatchCandle = (a: Candle, b: Candle): boolean =>
  a.openTime === b.openTime && a.closeTime === b.closeTime &&
  a.open === b.open && a.high === b.high && a.low === b.low &&
  a.close === b.close && a.volume === b.volume && a.trades === b.trades;

const watchDataGap = (watch: ScenarioWatch): ScenarioWatch => ({
  ...watch, status: "DATA_GAP", consecutiveCloses: 0, confirmingBars: [],
  confirmedAt: null,
});

export function advanceScenarioWatch(
  watch: ScenarioWatch,
  closedBars: readonly Candle[],
): ScenarioWatch {
  if (watch.status !== "WATCHING") return watch;
  const span = AUTO_CHART_INTERVALS[watch.interval];
  if (!span) return watch;
  // Keep malformed *new* bars in this audit: filtering them out could
  // turn a contradictory or incomplete exchange response into confirmation.
  const newer = closedBars
    .filter(b => Number.isFinite(b.closeTime) &&
      b.closeTime > watch.lastEvaluatedAt &&
      b.closeTime > watch.anchorCloseTime &&
      b.closeTime > watch.createdAt)
    .sort((a, b) => a.closeTime - b.closeTime);
  const unique: Candle[] = [];
  for (const bar of newer) {
    if (!validWatchCandle(bar, span)) return watchDataGap(watch);
    const previous = unique.at(-1);
    if (previous?.closeTime === bar.closeTime) {
      if (!sameWatchCandle(previous, bar)) return watchDataGap(watch);
      continue; // Identical duplicate is harmless; conflicting data is not.
    }
    unique.push(bar);
  }
  let result = watch;
  for (const bar of unique) {
    if (bar.closeTime <= result.lastEvaluatedAt) continue;
    if (bar.closeTime - result.lastEvaluatedAt !== span) {
      return watchDataGap(result);
    }
    const pass = watch.levelKind === "resistance"
      ? bar.close > watch.threshold : bar.close < watch.threshold;
    const count = pass ? result.consecutiveCloses + 1 : 0;
    const evidence = pass
      ? [...result.confirmingBars, bar.closeTime].slice(-watch.confirmationBars)
      : [];
    result = { ...result, lastEvaluatedAt: bar.closeTime,
      consecutiveCloses: count, confirmingBars: evidence };
    if (count >= watch.confirmationBars) {
      return { ...result, status: "CONFIRMED", confirmedAt: bar.closeTime };
    }
  }
  return result;
}

/** Stored records are untrusted browser data. Reject malformed or forged shapes. */
const watchFields = new Set([
  "id", "symbol", "interval", "levelKind", "threshold", "confirmationBars",
  "createdAt", "anchorCloseTime", "lastEvaluatedAt", "consecutiveCloses",
  "confirmingBars", "status", "confirmedAt", "source",
]);

export function isScenarioWatch(value: unknown): value is ScenarioWatch {
  if (value == null || typeof value !== "object" || Array.isArray(value)) return false;
  const v = value as Partial<ScenarioWatch>;
  if (!Object.keys(value).every(key => watchFields.has(key))) return false;
  return v.source === "LOCAL_ONLY" &&
    typeof v.id === "string" && v.id.length > 0 && v.id.length <= 250 &&
    isChartMarketCoin(v.symbol) &&
    !!v.interval && v.interval in AUTO_CHART_INTERVALS &&
    (v.levelKind === "support" || v.levelKind === "resistance") &&
    Number.isFinite(v.threshold) && (v.threshold ?? 0) > 0 &&
    (v.confirmationBars === 1 || v.confirmationBars === 2) &&
    (v.status === "WATCHING" || v.status === "CONFIRMED" || v.status === "DATA_GAP") &&
    Number.isSafeInteger(v.createdAt) && Number.isSafeInteger(v.anchorCloseTime) &&
    Number.isSafeInteger(v.lastEvaluatedAt) &&
    isFreshScenarioWatchAnchor(v.interval!, v.anchorCloseTime!, v.createdAt!) &&
    (v.lastEvaluatedAt ?? 0) >= (v.anchorCloseTime ?? 0) &&
    ((v.lastEvaluatedAt ?? 0) - (v.anchorCloseTime ?? 0)) %
      AUTO_CHART_INTERVALS[v.interval!] === 0 &&
    Number.isInteger(v.consecutiveCloses) &&
    (v.consecutiveCloses ?? -1) >= 0 &&
    (v.consecutiveCloses ?? 3) <= (v.confirmationBars ?? 0) &&
    Array.isArray(v.confirmingBars) &&
    v.confirmingBars.length === v.consecutiveCloses &&
    (v.consecutiveCloses === 0 ||
      v.confirmingBars.at(-1) === v.lastEvaluatedAt) &&
    v.confirmingBars.every((t, i, series) =>
      Number.isSafeInteger(t) && t > (v.createdAt ?? 0) &&
      t <= (v.lastEvaluatedAt ?? 0) &&
      (i === 0 || t - series[i - 1]! === AUTO_CHART_INTERVALS[v.interval!])
    ) &&
    (v.status === "CONFIRMED"
      ? v.confirmedAt === v.lastEvaluatedAt &&
        v.consecutiveCloses === v.confirmationBars &&
        v.confirmingBars.at(-1) === v.confirmedAt
      : v.confirmedAt === null &&
        (v.status !== "DATA_GAP" ||
          (v.consecutiveCloses === 0 && v.confirmingBars.length === 0)) &&
        (v.status !== "WATCHING" || v.consecutiveCloses < v.confirmationBars!));
}

/** Local watches are current user state, not evidence captured at a past replay cursor.
 * Never render them as historical observations, even if their anchor is old. */
export function scenarioWatchesForDisplay(
  watches: readonly ScenarioWatch[],
  symbol: ScenarioWatch["symbol"],
  interval: AutoChartInterval,
  replaying: boolean,
): ScenarioWatch[] {
  return replaying ? [] : watches.filter(w => w.symbol === symbol && w.interval === interval);
}

/** Validate the whole browser archive before hydration. Filtering individual
 * rows can silently overwrite unknown data or duplicate IDs on the next save. */
export function isScenarioWatchArchive(value: unknown, maxCount = 10): value is ScenarioWatch[] {
  if (!Array.isArray(value) || value.length > maxCount) return false;
  const ids = new Set<string>();
  for (const watch of value) {
    if (!isScenarioWatch(watch) || ids.has(watch.id)) return false;
    ids.add(watch.id);
  }
  return true;
}

/** Re-check an already confirmed condition against currently loaded candles.
 * A local confirmation is NOT immutable or server-signed. This audit only
 * checks the original threshold outcome, not full historical byte equality. */
export type WatchCurrentEvidenceAudit =
  | "STILL_MEETS_THRESHOLD"
  | "NO_LONGER_MEETS_THRESHOLD"
  | "UNAVAILABLE";

export function auditConfirmedScenarioWatch(
  watch: ScenarioWatch,
  closedBars: readonly Candle[],
): WatchCurrentEvidenceAudit {
  const span=AUTO_CHART_INTERVALS[watch.interval];
  if (watch.status !== "CONFIRMED" || watch.source!=="LOCAL_ONLY" ||
      !Number.isFinite(span) || ![1,2].includes(watch.confirmationBars) ||
      !["support","resistance"].includes(watch.levelKind) ||
      !Number.isFinite(watch.threshold) || watch.threshold<=0 ||
      !isFreshScenarioWatchAnchor(watch.interval,watch.anchorCloseTime,watch.createdAt) ||
      !Array.isArray(watch.confirmingBars) || watch.confirmingBars.length !== watch.confirmationBars ||
      watch.consecutiveCloses!==watch.confirmationBars ||
      watch.confirmedAt!==watch.confirmingBars.at(-1) || watch.lastEvaluatedAt!==watch.confirmedAt ||
      !watch.confirmingBars.every((t,i,all)=>Number.isSafeInteger(t)&&t>watch.createdAt&&
        (t-watch.anchorCloseTime)%span===0&&(i===0||(all[i-1]!==undefined&&t-(all[i-1]!)===span)))) return "UNAVAILABLE";
  let challenged=false;
  for (const closeTime of watch.confirmingBars) {
    const matches = closedBars.filter(b => b.closeTime === closeTime);
    if (matches.length !== 1 ||
        !validWatchCandle(matches[0]!, AUTO_CHART_INTERVALS[watch.interval]))
      return "UNAVAILABLE";
    const observed = matches[0]!;
    const holds = watch.levelKind === "resistance"
      ? observed.close > watch.threshold
      : observed.close < watch.threshold;
    if (!holds) challenged=true;
  }
  // An incomplete receipt is unavailable even if an earlier bar contradicts it.
  return challenged?"NO_LONGER_MEETS_THRESHOLD":"STILL_MEETS_THRESHOLD";
}


/** Full-snapshot monitor: revalidate a partial confirmation before extending
 * it. A corrected first close cannot be combined with a second close to
 * manufacture confirmation. The delta-only evaluator remains available. */
export function advanceScenarioWatchFromSnapshot(watch:ScenarioWatch,closedBars:readonly Candle[]):ScenarioWatch{
  if(watch.status!=="WATCHING"||watch.confirmingBars.length===0)
    return advanceScenarioWatch(watch,closedBars);
  const span=AUTO_CHART_INTERVALS[watch.interval];
  if(!span)return watch;
  let base=watch;
  for(const stamp of watch.confirmingBars){
    const matches=closedBars.filter(row=>row.closeTime===stamp);
    if(matches.length===0){
      // A snapshot that cannot reproduce the first confirmation cannot
      // complete the sequence, even when it includes a newer valid bar.
      if(closedBars.some(row=>row.closeTime>watch.lastEvaluatedAt))return watchDataGap(watch);
      return watch;
    }
    if(!matches.every(row=>validWatchCandle(row,span)&&sameWatchCandle(matches[0]!,row)))return watchDataGap(watch);
    const row=matches[0]!;
    const passes=watch.levelKind==="resistance"?row.close>watch.threshold:row.close<watch.threshold;
    if(!passes){base={...watch,consecutiveCloses:0,confirmingBars:[]};break;}
  }
  return advanceScenarioWatch(base,closedBars);
}
