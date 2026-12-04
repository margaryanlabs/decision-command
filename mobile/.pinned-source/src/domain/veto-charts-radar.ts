import type { AutoChartDirection, AutoChartLevel, AutoChartResult } from "./auto-chart-analysis";

export type RadarStatus = "READY" | "STALE" | "INSUFFICIENT" | "SOURCE_ERROR" | "LOADING";
export type RadarProximity = "NEAR" | "AWAY" | "UNKNOWN";
export type RadarObservation = {
  symbol: string;
  status: RadarStatus;
  direction: AutoChartDirection | null;
  price: number | null;
  move20Pct: number | null;
  atr14: number | null;
  lastClosedAt: number | null;
  nearestLevel: AutoChartLevel | null;
  distancePct: number | null;
  distanceAtr: number | null;
  proximity: RadarProximity;
  inspectedBars: number;
};

/**
 * All radar facts derive from the same verified AutoCharts result as the main
 * chart. "Near" means price is within 1 ATR of an observed confirmed pivot
 * cluster; it does not represent an opportunity, signal or probability.
 */
export function summarizeRadarObservation(
  symbol: string,
  analysis: AutoChartResult,
): RadarObservation {
  const validPrice =
    analysis.latestPrice != null &&
    Number.isFinite(analysis.latestPrice) &&
    analysis.latestPrice > 0;
  const sourceReady = analysis.status === "READY" && analysis.rows.length >= 60 && validPrice;
  const base: RadarObservation = {
    symbol,
    status: analysis.status === "READY" && !sourceReady ? "INSUFFICIENT" : analysis.status,
    direction: null,
    price: null,
    move20Pct: null,
    atr14: null,
    lastClosedAt: analysis.lastCloseTime,
    nearestLevel: null,
    distancePct: null,
    distanceAtr: null,
    proximity: "UNKNOWN",
    inspectedBars: analysis.rows.length,
  };
  if (!sourceReady) return base;
  const price = analysis.latestPrice!;
  const level =
    [...analysis.supports, ...analysis.resistances]
      .filter(
        (v) =>
          Number.isFinite(v.price) &&
          v.price > 0 &&
          (v.kind === "support" ? v.price < price : v.price > price),
      )
      .sort((a, b) => Math.abs(a.price - price) - Math.abs(b.price - price))[0] ?? null;
  const distance = level ? Math.abs(level.price - price) : null;
  const atr =
    analysis.atr14 != null && Number.isFinite(analysis.atr14) && analysis.atr14 > 0
      ? analysis.atr14
      : null;
  const distanceAtr = distance != null && atr != null ? distance / atr : null;
  const distancePct = distance != null ? (distance / price) * 100 : null;
  return {
    ...base,
    status: "READY",
    direction: analysis.direction,
    price,
    move20Pct: analysis.lastChangePct,
    atr14: atr,
    nearestLevel: level,
    distancePct,
    distanceAtr,
    proximity: distanceAtr == null ? "UNKNOWN" : distanceAtr <= 1 ? "NEAR" : "AWAY",
  };
}

export function radarUnavailable(
  symbol: string,
  status: "SOURCE_ERROR" | "LOADING",
): RadarObservation {
  return {
    symbol,
    status,
    direction: null,
    price: null,
    move20Pct: null,
    atr14: null,
    lastClosedAt: null,
    nearestLevel: null,
    distancePct: null,
    distanceAtr: null,
    proximity: "UNKNOWN",
    inspectedBars: 0,
  };
}

/** Near-level candidates first, then remaining verified observations, then stale/errors. */
export function rankRadarObservations(items: readonly RadarObservation[]): RadarObservation[] {
  return [...items].sort((a, b) => {
    const tier = (item: RadarObservation) =>
      item.status !== "READY" ? 2 : item.proximity === "NEAR" ? 0 : 1;
    const aTier = tier(a),
      bTier = tier(b);
    if (aTier !== bTier) return aTier - bTier;
    if (aTier === 0 || aTier === 1) {
      const distanceA = a.distanceAtr ?? Number.POSITIVE_INFINITY;
      const distanceB = b.distanceAtr ?? Number.POSITIVE_INFINITY;
      if (distanceA !== distanceB) return distanceA - distanceB;
    }
    return a.symbol.localeCompare(b.symbol);
  });
}
