import type { Candle } from "../data/market/market-intelligence.ts";
import type { ChartCandleSource, ChartIntelligenceObject } from "./chart-intelligence.ts";
import type { AutoChartInterval } from "./auto-chart-analysis.ts";

export type RendererEvidence = ChartIntelligenceObject & {
  line: { from: number; to: number; startPrice: number; endPrice: number } | null;
};
export type RendererEvidenceContext = {
  symbol: string;
  interval: AutoChartInterval;
  source: ChartCandleSource;
  asOf: number;
};

/** Geometry only: no reanalysis, generated prices, identity changes or future bars.
 * Unsupported objects are explicit so a partial Canvas renderer cannot silently
 * replace a complete terminal. Use the same registry for selection and evidence. */
export function projectRendererEvidence(
  rows: readonly Candle[],
  objects: readonly ChartIntelligenceObject[],
  context: RendererEvidenceContext,
) {
  const observed = new Map(rows.filter(row => row.closeTime < context.asOf)
    .map(row => [row.closeTime, row.openTime]));
  const projected: RendererEvidence[] = [];
  const unsupportedIds: string[] = [];
  const withheldIds: string[] = [];
  const validPrice = (price: number) => Number.isFinite(price) && price > 0;
  for (const object of objects) {
    if (object.symbol !== context.symbol || object.interval !== context.interval ||
        object.source !== context.source || !Number.isFinite(object.confirmedAt) ||
        object.confirmedAt >= context.asOf ||
        !observed.has(object.confirmedAt) || !validPrice(object.price) ||
        !object.anchors.length ||
        !object.anchors.every(anchor => observed.has(anchor.time) &&
          observed.has(anchor.confirmedAt) && anchor.confirmedAt <= object.confirmedAt &&
          validPrice(anchor.price)) ||
        !object.candleRefs.length || !object.candleRefs.every(time => observed.has(time))) {
      withheldIds.push(object.id);
      continue;
    }
    if (object.kind === "support_zone" || object.kind === "resistance_zone") {
      projected.push({ ...object, line: null });
      continue;
    }
    if (object.kind !== "trendline") {
      unsupportedIds.push(object.id);
      continue;
    }
    const first = object.anchors[0]!;
    const from = observed.get(first.time);
    const to = observed.get(object.endTime);
    if (from == null || to == null || from >= to || !validPrice(object.endPrice)) {
      withheldIds.push(object.id);
      continue;
    }
    projected.push({ ...object, line: { from, to, startPrice: first.price, endPrice: object.endPrice } });
  }
  return { projected, unsupportedIds, withheldIds };
}
