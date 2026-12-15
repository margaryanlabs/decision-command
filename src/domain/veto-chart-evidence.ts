import {
  buildChartIntelligence,
  type ChartContext,
  type ChartCandleSource,
  type ChartIntelligenceObject,
} from "./chart-intelligence.ts";
import { analyzeChartStructure } from "./veto-charts-structure.ts";
import { analyzeAutoChart } from "./auto-chart-analysis.ts";
import { NATIVE_FIXED_CHART_INTERVALS } from "./chart-native-intervals.ts";
import type { ChartCommand } from "./veto-chart-command.ts";
import type { Candle } from "../data/market/market-intelligence.ts";

export function closedSeries(rows: readonly Candle[], step: number, cutoff: number) {
  return (
    Number.isSafeInteger(step) &&
    step > 0 &&
    Number.isSafeInteger(cutoff) &&
    rows.length > 0 &&
    rows.at(-1)?.closeTime === cutoff - 1 &&
    rows.every(
      (b, i) =>
        Number.isSafeInteger(b.openTime) &&
        b.openTime > 0 &&
        b.openTime % step === 0 &&
        b.closeTime === b.openTime + step - 1 &&
        (i === 0 || b.openTime === rows[i - 1]!.closeTime + 1) &&
        [b.low, b.high, b.open, b.close].every((x) => Number.isFinite(x) && x > 0) &&
        b.low <= Math.min(b.open, b.close) &&
        b.high >= Math.max(b.open, b.close) &&
        Number.isFinite(b.volume) &&
        b.volume >= 0,
    )
  );
}

export function archiveContext(rows: Candle[]): ChartContext {
  const asOf = rows.at(-1)!.closeTime + 1;
  const result = analyzeAutoChart(rows, "4h", asOf);
  const structure = analyzeChartStructure(result);
  return {
    symbol: "BTC",
    interval: "4h",
    asOf,
    result,
    structure,
    replaying: true,
    selectedObjectId: null,
    objects: buildChartIntelligence(
      result,
      structure,
      "BTC",
      "4h",
      asOf,
      "Hyperliquid/candleSnapshot",
    ),
  };
}

// Only canonical registry objects with observed pivot prices and confirmation
// candles are eligible. One touch is not a confirmed zone.
export function confirmedObjects(
  context: ChartContext,
  source: ChartCandleSource,
  kind: ChartCommand["kind"],
) {
  const { result, symbol, interval, asOf, objects } = context;
  const { rows, latestPrice: price } = result;
  if (
    result.status !== "READY" ||
    price == null ||
    rows.at(-1)?.close !== price ||
    result.lastCloseTime !== asOf - 1 ||
    !closedSeries(rows, NATIVE_FIXED_CHART_INTERVALS[interval], asOf) ||
    new Set(objects.map((o) => o.id)).size !== objects.length
  )
    return [];
  const times = new Set(rows.map((b) => b.closeTime));
  const valid = objects.filter(
    (o) =>
      o.source === source &&
      o.symbol === symbol &&
      o.interval === interval &&
      o.asOf === asOf &&
      o.confirmedAt < asOf &&
      times.has(o.confirmedAt) &&
      o.candleRefs.length &&
      o.candleRefs.every((t) => times.has(t)) &&
      o.anchors.length >= 2 &&
      new Set(o.anchors.map((a) => a.time)).size === o.anchors.length &&
      o.anchors.length === o.evidenceRefs.length &&
      o.anchors.every((a, i) => {
        const b = rows[a.index];
        const event = o.kind === "structure_event" && i === 1;
        return (
          b &&
          a.time === b.closeTime &&
          a.confirmedAt === rows[a.index + (event ? 0 : 3)]?.closeTime &&
          a.confirmedAt <= o.confirmedAt &&
          (event ? b.close === a.price : b.high === a.price || b.low === a.price) &&
          o.candleRefs.includes(a.time) &&
          o.evidenceRefs[i] === "candle:" + symbol + ":" + interval + ":" + a.time
        );
      }),
  );
  const side = (side: "support" | "resistance") =>
    valid
      .filter(
        (o) =>
          o.kind === side + "_zone" &&
          o.state === "ACTIVE" &&
          o.side === side &&
          o.band &&
          o.band[0] === Math.min(...o.anchors.map((a) => a.price)) &&
          o.band[1] === Math.max(...o.anchors.map((a) => a.price)) &&
          o.price === o.anchors.reduce((mean, a, i) => mean + (a.price - mean) / (i + 1), 0) &&
          o.price >= o.band[0] &&
          o.price <= o.band[1] &&
          (side === "support" ? o.band[1] < price : o.band[0] > price),
      )
      .sort((a, b) => (side === "support" ? b.band![1] - a.band![1] : a.band![0] - b.band![0]));
  switch (kind) {
    case "highlight_support":
      return side("support").slice(0, 1);
    case "highlight_resistance":
      return side("resistance").slice(0, 1);
    case "highlight_key_levels":
      return [...side("support"), ...side("resistance")]
        .sort((a, b) => b.priority.score - a.priority.score)
        .slice(0, 4);
    case "draw_trendline":
      return valid
        .filter((o) => o.kind === "trendline" && o.state === "ACTIVE")
        .sort((a, b) => b.confirmedAt - a.confirmedAt)
        .slice(0, 1);
    case "draw_fibonacci": {
      const candidates = valid.filter(
        (o) =>
          o.kind === "fibonacci" &&
          o.state === "ACTIVE" &&
          o.anchors.length === 2 &&
          o.anchors[0]!.time < o.anchors[1]!.time &&
          o.anchors[0]!.price !== o.anchors[1]!.price,
      );
      return candidates.length === 1 ? candidates : [];
    }
    case "highlight_structure_event":
      return valid
        .filter(
          (o) =>
            o.kind === "structure_event" && o.state === "CONFIRMED" && o.label.startsWith("BOS"),
        )
        .sort((a, b) => b.confirmedAt - a.confirmedAt)
        .slice(0, 1);
    default:
      return [];
  }
}
export function objectSummary(o: ChartIntelligenceObject, ru: boolean) {
  const p = (n: number) =>
    Number(n.toPrecision(8)).toLocaleString(ru ? "ru-RU" : "en-US", { maximumFractionDigits: 12 });
  if (o.band)
    return (
      (o.side === "support"
        ? ru
          ? "Поддержка"
          : "Support"
        : ru
          ? "Сопротивление"
          : "Resistance") +
      " · " +
      o.band.map(p).join(" – ") +
      " · " +
      (ru ? "экстремумы" : "pivots") +
      " × " +
      o.anchors.length
    );
  return (
    (o.kind === "trendline"
      ? ru
        ? "Трендовая"
        : "Trendline"
      : o.kind === "fibonacci"
        ? "Fibonacci"
        : o.label) +
    " · " +
    o.anchors.map((a) => p(a.price)).join(" → ")
  );
}
