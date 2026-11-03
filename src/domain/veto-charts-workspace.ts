import {
  AUTO_CHART_INTERVALS,
  type AutoChartInterval,
  type AutoChartPivot,
  type AutoChartResult,
} from "./auto-chart-analysis.ts";
import type { ChartStructure } from "./veto-charts-structure.ts";

export type ChartAsset = "BTC" | "ETH" | "SOL";
export type ChartMode = "clean" | "intelligence" | "forensic";
export type ChartLayer = "levels" | "trendlines" | "structure" | "pivots" | "fibonacci" | "ema";
export type ChartPoint = { time: number; price: number };
export type ChartGeometry =
  | { kind: "zone"; price: number; lower: number; upper: number; side: "support" | "resistance" }
  | { kind: "line"; from: ChartPoint; to: ChartPoint; side: "support" | "resistance" }
  | { kind: "point"; point: ChartPoint; label: string }
  | { kind: "break"; from: ChartPoint; to: ChartPoint; label: string }
  | {
      kind: "fibonacci";
      from: ChartPoint;
      to: ChartPoint;
      levels: Array<{ ratio: number; price: number }>;
    };
export type ChartEvidence = ChartPoint & {
  candleOpenTime: number;
  candleCloseTime: number;
  role: "PIVOT" | "CONFIRMATION" | "BREAK_CLOSE";
};
export type ChartIntelligenceObject = {
  id: string;
  type: "LEVEL" | "TRENDLINE" | "SWING" | "BOS" | "SHIFT_CANDIDATE" | "FIBONACCI";
  layer: ChartLayer;
  asset: ChartAsset;
  interval: AutoChartInterval;
  source: "Hyperliquid closed OHLCV";
  asOf: number;
  confirmedAt: number;
  algorithmVersion: "veto-charts/10.1";
  state: "ACTIVE" | "BROKEN" | "CONFIRMED";
  anchors: ChartPoint[];
  evidence: ChartEvidence[];
  geometry: ChartGeometry;
  validity: string;
  invalidation: string;
  priority: {
    score: number;
    recency: number;
    confirmations: number;
    significance: number;
    proximity: number;
    dataQuality: number;
  };
};
export type ChartContext = {
  key: string;
  asset: ChartAsset;
  interval: AutoChartInterval;
  asOf: number;
  status: AutoChartResult["status"] | "SOURCE_ERROR" | "LOADING";
  replaying: boolean;
  result: AutoChartResult;
  structure: ChartStructure;
  objects: ChartIntelligenceObject[];
  selectedId: string | null;
};
const VERSION = "veto-charts/10.1" as const;
const point = (p: AutoChartPivot): ChartPoint => ({ time: p.time, price: p.price });

/** One registry for canvas, inspector, assistant, scenarios and replay. No network or clock reads. */
export function buildChartObjects(
  asset: ChartAsset,
  interval: AutoChartInterval,
  result: AutoChartResult,
  structure: ChartStructure,
): ChartIntelligenceObject[] {
  if (result.status !== "READY" || result.lastCloseTime == null || result.latestPrice == null)
    return [];
  const asOf = result.lastCloseTime,
    span = AUTO_CHART_INTERVALS[interval];
  const objects: ChartIntelligenceObject[] = [];
  const evidence = (p: AutoChartPivot, role: ChartEvidence["role"] = "PIVOT"): ChartEvidence => ({
    ...point(p),
    candleOpenTime: result.rows[p.index]!.openTime,
    candleCloseTime: result.rows[p.index]!.closeTime,
    role,
  });
  const confirmation = (p: AutoChartPivot): ChartEvidence => {
    const bar = result.rows[p.index + 3]!;
    return {
      time: bar.closeTime,
      price: bar.close,
      candleOpenTime: bar.openTime,
      candleCloseTime: bar.closeTime,
      role: "CONFIRMATION",
    };
  };
  const add = (
    item: Omit<
      ChartIntelligenceObject,
      "asset" | "interval" | "source" | "asOf" | "algorithmVersion" | "priority"
    >,
    confirmations: number,
    significance: number,
  ) => {
    if (item.confirmedAt > asOf || item.evidence.some((e) => e.candleCloseTime > asOf)) return;
    const lastPoint = item.anchors.at(-1)?.price ?? result.latestPrice!;
    const recency = 1 / (1 + Math.max(0, asOf - item.confirmedAt) / span / 24);
    const proximity =
      1 / (1 + Math.abs(lastPoint - result.latestPrice!) / Math.max(result.atr14 ?? 1, 0.00001));
    const quality = item.evidence.length > 0 ? 1 : 0;
    const score =
      recency * 20 +
      Math.min(confirmations, 5) * 4 +
      significance * 30 +
      proximity * 20 +
      quality * 10;
    objects.push({
      ...item,
      id: `${asset}:${interval}:${item.id}`,
      asset,
      interval,
      source: "Hyperliquid closed OHLCV",
      asOf,
      algorithmVersion: VERSION,
      priority: { score, recency, confirmations, significance, proximity, dataQuality: quality },
    });
  };
  for (const level of [...result.supports, ...result.resistances]) {
    // Engine-provided anchors avoid reconstructing cluster membership in the UI.
    const pivots = level.anchors ?? [];
    if (!pivots.length || pivots.some((p) => !result.rows[p.index + 3])) continue;
    const tolerance = level.tolerance ?? 0;
    add(
      {
        id: `level:${level.kind}:${level.firstTime}`,
        type: "LEVEL",
        layer: "levels",
        state: "ACTIVE",
        confirmedAt: Math.max(...pivots.map((p) => result.rows[p.index + 3]!.closeTime)),
        anchors: pivots.map(point),
        evidence: pivots.flatMap((p) => [evidence(p), confirmation(p)]),
        geometry: {
          kind: "zone",
          price: level.price,
          lower: level.price - tolerance,
          upper: level.price + tolerance,
          side: level.kind,
        },
        validity: "Confirmed pivot cluster on the current side of the last closed price.",
        invalidation:
          "Recomputed on each closed-bar snapshot; a side change removes the level. Zone width is a clustering tolerance, not order-book liquidity.",
      },
      pivots.length,
      0.65,
    );
  }
  for (const line of structure.trendlines) {
    const [a, b] = line.anchors;
    add(
      {
        id: `trend:${line.id}`,
        type: "TRENDLINE",
        layer: "trendlines",
        state: line.status,
        confirmedAt: result.rows[b.index + 3]!.closeTime,
        anchors: [point(a), point(b)],
        evidence: [
          evidence(a),
          confirmation(a),
          evidence(b),
          confirmation(b),
          ...(line.brokenAtIndex == null
            ? []
            : [
                evidence(
                  {
                    index: line.brokenAtIndex,
                    time: result.rows[line.brokenAtIndex]!.closeTime,
                    price: result.rows[line.brokenAtIndex]!.close,
                  },
                  "BREAK_CLOSE",
                ),
              ]),
        ],
        geometry: {
          kind: "line",
          from: point(a),
          to: { time: result.rows[line.endIndex]!.closeTime, price: line.endPrice },
          side: line.side,
        },
        validity: "Two separated, confirmed swing pivots; bounded geometric extension.",
        invalidation:
          "Two consecutive closed bars beyond the line with a 0.12 ATR / 0.005% price tolerance, computed at each bar. Extension is not a forecast.",
      },
      line.touches,
      0.9,
    );
  }
  for (const swing of structure.swings)
    add(
      {
        id: `swing:${swing.kind}:${swing.time}`,
        type: "SWING",
        layer: "pivots",
        state: "CONFIRMED",
        confirmedAt: result.rows[swing.confirmedAtIndex]!.closeTime,
        anchors: [point(swing)],
        evidence: [evidence(swing), confirmation(swing)],
        geometry: { kind: "point", point: point(swing), label: swing.label },
        validity: "Local extremum with three closed candles on both sides.",
        invalidation:
          "Historical confirmed pivot; HH/HL/LH/LL label compares the preceding pivot of the same kind.",
      },
      1,
      0.35,
    );
  for (const event of structure.events) {
    const pivot = event.brokenPivot;
    add(
      {
        id: `event:${event.kind}:${event.time}:${pivot.time}`,
        type: event.kind.startsWith("BOS") ? "BOS" : "SHIFT_CANDIDATE",
        layer: "structure",
        state: "CONFIRMED",
        confirmedAt: event.time,
        anchors: [point(pivot), { time: event.time, price: event.close }],
        evidence: [
          evidence(pivot),
          confirmation(pivot),
          evidence({ index: event.index, time: event.time, price: event.close }, "BREAK_CLOSE"),
        ],
        geometry: {
          kind: "break",
          from: point(pivot),
          to: { time: event.time, price: event.close },
          label: event.kind.startsWith("BOS") ? "BOS" : "SHIFT?",
        },
        validity:
          "A closed candle crosses a previously confirmed pivot with the tolerance available at that candle.",
        invalidation:
          "Historical observed event. Opposite-direction break is a structure-shift candidate, not a confirmed reversal.",
      },
      1,
      1,
    );
  }
  if (result.swing && result.fibonacci.length) {
    const { startTime, endTime, startPrice, endPrice } = result.swing;
    const pivots = [...result.confirmedHighs, ...result.confirmedLows].filter(
      (p) => p.time === startTime || p.time === endTime,
    );
    if (pivots.length === 2)
      add(
        {
          id: `fib:${startTime}:${endTime}`,
          type: "FIBONACCI",
          layer: "fibonacci",
          state: "ACTIVE",
          confirmedAt: Math.max(...pivots.map((p) => result.rows[p.index + 3]!.closeTime)),
          anchors: [
            { time: startTime, price: startPrice },
            { time: endTime, price: endPrice },
          ],
          evidence: pivots.flatMap((p) => [evidence(p), confirmation(p)]),
          geometry: {
            kind: "fibonacci",
            from: { time: startTime, price: startPrice },
            to: { time: endTime, price: endPrice },
            levels: result.fibonacci,
          },
          validity: "Retracements of the most recent alternating, confirmed swing pair.",
          invalidation:
            "Replaced when a newer alternating swing is confirmed. Ratios do not imply a reaction probability.",
        },
        2,
        0.55,
      );
  }
  return objects.sort((a, b) => b.priority.score - a.priority.score || a.id.localeCompare(b.id));
}

/** Display ordering is never an outcome probability. Selection stays inside the 4-object budget. */
export function visibleChartObjects(
  objects: readonly ChartIntelligenceObject[],
  mode: ChartMode,
  layers: readonly ChartLayer[],
  selectedId: string | null,
): ChartIntelligenceObject[] {
  if (mode === "clean") return [];
  const eligible = objects.filter((o) => layers.includes(o.layer));
  const limit = mode === "intelligence" ? 4 : 48;
  const selected = eligible.find((o) => o.id === selectedId);
  return selected
    ? [selected, ...eligible.filter((o) => o !== selected)].slice(0, limit)
    : eligible.slice(0, limit);
}

export type ChartScenario = {
  id: string;
  category: "PRIMARY" | "ALTERNATIVE" | "UNCERTAIN";
  objectId: string | null;
  direction: "UP" | "DOWN" | null;
  threshold: number | null;
  confirmationCloses: 2;
  invalidation: string;
  horizonBars: 12;
  createdAt: number;
  source: "RECONSTRUCTED_CLOSED_OHLCV";
  algorithmVersion: typeof VERSION;
  lifecycle: "HYPOTHESIS" | "ABSTAIN";
  historicalOutcome: null;
};
export function buildChartScenarios(context: ChartContext): ChartScenario[] {
  const make = (
    category: ChartScenario["category"],
    object: ChartIntelligenceObject | undefined,
  ): ChartScenario => ({
    id: `${context.key}:${category}`,
    category,
    objectId: object?.id ?? null,
    direction:
      object?.geometry.kind === "zone"
        ? object.geometry.side === "resistance"
          ? "UP"
          : "DOWN"
        : null,
    threshold: object?.geometry.kind === "zone" ? object.geometry.price : null,
    confirmationCloses: 2,
    invalidation:
      "A close back across the frozen threshold resets consecutive confirmation; re-evaluate after 12 closed bars.",
    horizonBars: 12,
    createdAt: context.asOf,
    source: "RECONSTRUCTED_CLOSED_OHLCV",
    algorithmVersion: VERSION,
    lifecycle: object && context.status === "READY" ? "HYPOTHESIS" : "ABSTAIN",
    historicalOutcome: null,
  });
  if (context.status !== "READY") return [make("UNCERTAIN", undefined)];
  const levels = context.objects
    .filter((o) => o.geometry.kind === "zone")
    .sort((a, b) => {
      const price = context.result.latestPrice!;
      return (
        Math.abs((a.geometry as Extract<ChartGeometry, { kind: "zone" }>).price - price) -
        Math.abs((b.geometry as Extract<ChartGeometry, { kind: "zone" }>).price - price)
      );
    });
  const support = levels.find((o) => o.geometry.kind === "zone" && o.geometry.side === "support");
  const resistance = levels.find(
    (o) => o.geometry.kind === "zone" && o.geometry.side === "resistance",
  );
  const up = context.result.direction !== "DOWN";
  return [
    make("PRIMARY", up ? resistance : support),
    make("ALTERNATIVE", up ? support : resistance),
    make("UNCERTAIN", undefined),
  ];
}

export type ManualChartObject = {
  id: string;
  asset: ChartAsset;
  interval: AutoChartInterval;
  type: "horizontal" | "line";
  anchors: ChartPoint[];
  origin: "USER";
};
export type DrawingHistory = {
  past: ManualChartObject[][];
  present: ManualChartObject[];
  future: ManualChartObject[][];
};
export function drawingHistory(
  history: DrawingHistory,
  action: { type: "SET"; objects: ManualChartObject[] } | { type: "UNDO" | "REDO" },
): DrawingHistory {
  if (action.type === "UNDO")
    return history.past.length
      ? {
          past: history.past.slice(0, -1),
          present: history.past.at(-1)!,
          future: [history.present, ...history.future].slice(0, 40),
        }
      : history;
  if (action.type === "REDO")
    return history.future.length
      ? {
          past: [...history.past, history.present].slice(-40),
          present: history.future[0]!,
          future: history.future.slice(1),
        }
      : history;
  if (action.type !== "SET") return history;
  return {
    past: [...history.past, history.present].slice(-40),
    present: action.objects,
    future: [],
  };
}
export function parseManualObjects(
  value: unknown,
  asset: ChartAsset,
  interval: AutoChartInterval,
): ManualChartObject[] {
  if (!Array.isArray(value)) return [];
  return value
    .slice(0, 100)
    .filter(
      (v): v is ManualChartObject =>
        v &&
        typeof v === "object" &&
        v.origin === "USER" &&
        v.asset === asset &&
        v.interval === interval &&
        typeof v.id === "string" &&
        v.id.length < 160 &&
        (v.type === "line" || v.type === "horizontal") &&
        Array.isArray(v.anchors) &&
        v.anchors.length === (v.type === "line" ? 2 : 1) &&
        v.anchors.every(
          (a: ChartPoint) =>
            a && Number.isFinite(a.time) && a.time > 0 && Number.isFinite(a.price) && a.price > 0,
        ),
    );
}
