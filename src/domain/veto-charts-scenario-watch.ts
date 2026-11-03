import type { Candle } from "@/data/market/market-intelligence";
import { AUTO_CHART_INTERVALS, type AutoChartInterval, type AutoChartLevel } from "./auto-chart-analysis.ts";

export type ScenarioWatchStatus = "WATCHING" | "CONFIRMED" | "DATA_GAP";
export type ScenarioWatch = {
  id: string;
  symbol: "BTC" | "ETH" | "SOL";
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
  return Number.isFinite(span) && Number.isFinite(anchorCloseTime) &&
    Number.isFinite(createdAt) && anchorCloseTime > 0 &&
    anchorCloseTime <= createdAt && createdAt < anchorCloseTime + span;
}

/** Creation is only allowed on a valid *observed closed* chart bar. */
export function createScenarioWatch(args: {
  id: string; symbol: ScenarioWatch["symbol"]; interval: AutoChartInterval;
  level: AutoChartLevel; confirmationBars: 1 | 2;
  createdAt: number; anchorCloseTime: number;
}): ScenarioWatch | null {
  const { id, symbol, interval, level, confirmationBars, createdAt, anchorCloseTime } = args;
  if (!id || !["BTC", "ETH", "SOL"].includes(symbol) ||
      !(interval in AUTO_CHART_INTERVALS) ||
      (level.kind !== "support" && level.kind !== "resistance") ||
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
export function advanceScenarioWatch(
  watch: ScenarioWatch,
  closedBars: readonly Candle[],
): ScenarioWatch {
  if (watch.status !== "WATCHING") return watch;
  const span = AUTO_CHART_INTERVALS[watch.interval];
  if (!span) return watch;
  const newer = [...closedBars]
    .filter(b =>
      Number.isFinite(b.openTime) && Number.isFinite(b.closeTime) &&
      b.closeTime > watch.lastEvaluatedAt && b.closeTime > watch.anchorCloseTime &&
      // A watch created against an older cached candle cannot treat a bar
      // closed before the user's actual creation click as future evidence.
      b.closeTime > watch.createdAt &&
      Number.isFinite(b.close) && b.close > 0 &&
      b.high >= Math.max(b.open, b.close) && b.low <= Math.min(b.open, b.close)
    )
    .sort((a, b) => a.closeTime - b.closeTime);
  let result = watch;
  for (const bar of newer) {
    if (bar.closeTime <= result.lastEvaluatedAt) continue;
    if (bar.closeTime - result.lastEvaluatedAt !== span) {
      return { ...result, status: "DATA_GAP", consecutiveCloses: 0, confirmingBars: [] };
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
export function isScenarioWatch(value: unknown): value is ScenarioWatch {
  if (value == null || typeof value !== "object") return false;
  const v = value as Partial<ScenarioWatch>;
  return v.source === "LOCAL_ONLY" && typeof v.id === "string" && !!v.id &&
    (v.symbol === "BTC" || v.symbol === "ETH" || v.symbol === "SOL") &&
    !!v.interval && v.interval in AUTO_CHART_INTERVALS &&
    (v.levelKind === "support" || v.levelKind === "resistance") &&
    Number.isFinite(v.threshold) && (v.threshold ?? 0) > 0 &&
    (v.confirmationBars === 1 || v.confirmationBars === 2) &&
    (v.status === "WATCHING" || v.status === "CONFIRMED" || v.status === "DATA_GAP") &&
    Number.isFinite(v.createdAt) && Number.isFinite(v.anchorCloseTime) &&
    Number.isFinite(v.lastEvaluatedAt) &&
    (v.anchorCloseTime ?? 0) > 0 && (v.anchorCloseTime ?? 0) <= (v.createdAt ?? 0) &&
    (v.anchorCloseTime ?? 0) <= (v.lastEvaluatedAt ?? 0) &&
    Number.isInteger(v.consecutiveCloses) &&
    (v.consecutiveCloses ?? -1) >= 0 &&
    (v.consecutiveCloses ?? 3) <= (v.confirmationBars ?? 0) &&
    Array.isArray(v.confirmingBars) &&
    v.confirmingBars.length === v.consecutiveCloses &&
    v.confirmingBars.every((t, i, series) =>
      Number.isFinite(t) && t > (v.createdAt ?? 0) &&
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
