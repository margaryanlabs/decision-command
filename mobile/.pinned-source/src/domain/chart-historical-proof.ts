import type { Candle } from "../data/market/market-intelligence.ts";
import { analyzeAutoChart, AUTO_CHART_INTERVALS, settledAutoChartHistory, type AutoChartInterval } from "./auto-chart-analysis.ts";
import { chartSetupExcursion, evaluateChartSetup, trackChartSetup } from "./chart-decision-cockpit.ts";
import { buildChartIntelligence, type ChartContext } from "./chart-intelligence.ts";
import { buildChartScenarios } from "./chart-scenarios.ts";
import { chartCandleSourceForSymbol } from "./chart-venue-capabilities.ts";
import { analyzeChartStructure } from "./veto-charts-structure.ts";

export const HISTORICAL_PROOF_LIMIT = 500;
const WARMUP = 120;
const HORIZON = 12;
// Origins are pinned to exchange time. Neither provider response length nor
// the presence of a setup changes the schedule of subsequent observations.
const STRIDE = HORIZON + 1;
type Outcome = "ABSTAIN" | "GAP" | "EXPIRED" | "INVALIDATED" | "CONFIRMED" | "CONFIRMED_THEN_INVALIDATED";

type Observation = {
  origin: number;
  end: number;
  direction: "ABOVE" | "BELOW" | null;
  outcome: Outcome;
  confirmation: number | null;
  favorablePct: number | null;
  adversePct: number | null;
};
type Sample = {
  checked: number;
  gaps: number;
  abstained: number;
  setups: number;
  confirmed: number;
  invalidatedAfterConfirmation: number;
  medianMfe: number | null;
  medianMae: number | null;
};

function median(values: number[]): number | null {
  if (!values.length) return null;
  values.sort((a, b) => a - b);
  const upper = Math.floor(values.length / 2);
  return (values[Math.floor((values.length - 1) / 2)]! + values[upper]!) / 2;
}

function summarize(rows: Observation[]): Sample {
  const confirmed = rows.filter(row => row.confirmation !== null);
  return {
    checked: rows.length,
    gaps: rows.filter(row => row.outcome === "GAP").length,
    abstained: rows.filter(row => row.outcome === "ABSTAIN").length,
    setups: rows.filter(row => row.direction !== null).length,
    confirmed: confirmed.length,
    invalidatedAfterConfirmation: confirmed.filter(row => row.outcome === "CONFIRMED_THEN_INVALIDATED").length,
    medianMfe: median(confirmed.flatMap(row => row.favorablePct === null ? [] : [row.favorablePct])),
    medianMae: median(confirmed.flatMap(row => row.adversePct === null ? [] : [row.adversePct])),
  };
}

/** Chronological fixed-rule replay. Each decision sees its own prefix, and the
 * evaluator then receives exactly the next twelve settled bars. */
export function buildChartHistoricalProof(raw: readonly Candle[], symbol: string, interval: AutoChartInterval, asOf: number) {
  const span = AUTO_CHART_INTERVALS[interval];
  const closed = settledAutoChartHistory(raw, interval, asOf);
  const latest = closed.at(-1)?.closeTime;
  if (latest === undefined) return null;
  const rows = closed.filter(row => row.closeTime >= latest - (HISTORICAL_PROOF_LIMIT - 1) * span);
  const first = rows[0];
  const last = rows.at(-1);
  if (!first || !last) return null;
  const source = chartCandleSourceForSymbol(symbol);
  const byClose = new Map(rows.map(row => [row.closeTime, row]));
  const initialSlot = Math.ceil(((first.closeTime + 1) / span + WARMUP - 1) / STRIDE) * STRIDE;
  const lastSlot = Math.floor((last.closeTime + 1) / span) - HORIZON;
  const observations: Observation[] = [];
  for (let slot = initialSlot; slot <= lastSlot; slot += STRIDE) {
    const origin = slot * span - 1;
    const end = origin + HORIZON * span;
    const base: Observation = { origin, end, outcome: "GAP", direction: null, confirmation: null, favorablePct: null, adversePct: null };
    const sample: Candle[] = [];
    for (let stamp = origin - (WARMUP - 1) * span; stamp <= end; stamp += span) {
      const row = byClose.get(stamp);
      if (!row) break;
      sample.push(row);
    }
    if (sample.length !== WARMUP + HORIZON) {
      observations.push(base);
      continue;
    }
    const cut = origin + 1;
    const result = analyzeAutoChart(sample.slice(0, WARMUP), interval, cut);
    const structure = analyzeChartStructure(result);
    const objects = buildChartIntelligence(result, structure, symbol, interval, cut, source);
    const context: ChartContext = {
      symbol, interval, asOf: cut, result, structure, objects, replaying: false, selectedObjectId: null,
    };
    const primary = buildChartScenarios(context).find(row => row.category === "PRIMARY" && row.invalidation !== null);
    const track = primary && trackChartSetup(context, primary, primary.contextKey);
    if (!track || !primary?.direction) {
      observations.push({ ...base, outcome: "ABSTAIN" });
      continue;
    }
    const outcomeContext: ChartContext = {
      ...context, asOf: end + 1, result: { ...result, rows: sample, lastCloseTime: end },
    };
    const measured = evaluateChartSetup(track, outcomeContext, true);
    if (measured.evidenceIssue) {
      observations.push(base);
      continue;
    }
    const invalidated = measured.state === "INVALIDATED";
    const excursion = chartSetupExcursion(track, measured, outcomeContext);
    observations.push({
      ...base,
      direction: primary.direction,
      outcome: measured.confirmed
        ? (invalidated ? "CONFIRMED_THEN_INVALIDATED" : "CONFIRMED")
        : (invalidated ? "INVALIDATED" : "EXPIRED"),
      confirmation: measured.confirmed?.closeTime ?? null,
      favorablePct: excursion?.favorable ?? null,
      adversePct: excursion?.adverse ?? null,
    });
  }
  if (!observations.length) return null;
  const boundary = Math.floor(observations.length * .65);
  return {
    source,
    interval,
    symbol,
    firstClose: first.closeTime,
    lastClose: last.closeTime,
    bars: rows.length,
    earlier: summarize(observations.slice(0, boundary)),
    later: summarize(observations.slice(boundary)),
    laterFrom: observations[boundary]!.origin,
    observations,
    warmup: WARMUP,
    horizon: HORIZON,
  };
}
