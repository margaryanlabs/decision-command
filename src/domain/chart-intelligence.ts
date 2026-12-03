import type {
  AutoChartInterval,
  AutoChartLevel,
  AutoChartPivot,
  AutoChartResult,
} from "./auto-chart-analysis.ts";
import type { ChartStructure } from "./veto-charts-structure.ts";
import type {NativeChartInterval} from "./chart-native-intervals.ts";
import { buildChartEventStudy } from "./chart-event-study.ts";

export type ChartMode = "clean" | "intelligence" | "scenarios" | "forensic";
export type ChartLayer = "levels" | "ema" | "fibonacci" | "pivots" | "trendlines" | "structure";
export type IntelligenceKind =
  "support_zone" | "resistance_zone" | "trendline" | "swing" | "structure_event" | "fibonacci";
export type ChartAnchor = { time: number; price: number; index: number; confirmedAt: number };
/** The candle provider is provenance, never guessed from a display ticker. */
export type ChartCandleSource = "Hyperliquid/candleSnapshot" | "Binance/klines";
export type ChartIntelligenceObject<I extends NativeChartInterval=AutoChartInterval> = {
  id: string;
  kind: IntelligenceKind;
  symbol: string;
  interval: I;
  source: ChartCandleSource;
  asOf: number;
  confirmedAt: number;
  algorithmVersion: "veto-chart-objects/10.1";
  algorithm: string;
  parameters: Record<string, number | string>;
  anchors: ChartAnchor[];
  candleRefs: number[];
  state: "ACTIVE" | "BROKEN" | "CONFIRMED" | "CANDIDATE";
  validity: string;
  invalidation: string;
  evidenceRefs: string[];
  label: string;
  side: "support" | "resistance" | "neutral";
  price: number;
  endTime: number;
  endPrice: number;
  band: [number, number] | null;
  legacyRef: string;
  priority: {
    score: number;
    recency: number;
    confirmations: number;
    structural: number;
    proximity: number;
    quality: number;
  };
};
export type ChartContext = {
  symbol: string;
  interval: AutoChartInterval;
  asOf: number;
  result: AutoChartResult;
  structure: ChartStructure;
  objects: ChartIntelligenceObject[];
  replaying: boolean;
  selectedObjectId: string | null;
  /** View context is navigation metadata, never a smaller analysis data source. */
  visibleWindow?: {
    firstCloseTime: number | null;
    lastCloseTime: number | null;
    bars: number;
    futureBars: number;
  };
  activeScenarioId?: string | null;
};
/** Market slice identity: independent of which evidence object is currently focused. */
export const chartSliceKey = (context: ChartContext) => {
  // Client revision guard, not a signature: a corrected bar also makes old actions stale.
  let revision = 2166136261;
  for (const candle of context.result.rows) {
    const text = [
      candle.openTime,
      candle.closeTime,
      candle.open,
      candle.high,
      candle.low,
      candle.close,
      candle.volume,
    ].join(",");
    for (let i = 0; i < text.length; i++)
      revision = Math.imul(revision ^ text.charCodeAt(i), 16777619);
  }
  return [
    context.symbol,
    context.interval,
    context.asOf,
    context.result.status,
    context.replaying ? "replay" : "observed",
    (revision >>> 0).toString(16),
  ].join(":");
};

/** Interaction context: pending Ask VETO actions must retire when focus changes. */
const contextKeyFromSlice = (context: ChartContext, sliceKey: string) =>
  sliceKey +
  ":focus:" +
  (context.selectedObjectId ?? "no-selection") +
  (context.visibleWindow
    ? ":window:" +
      [
        context.visibleWindow.firstCloseTime,
        context.visibleWindow.lastCloseTime,
        context.visibleWindow.bars,
        context.visibleWindow.futureBars,
      ].join(":")
    : "") +
  (context.activeScenarioId ? ":scenario:" + context.activeScenarioId : "");
export const chartContextKey = (context: ChartContext) => contextKeyFromSlice(context, chartSliceKey(context));
/** Derive both keys in one pass, without caching mutable source candles. */
export const chartContextKeys = (context: ChartContext) => {
  const sliceKey = chartSliceKey(context);
  return { sliceKey, contextKey: contextKeyFromSlice(context, sliceKey) };
};
export const legacyLevelRef = (level: AutoChartLevel) => level.kind + ":" + level.price;

export const chartObjectLayer = (o: ChartIntelligenceObject<NativeChartInterval>): ChartLayer =>
  o.kind.endsWith("zone")
    ? "levels"
    : o.kind === "trendline"
      ? "trendlines"
      : o.kind === "structure_event"
        ? "structure"
        : o.kind === "swing"
          ? "pivots"
          : "fibonacci";
export function chartObjectLabel(o: ChartIntelligenceObject<NativeChartInterval>, ru: boolean): string {
  if (o.kind === "structure_event") {
    const direction = o.label.endsWith("UP") ? "↑" : "↓";
    // Display names are explanatory only: keep immutable BOS_*/SHIFT? raw
    // evidence labels for provenance, tools and historical replay.
    return o.state === "CANDIDATE"
      ? ru
        ? `SHIFT? ${direction} · кандидат смены структуры`
        : `SHIFT? ${direction} · structure-shift candidate`
      : ru
        ? `BOS ${direction} · закрытие за swing`
        : `BOS ${direction} · close beyond swing`;
  }
  if (!ru) return o.label;
  if (o.kind === "support_zone") return "Зона поддержки";
  if (o.kind === "resistance_zone") return "Зона сопротивления";
  if (o.kind === "trendline")
    return o.side === "support" ? "Трендовая линия поддержки" : "Трендовая линия сопротивления";
  if (o.kind === "fibonacci") return "Fibonacci · подтверждённый swing";
  return o.label;
}

/** A single adapter: canvas, inspector, scenarios, tools and replay share these exact objects. */
export function buildChartIntelligence<I extends NativeChartInterval>(
  result: AutoChartResult,
  structure: ChartStructure,
  symbol: string,
  interval: I,
  asOf: number,
  candleSource: ChartCandleSource = "Hyperliquid/candleSnapshot",
): ChartIntelligenceObject<I>[] {
  if (result.status !== "READY" || result.lastCloseTime == null || result.latestPrice == null)
    return [];
  const rows = result.rows;
  const anchor = (p: AutoChartPivot): ChartAnchor => ({
    ...p,
    confirmedAt: rows[p.index + 3]?.closeTime ?? Number.POSITIVE_INFINITY,
  });
  const id = (kind: string, points: ChartAnchor[], suffix = "") =>
    [symbol, interval, kind, ...points.map((p) => p.time), suffix].join(":");
  const object = (
    kind: IntelligenceKind,
    points: ChartAnchor[],
    props: Partial<ChartIntelligenceObject<I>>,
  ): ChartIntelligenceObject<I> => ({
    id: id(kind, points),
    kind,
    symbol,
    interval,
    source: candleSource,
    asOf,
    confirmedAt: Math.max(...points.map((p) => p.confirmedAt)),
    algorithmVersion: "veto-chart-objects/10.1",
    algorithm: "confirmed_pivots/wing3",
    parameters: { wing: 3 },
    anchors: points,
    candleRefs: [
      ...new Set(
        points.flatMap((p) =>
          rows
            .slice(Math.max(0, p.index - 3), p.index + (p.confirmedAt === p.time ? 1 : 4))
            .map((c) => c.closeTime),
        ),
      ),
    ],
    state: "ACTIVE",
    validity: "CURRENT_CLOSED_CANDLE_SLICE",
    invalidation: "RECOMPUTE_AT_NEXT_CLOSED_BAR",
    evidenceRefs: points.map((p) => `candle:${symbol}:${interval}:${p.time}`),
    label: kind,
    side: "neutral",
    price: points.at(-1)?.price ?? result.latestPrice!,
    endTime: result.lastCloseTime!,
    endPrice: points.at(-1)?.price ?? result.latestPrice!,
    band: null,
    legacyRef: "",
    priority: { score: 0, recency: 0, confirmations: 0, structural: 0, proximity: 0, quality: 1 },
    ...props,
  });
  const objects: ChartIntelligenceObject<I>[] = [];
  for (const level of [...result.supports, ...result.resistances]) {
    // Only exact cluster membership can substantiate an inspector touch claim.
    const points = (level.anchors ?? []).map(anchor);
    if (!points.length) continue;
    const kind = level.kind === "support" ? "support_zone" : "resistance_zone";
    objects.push(
      object(kind, points, {
        id: id(kind, [points[0]!]),
        label: level.kind === "support" ? "S/R · Support" : "S/R · Resistance",
        side: level.kind,
        price: level.price,
        endPrice: level.price,
        band: [Math.min(...points.map((p) => p.price)), Math.max(...points.map((p) => p.price))],
        algorithm: "confirmed_pivot_clusters/price0.003_atr0.6",
        invalidation: "CLUSTER_RECOMPUTED; DISAPPEARANCE_IS_NOT_BREACH; WATCH_FREEZES_BOUNDARY",
        legacyRef: legacyLevelRef(level),
      }),
    );
  }
  for (const line of structure.trendlines) {
    const points = line.anchors.map(anchor);
    objects.push(
      object("trendline", points, {
        id: id("trendline", points, line.side),
        label: line.side === "support" ? "Trendline · Support" : "Trendline · Resistance",
        side: line.side,
        state: line.status,
        price: line.endPrice,
        endPrice: line.endPrice,
        endTime: rows[line.endIndex]?.closeTime ?? result.lastCloseTime,
        algorithm: "confirmed_pivot_pair/frozen_confirmation_ATR",
        parameters: {
          wing: 3,
          slopePerBar: line.slopePerBar,
          consecutiveCloses: 2,
          ...(line.anchorAtr != null ? { anchorAtr: line.anchorAtr } : {}),
          ...(line.breachTolerance != null ? { breachTolerance: line.breachTolerance } : {}),
        },
        invalidation: "TWO_CONSECUTIVE_CLOSES_BEYOND_LINE_PLUS_0.12_ANCHOR_ATR",
        legacyRef: line.id,
      }),
    );
  }
  for (const swing of structure.swings) {
    objects.push(
      object("swing", [anchor(swing)], {
        id: id("swing", [anchor(swing)], swing.kind),
        label: swing.label,
        side: swing.kind === "low" ? "support" : "resistance",
        state: "CONFIRMED",
        price: swing.price,
        endPrice: swing.price,
        invalidation: "OBSERVED_PIVOT; COMPARATIVE_LABEL_IS_NOT_A_FORECAST",
      }),
    );
  }
  for (const event of structure.events) {
    const points = [
      anchor(event.brokenPivot),
      { time: event.time, price: event.close, index: event.index, confirmedAt: event.time },
    ];
    objects.push(
      object("structure_event", points, {
        id: id("structure_event", points, event.kind),
        label: event.kind.replace("SHIFT_CANDIDATE_", "SHIFT? "),
        side: event.kind.endsWith("UP") ? "support" : "resistance",
        // The close beyond a pivot is observed; a change of market trend is
        // not confirmed. Do not mark a SHIFT? candidate as CONFIRMED reversal.
        state: event.kind.startsWith("SHIFT_CANDIDATE_") ? "CANDIDATE" : "CONFIRMED",
        confirmedAt: event.time,
        price: event.close,
        endTime: event.time,
        endPrice: event.close,
        algorithm: "confirmed_swing_close_break/event_prefix_ATR",
        parameters: {
          wing: 3,
          ...(event.breakTolerance != null ? { breakTolerance: event.breakTolerance } : {}),
        },
        invalidation: "OBSERVED_CLOSE_EVENT; SHIFT_IS_ONLY_A_CANDIDATE",
        legacyRef: event.time + ":" + event.kind,
      }),
    );
  }
  if (result.swing) {
    const swing = result.swing;
    const pivots = [...result.confirmedHighs, ...result.confirmedLows];
    const a = pivots.find((p) => p.time === swing.startTime && p.price === swing.startPrice);
    const b = pivots.find((p) => p.time === swing.endTime && p.price === swing.endPrice);
    if (a && b)
      objects.push(
        object("fibonacci", [anchor(a), anchor(b)], {
          label: "Fibonacci · Confirmed swing",
          price: b.price,
          endPrice: b.price,
          algorithm: "confirmed_alternating_swing/retracement",
          invalidation: "REANCHOR_ONLY_AFTER_NEXT_OPPOSITE_PIVOT_CONFIRMS; NOT_A_TARGET",
        }),
      );
  }
  return objects
    .filter((o) => o.confirmedAt <= asOf && o.anchors.every((a) => a.confirmedAt <= asOf))
    .map((o) => {
      const recency = Math.max(
        0,
        1 - (rows.length - 1 - (o.anchors.at(-1)?.index ?? 0)) / rows.length,
      );
      const confirmations = Math.min(1, o.anchors.length / 4);
      const structural =
        o.kind === "structure_event"
          ? 1
          : o.kind === "trendline"
            ? 0.85
            : o.kind.endsWith("zone")
              ? 0.8
              : 0.2;
      const proximity =
        1 / (1 + Math.abs(o.price - result.latestPrice!) / Math.max(result.atr14 ?? 1, 0.000001));
      const quality = o.state === "BROKEN" ? 0.3 : o.state === "CANDIDATE" ? 0.65 : 1;
      return {
        ...o,
        priority: {
          score:
            recency * 20 + confirmations * 15 + structural * 25 + proximity * 25 + quality * 15,
          recency,
          confirmations,
          structural,
          proximity,
          quality,
        },
      };
    })
    .sort((a, b) => b.priority.score - a.priority.score || a.id.localeCompare(b.id));
}

/** Display salience is NOT a probability. Fibonacci is one grouped analytical entity. */
export function visibleChartObjects<I extends NativeChartInterval>(
  objects: ChartIntelligenceObject<I>[],
  mode: ChartMode,
  layers: ChartLayer[],
  selectedId: string | null,
): ChartIntelligenceObject<I>[] {
  if (mode === "clean") return [];
  const enabled = (o: ChartIntelligenceObject<I>) =>
    layers.includes(
      o.kind.endsWith("zone")
        ? "levels"
        : o.kind === "trendline"
          ? "trendlines"
          : o.kind === "structure_event"
            ? "structure"
            : o.kind === "swing"
              ? "pivots"
              : "fibonacci",
    );
  // Rank deterministically without mutating the canonical registry.
  const candidates = objects
    .filter(enabled)
    .sort((a, b) => b.priority.score - a.priority.score || a.id.localeCompare(b.id));
  if (mode === "forensic") return candidates;

  // Contextual Intelligence: preserve the selected object, then choose the
  // highest-ranked *different* layers before filling remaining places.
  // Four near-identical pivots must not hide an available S/R zone or BOS.
  const chosen: ChartIntelligenceObject<I>[] = [];
  const append = (o: ChartIntelligenceObject<I>) => {
    if (chosen.length < 4 && !chosen.some((item) => item.id === o.id)) chosen.push(o);
  };
  const selected = candidates.find((o) => o.id === selectedId);
  if (selected) append(selected);

  // A support zone and a resistance zone explain opposite market boundaries:
  // both deserve separate visibility slots even though they share the S/R layer.
  const evidenceFamily = (o: ChartIntelligenceObject<I>) =>
    o.kind === "support_zone" || o.kind === "resistance_zone" ? o.kind : chartObjectLayer(o);
  const represented = new Set(chosen.map(evidenceFamily));
  for (const candidate of candidates) {
    if (chosen.length >= 4) break;
    const family = evidenceFamily(candidate);
    if (represented.has(family)) continue;
    append(candidate);
    represented.add(family);
  }
  for (const candidate of candidates) {
    if (chosen.length >= 4) break;
    append(candidate);
  }
  return chosen;
}

export type ChartUIAction =
  | { type: "highlight"; objectId: string; contextKey: string }
  | { type: "replay"; time: number; contextKey: string }
  | { type: "event_study"; objectId: string; phase: "before" | "at"; contextKey: string }
  | { type: "layers"; layer: ChartLayer; enabled: boolean; contextKey: string };
export function isCurrentChartAction(action: ChartUIAction, context: ChartContext): boolean {
  if (action.contextKey !== chartContextKey(context) || context.result.status !== "READY")
    return false;
  if (action.type === "highlight") return context.objects.some((o) => o.id === action.objectId);
  if (action.type === "replay")
    return (
      Number.isFinite(action.time) && context.result.rows.some((c) => c.closeTime === action.time)
    );
  if (action.type === "event_study") {
    if (action.phase !== "before" && action.phase !== "at") return false;
    const object = context.objects.find((o) => o.id === action.objectId);
    return object != null && buildChartEventStudy(object, context.result.rows) !== null;
  }
  // Strict runtime discriminant guard: a foreign action that happens to carry
  // valid layer fields is still not a permitted chart command.
  if (action.type !== "layers") return false;
  return (
    ["levels", "ema", "fibonacci", "pivots", "trendlines", "structure"].includes(action.layer) &&
    typeof action.enabled === "boolean"
  );
}
