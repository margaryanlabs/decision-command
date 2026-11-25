import type { Candle } from "../../src/data/market/market-intelligence.ts";
import { analyzeAutoChart } from "../../src/domain/auto-chart-analysis.ts";
import { buildChartIntelligence, type ChartIntelligenceObject } from "../../src/domain/chart-intelligence.ts";
import { analyzeChartStructure } from "../../src/domain/veto-charts-structure.ts";

export const comparisonInterval = "1h";
export const comparisonSymbol = "BTC";
export const comparisonBarCount = 120;
export const comparisonHistoryLimit = 240;

type ComparisonObject = ChartIntelligenceObject & {
  line: { from: number; to: number; startPrice: number; endPrice: number } | null;
};

export function buildEngineComparison(rows: readonly Candle[], asOf: number) {
  const result = analyzeAutoChart(rows, comparisonInterval, asOf);
  const timestampByClose = new Map(result.rows.map((row) => [row.closeTime, row.openTime]));
  const firstVisibleClose = result.rows.at(-comparisonBarCount)?.closeTime ?? 0;
  const candidates = buildChartIntelligence(
    result,
    analyzeChartStructure(result),
    comparisonSymbol,
    comparisonInterval,
    asOf,
  );
  const objects = candidates.flatMap<ComparisonObject>((object) => {
    if (object.confirmedAt > asOf) return [];
    if (object.kind === "support_zone" || object.kind === "resistance_zone") {
      return [{ ...object, line: null }];
    }
    if (object.kind !== "trendline" || object.endTime < firstVisibleClose) return [];
    const first = object.anchors[0];
    const from = first && timestampByClose.get(first.time);
    const to = timestampByClose.get(object.endTime);
    if (!first || from == null || to == null || from >= to) return [];
    return [{
      ...object,
      line: { from, to, startPrice: first.price, endPrice: object.endPrice },
    }];
  }).slice(0, 12);
  return { result, objects };
}

export type EngineComparison = ReturnType<typeof buildEngineComparison>;
