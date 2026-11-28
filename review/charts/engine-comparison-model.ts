import type { Candle } from "../../src/data/market/market-intelligence.ts";
import { analyzeAutoChart, type AutoChartResult } from "../../src/domain/auto-chart-analysis.ts";
import { buildChartIntelligence } from "../../src/domain/chart-intelligence.ts";
import { analyzeChartStructure } from "../../src/domain/veto-charts-structure.ts";
import { buildChartScenarios, type ChartScenario } from "../../src/domain/chart-scenarios.ts";
import { projectRendererEvidence, projectRendererLayers, type RendererEvidence, type RendererLayer } from "../../src/domain/chart-renderer-evidence.ts";

export const comparisonInterval = "1h";
export const comparisonSymbol = "BTC";
export const comparisonBarCount = 120;
export const comparisonHistoryLimit = 240;
export const comparisonMediumHistoryLimit = 1_000;
export const comparisonDeepHistoryLimit = 3_000;
export const comparisonHourMs = 3_600_000;

export type ComparisonObject = RendererEvidence;

export type EngineComparison = {
  result: AutoChartResult;
  objects: RendererEvidence[];
  plot: AutoChartResult;
  scenarios: ChartScenario[];
  extendedLayers: RendererLayer[];
  extendedObjects: RendererEvidence[];
};

export function buildEngineComparison(rows: readonly Candle[], asOf: number, limit = comparisonHistoryLimit): EngineComparison {
  const result = analyzeAutoChart(rows, comparisonInterval, asOf);
  const firstVisibleClose = result.rows.at(-comparisonBarCount)?.closeTime ?? 0;
  const structure = analyzeChartStructure(result);
  const candidates = buildChartIntelligence(
    result,
    structure,
    comparisonSymbol,
    comparisonInterval,
    asOf,
  );
  const evidence = projectRendererEvidence(result.rows, candidates, {
    symbol: comparisonSymbol, interval: comparisonInterval,
    source: "Hyperliquid/candleSnapshot", asOf,
  });
  const objects = evidence.projected.filter(object =>
    object.kind !== "trendline" || object.endTime >= firstVisibleClose,
  ).slice(0, 12);
  // Deep rows arrive through the time- and venue-validated exchange adapter.
  // Keep the normal analyzer's 240-bar contract and retain a contiguous display suffix.
  let history = result.rows;
  if ((limit === comparisonMediumHistoryLimit || limit === comparisonDeepHistoryLimit) && result.status === "READY") {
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
  const extended = projectRendererEvidence(result.rows, candidates, {
    symbol: comparisonSymbol, interval: comparisonInterval, source: "Hyperliquid/candleSnapshot", asOf,
  }, true).projected.filter(o => o.kind === "swing" || o.kind === "structure_event" || o.kind === "fibonacci");
  const extendedLayers = projectRendererLayers(result, extended, {
    symbol: comparisonSymbol, interval: comparisonInterval, source: "Hyperliquid/candleSnapshot", asOf,
  }, result.lastCloseTime).layers;
  const extendedObjects = extended.filter(o => extendedLayers.some(layer => layer.id === o.id));
  return { result, objects, plot, scenarios, extendedLayers, extendedObjects };
}

