import type { Candle } from "@/data/market/market-intelligence";
import {
  analyzeAutoChart, AUTO_CHART_INTERVALS,
  type AutoChartDirection, type AutoChartInterval, type AutoChartLevel, type AutoChartResult,
} from "./auto-chart-analysis";

export type DeltaLevelKind = "ADDED" | "NO_LONGER_DETECTED" | "UPDATED";
export type DeltaLevelEvent = {
  kind: DeltaLevelKind;
  side: AutoChartLevel["kind"];
  before: AutoChartLevel | null;
  after: AutoChartLevel | null;
  distance: number | null;
  touchChange: number | null;
};
export type DecisionDelta = {
  status: "READY" | "INSUFFICIENT" | "STALE";
  barsBack: number;
  earlierTime: number | null;
  currentTime: number | null;
  before: AutoChartResult | null;
  after: AutoChartResult | null;
  change: {
    pricePct: number | null;
    atrPct: number | null;
    rsiPoints: number | null;
    directionBefore: AutoChartDirection | null;
    directionAfter: AutoChartDirection | null;
    directionChanged: boolean;
  };
  levelEvents: DeltaLevelEvent[];
};

/**
 * Reconstruct two point-in-time research snapshots from observed, closed candles.
 *
 * The earlier snapshot is recomputed on the *prefix* that actually existed
 * at its cutoff. It is NOT a saved forecast or a timestamped public proof.
 */
export function computeDecisionDelta(
  observed: readonly Candle[],
  interval: AutoChartInterval,
  fetchedAt: number,
  barsBack: number,
): DecisionDelta {
  const empty = (status: "INSUFFICIENT" | "STALE"): DecisionDelta => ({
    status, barsBack, earlierTime: null, currentTime: null,
    before: null, after: null, levelEvents: [],
    change: { pricePct: null, atrPct: null, rsiPoints: null,
      directionBefore: null, directionAfter: null, directionChanged: false },
  });
  if (!Number.isFinite(fetchedAt) || !Number.isInteger(barsBack) || barsBack < 1 || barsBack > 120) {
    return empty("INSUFFICIENT");
  }
  const latest = analyzeAutoChart(observed, interval, fetchedAt);
  if (latest.status === "STALE") return empty("STALE");
  if (latest.status !== "READY" || latest.rows.length < barsBack + 60) {
    return empty("INSUFFICIENT");
  }
  const earlierBars = latest.rows.slice(0, -barsBack);
  const earlierLast = earlierBars.at(-1);
  if (!earlierLast) return empty("INSUFFICIENT");

  // Analyzer uses only bars closed by "asOf". The extra millisecond keeps
  // historical bars inside the closed-candle guard.
  const asOf = earlierLast.closeTime + 1;
  const earlier = analyzeAutoChart(earlierBars, interval, asOf);
  if (earlier.status !== "READY") return empty("INSUFFICIENT");

  const pct = (a: number | null, b: number | null): number | null =>
    a != null && b != null && Number.isFinite(a) && Number.isFinite(b) && a > 0 ?
      (b - a) / a * 100 : null;
  const difference = (a: number | null, b: number | null): number | null =>
    a != null && b != null && Number.isFinite(a) && Number.isFinite(b) ? b - a : null;

  return {
    status: "READY",
    barsBack,
    earlierTime: earlier.lastCloseTime,
    currentTime: latest.lastCloseTime,
    before: earlier,
    after: latest,
    change: {
      pricePct: pct(earlier.latestPrice, latest.latestPrice),
      atrPct: pct(earlier.atr14, latest.atr14),
      rsiPoints: difference(earlier.rsi14, latest.rsi14),
      directionBefore: earlier.direction,
      directionAfter: latest.direction,
      directionChanged: earlier.direction !== latest.direction,
    },
    levelEvents: matchDeltaLevels(
      [...earlier.supports, ...earlier.resistances],
      [...latest.supports, ...latest.resistances],
      earlier.atr14, earlier.latestPrice,
    ),
  };
}

export function matchDeltaLevels(
  earlier: readonly AutoChartLevel[],
  current: readonly AutoChartLevel[],
  earlierAtr: number | null,
  earlierPrice: number | null,
): DeltaLevelEvent[] {
  const valid = (v: AutoChartLevel) =>
    Number.isFinite(v.price) && v.price > 0 &&
    Number.isFinite(v.touches) && v.touches >= 1 &&
    (v.kind === "support" || v.kind === "resistance");
  const previous = earlier.filter(valid);
  const newest = current.filter(valid);
  // Comparing levels at different times must not use *future volatility*
  // to widen the historic matching tolerance.
  const tolerance = Math.max((earlierPrice ?? 0) * .003, (earlierAtr ?? 0) * .6);
  const pairs: Array<{ i: number; j: number; dist: number }> = [];
  for (let i = 0; i < previous.length; i++) {
    for (let j = 0; j < newest.length; j++) {
      const a = previous[i]!, b = newest[j]!;
      const dist = Math.abs(a.price - b.price);
      if (a.kind === b.kind && dist <= tolerance) pairs.push({ i, j, dist });
    }
  }
  pairs.sort((a, b) => a.dist - b.dist || a.i - b.i || a.j - b.j);
  const matchedOld = new Set<number>(), matchedNew = new Set<number>();
  const events: DeltaLevelEvent[] = [];
  for (const { i, j, dist } of pairs) {
    if (matchedOld.has(i) || matchedNew.has(j)) continue;
    matchedOld.add(i); matchedNew.add(j);
    const a = previous[i]!, b = newest[j]!;
    if (Math.abs(a.price - b.price) > Math.max(a.price * .0001, .000001) ||
        a.touches !== b.touches || a.lastTime !== b.lastTime) {
      events.push({ kind: "UPDATED", side: b.kind, before: a, after: b,
        distance: dist, touchChange: b.touches - a.touches });
    }
  }
  previous.forEach((a, i) => {
    if (!matchedOld.has(i)) events.push({
      kind: "NO_LONGER_DETECTED", side: a.kind,
      before: a, after: null, distance: null, touchChange: null,
    });
  });
  newest.forEach((b, j) => {
    if (!matchedNew.has(j)) events.push({
      kind: "ADDED", side: b.kind,
      before: null, after: b, distance: null, touchChange: null,
    });
  });
  return events;
}
