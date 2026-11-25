import type { Candle } from "../../src/data/market/market-intelligence.ts";
import { analyzeAutoChart } from "../../src/domain/auto-chart-analysis.ts";
import { buildChartIntelligence, type ChartIntelligenceObject } from "../../src/domain/chart-intelligence.ts";
import { analyzeChartStructure } from "../../src/domain/veto-charts-structure.ts";
import { buildChartScenarios } from "../../src/domain/chart-scenarios.ts";

export const comparisonInterval = "1h";
export const comparisonSymbol = "BTC";
export const comparisonBarCount = 120;
export const comparisonHistoryLimit = 240;
export const comparisonDeepHistoryLimit = 3_000;
export const comparisonHourMs = 3_600_000;

export type ComparisonObject = ChartIntelligenceObject & {
  line: { from: number; to: number; startPrice: number; endPrice: number } | null;
};

export function buildEngineComparison(rows: readonly Candle[], asOf: number, limit = comparisonHistoryLimit) {
  const result = analyzeAutoChart(rows, comparisonInterval, asOf);
  const timestampByClose = new Map(result.rows.map((row) => [row.closeTime, row.openTime]));
  const firstVisibleClose = result.rows.at(-comparisonBarCount)?.closeTime ?? 0;
  const structure = analyzeChartStructure(result);
  const candidates = buildChartIntelligence(
    result,
    structure,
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
  // Deep rows arrive through the time- and venue-validated exchange adapter.
  // Keep the normal analyzer's 240-bar contract and retain a contiguous display suffix.
  let history = result.rows;
  if (limit === comparisonDeepHistoryLimit && result.status === "READY") {
    const closed = rows.filter((row) => row.closeTime < asOf).slice(-limit);
    let first = closed.length - 1;
    while (first > 0 && closed[first]!.openTime - closed[first - 1]!.openTime === comparisonHourMs) {
      first--;
    }
    const suffix = closed.slice(Math.max(0, first));
    if (suffix.length > history.length && suffix.at(-1)?.closeTime === result.lastCloseTime) history = suffix;
  }
  const plot = { ...result, rows: history };
  // Reuse the actual production conditional scenario engine. A comparison
  // exposes only scenarios whose trigger AND opposing boundary can be traced
  // to the same displayed object registry; it is not a trading signal.
  const scenarios = buildChartScenarios({
    symbol: comparisonSymbol, interval: comparisonInterval, asOf,
    result, structure, objects: candidates, replaying: false, selectedObjectId: null,
  }).filter(scenario => scenario.state === "CONDITIONAL" &&
    scenario.trigger != null && objects.some(o => o.id === scenario.evidenceObjectId) &&
    (scenario.opposingEvidenceObjectId == null ||
      objects.some(o => o.id === scenario.opposingEvidenceObjectId)));
  return { result, objects, plot, scenarios };
}

export type EngineComparison = ReturnType<typeof buildEngineComparison>;
