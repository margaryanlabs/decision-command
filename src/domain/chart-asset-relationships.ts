import type { Candle } from "../data/market/market-intelligence.ts";
import { AUTO_CHART_INTERVALS, closedAutoChartCandles } from "./auto-chart-analysis.ts";
import type { VetoMarket } from "./veto-market-catalog.ts";

const HOUR = AUTO_CHART_INTERVALS["1h"];

/** Compare BTC only within the same verified venue, market type and quote. */
export function verifiedBtcReference(selected: VetoMarket, markets: readonly VetoMarket[]) {
  if (selected.base === "BTC" || selected.dex !== undefined) return null;
  return markets.find(market => market.base === "BTC" && market.coin !== selected.coin &&
    market.venue === selected.venue && market.kind === selected.kind && market.quote === selected.quote &&
    market.binanceMarket === selected.binanceMarket && market.dex === undefined) ?? null;
}

export function chartReturnRelationship(
  left: readonly Candle[], right: readonly Candle[], asOf: number, hours: 24 | 168,
) {
  const a = closedAutoChartCandles(left, "1h", asOf);
  const b = new Map(closedAutoChartCandles(right, "1h", asOf).map(bar => [bar.closeTime, bar]));
  const base = a.at(-hours - 1), end = a.at(-1);
  if (!base || !end || asOf - end.closeTime > 2 * HOUR || end.closeTime - base.closeTime !== hours * HOUR)
    return null;
  let lastA = base, lastB = b.get(base.closeTime);
  if (!lastB) return null;
  const pairs: [number, number][] = [];
  for (const close of a.slice(-hours)) {
    const other = b.get(close.closeTime);
    if (!other || close.closeTime !== lastA.closeTime + HOUR) return null;
    pairs.push([Math.log(close.close / lastA.close), Math.log(other.close / lastB.close)]);
    lastA = close;
    lastB = other;
  }
  const avgA = pairs.reduce((sum, pair) => sum + pair[0], 0) / hours;
  const avgB = pairs.reduce((sum, pair) => sum + pair[1], 0) / hours;
  let covariance = 0, varianceA = 0, varianceB = 0;
  for (const [x, y] of pairs) {
    covariance += (x - avgA) * (y - avgB);
    varianceA += (x - avgA) ** 2;
    varianceB += (y - avgB) ** 2;
  }
  const factor = Math.sqrt(varianceA * varianceB);
  if (!Number.isFinite(factor) || factor <= 1e-20) return null;
  return { coefficient: Math.max(-1, Math.min(1, covariance / factor)), samples: pairs.length,
    first: base.closeTime, last: end.closeTime };
}
