import type { AutoChartPivot, AutoChartResult } from "./auto-chart-analysis";

export type SwingLabel = "HH" | "LH" | "EH" | "HL" | "LL" | "EL";
export type StructureSwing = AutoChartPivot & {
  kind: "high" | "low";
  label: SwingLabel;
  /** Index of the bar that completed the 3-right-bars pivot confirmation. */
  confirmedAtIndex: number;
};
export type TrendlineStatus = "ACTIVE" | "BROKEN";
export type EvidenceTrendline = {
  id: string;
  side: "support" | "resistance";
  anchors: [AutoChartPivot, AutoChartPivot];
  slopePerBar: number;
  touches: number;
  status: TrendlineStatus;
  brokenAtIndex: number | null;
  /** A bounded, chart-only projection; never a forecast. */
  endIndex: number;
  endPrice: number;
  anchorAtr?: number;
  breachTolerance?: number;
};
export type StructureEventKind =
  "BOS_UP" | "BOS_DOWN" | "SHIFT_CANDIDATE_UP" | "SHIFT_CANDIDATE_DOWN";
export type StructureEvent = {
  kind: StructureEventKind;
  index: number;
  time: number;
  close: number;
  brokenPivot: AutoChartPivot;
  /** Number of closed candles available by the event. */
  availableBars: number;
  breakTolerance?: number;
};
/** A later observation, not a revision of the original BOS/Shift event. */
export type FailedStructureBreak = {
  direction: "UP" | "DOWN";
  breakIndex: number;
  breakTime: number;
  index: number;
  time: number;
  close: number;
  pivotPrice: number;
  availableBars: number;
};
export type ChartStructure = {
  status: AutoChartResult["status"];
  swings: StructureSwing[];
  trendlines: EvidenceTrendline[];
  events: StructureEvent[];
  /** Optional for older serialized snapshots; current analysis always supplies it. */
  failedBreaks?: FailedStructureBreak[];
  latestSwingState: string;
};

export const MIN_CHART_STRUCTURE_BARS = 65;
const WING = 3;
/** The native structure engine consumes only these fields, not full-slice indicators. */
export type ChartStructureInput = Pick<AutoChartResult, "status" | "latestPrice" | "atr14" | "confirmedHighs" | "confirmedLows"> & {
  rows: readonly Pick<AutoChartResult["rows"][number], "closeTime" | "close" | "high" | "low">[];
};
const finite = (n: number) => Number.isFinite(n);
const equivalent = (a: number, b: number, tolerance: number) => Math.abs(a - b) <= tolerance;

/** All observations must come from the closed-candle, as-of-truncated AutoCharts result. */
export function analyzeChartStructure(result: ChartStructureInput): ChartStructure {
  const empty: ChartStructure = {
    status: result.status,
    swings: [],
    trendlines: [],
    events: [],
    failedBreaks: [],
    latestSwingState: "UNAVAILABLE",
  };
  if (result.status !== "READY" || result.rows.length < MIN_CHART_STRUCTURE_BARS || result.latestPrice == null)
    return empty;
  const rows = result.rows;
  // Thresholds at a historical event use only its own prefix, never the final ATR.
  const atrAt = (index: number) => {
    if (index < 14) return rows[index]!.close * 0.003;
    let sum = 0;
    for (let j = index - 13; j <= index; j++) {
      const c = rows[j]!,
        previous = rows[j - 1]!;
      sum += Math.max(
        c.high - c.low,
        Math.abs(c.high - previous.close),
        Math.abs(c.low - previous.close),
      );
    }
    return Math.max(sum / 14, rows[index]!.close * 0.00005);
  };
  const atr = result.atr14 && result.atr14 > 0 ? result.atr14 : result.latestPrice * 0.003;
  const tolerance = Math.max(atr * 0.12, result.latestPrice * 0.00005);
  // Use a chronological, unique list of confirmed pivots. Do not allow
  // duplicate/conflicting indexes, fractional indexes or a foreign timestamp
  // to manufacture structural labels or change the latest available pivot.
  const normalizePivots=(points:readonly AutoChartPivot[]):AutoChartPivot[]=>{
    const admitted=new Map<number,AutoChartPivot>(),conflicts=new Set<number>();
    for(const p of points){
      if(!Number.isSafeInteger(p.index)||p.index<WING||p.index+WING>=rows.length||
        !finite(p.price)||p.price<=0||!Number.isSafeInteger(p.time)||
        rows[p.index]?.closeTime!==p.time)continue;
      const existing=admitted.get(p.index);
      if(existing&&existing.price!==p.price)conflicts.add(p.index);
      else if(!existing)admitted.set(p.index,p);
    }
    return [...admitted.values()].filter(p=>!conflicts.has(p.index)).sort((a,b)=>a.index-b.index);
  };
  const highs=normalizePivots(result.confirmedHighs);
  const lows=normalizePivots(result.confirmedLows);
  const swings: StructureSwing[] = [];
  for (const [kind, points] of [
    ["high", highs],
    ["low", lows],
  ] as const) {
    let previous: AutoChartPivot | null = null;
    for (const p of points) {
      const label: SwingLabel =
        previous == null
          ? kind === "high"
            ? "EH"
            : "EL"
          : equivalent(
                p.price,
                previous.price,
                Math.max(atrAt(p.index + WING) * 0.12, rows[p.index + WING]!.close * 0.00005),
              )
            ? kind === "high"
              ? "EH"
              : "EL"
            : kind === "high"
              ? p.price > previous.price
                ? "HH"
                : "LH"
              : p.price > previous.price
                ? "HL"
                : "LL";
      swings.push({ ...p, kind, label, confirmedAtIndex: p.index + WING });
      previous = p;
    }
  }
  swings.sort((a, b) => a.index - b.index || (a.kind === "high" ? -1 : 1));
  const recentHigh = [...swings].reverse().find((p) => p.kind === "high");
  const recentLow = [...swings].reverse().find((p) => p.kind === "low");
  const latestSwingState =
    [recentHigh?.label, recentLow?.label].filter(Boolean).join(" / ") || "UNAVAILABLE";

  const lines: EvidenceTrendline[] = [];
  for (const [side, points] of [
    ["support", lows],
    ["resistance", highs],
  ] as const) {
    // A trendline requires at least two *confirmed* separated anchor pivots.
    if (points.length < 2) continue;
    const first = points[points.length - 2]!;
    const second = points[points.length - 1]!;
    const separation = second.index - first.index;
    const anchorAtr = atrAt(second.index + WING);
    if (separation < 5) continue;
    const slope = (second.price - first.price) / separation;
    // Excessive extrapolation is filtered, never drawn as an authoritative line.
    if (!finite(anchorAtr)||anchorAtr<=0||!finite(slope) || Math.abs(slope) > anchorAtr * 0.7) continue;
    const projection = (index: number) => first.price + slope * (index - first.index);
    const matching = points.filter(
      (p) => p.index >= first.index && Math.abs(p.price - projection(p.index)) <= anchorAtr * 0.35,
    );
    let consecutive = 0;
    let brokenAt: number | null = null;
    for (let i = second.index + WING + 1; i < rows.length; i++) {
      const close = rows[i]!.close;
      const lineValue = projection(i);
      const invalid =
        side === "support"
          ? close < lineValue - anchorAtr * 0.12
          : close > lineValue + anchorAtr * 0.12;
      consecutive = invalid ? consecutive + 1 : 0;
      if (consecutive >= 2) {
        brokenAt = i;
        break;
      }
    }
    const endIndex = brokenAt ?? rows.length - 1;
    const endPrice=projection(endIndex);
    if(!finite(endPrice)||endPrice<=0)continue;
    lines.push({
      id: side + ":" + first.time + ":" + second.time,
      side,
      anchors: [first, second],
      slopePerBar: slope,
      touches: matching.length,
      status: brokenAt == null ? "ACTIVE" : "BROKEN",
      brokenAtIndex: brokenAt,
      endIndex,
      endPrice,
      anchorAtr,
      breachTolerance: anchorAtr * 0.12,
    });
  }

  const events: StructureEvent[] = [];
  const lastBroken = new Set<string>();
  let lastBreak: "UP" | "DOWN" | null = null;
  // At bar i the latest available pivot must have >=3 closed bars on its right.
  // This makes historical replay invariant to *all* candles after i.
  for (let i = 2 * WING + 1; i < rows.length; i++) {
    const eventTolerance = Math.max(atrAt(i) * 0.12, rows[i]!.close * 0.00005);
    if(!finite(eventTolerance)||eventTolerance<0)continue;
    const candidateHigh = [...highs].reverse().find((p) => p.index + WING < i);
    const candidateLow = [...lows].reverse().find((p) => p.index + WING < i);
    for (const [direction, pivot] of [
      ["UP", candidateHigh],
      ["DOWN", candidateLow],
    ] as const) {
      if (!pivot) continue;
      const key = direction + ":" + pivot.index;
      if (lastBroken.has(key)) continue;
      const prev = rows[i - 1]!.close,
        close = rows[i]!.close;
      const crossed =
        direction === "UP"
          ? prev <= pivot.price + eventTolerance && close > pivot.price + eventTolerance
          : prev >= pivot.price - eventTolerance && close < pivot.price - eventTolerance;
      if (!crossed) continue;
      lastBroken.add(key);
      const shift = lastBreak != null && lastBreak !== direction;
      events.push({
        kind: ((shift ? "SHIFT_CANDIDATE_" : "BOS_") + direction) as StructureEventKind,
        index: i,
        time: rows[i]!.closeTime,
        close,
        brokenPivot: pivot,
        availableBars: i + 1,
        breakTolerance: eventTolerance,
      });
      lastBreak = direction;
    }
  }
  // A failed break is only observable after a subsequent closed candle
  // returns strictly through the original pivot within three bars. Never
  // relabel the original event using future observations, or infer a trade.
  const failedBreaks: FailedStructureBreak[] = [];
  for (const event of events) {
    const direction = event.kind.endsWith("UP") ? "UP" : "DOWN";
    for (let i = event.index + 1; i <= Math.min(event.index + 3, rows.length - 1); i++) {
      const row = rows[i]!;
      if (!finite(row.close) || row.close <= 0) continue;
      const returned = direction === "UP"
        ? row.close < event.brokenPivot.price
        : row.close > event.brokenPivot.price;
      if (!returned) continue;
      failedBreaks.push({
        direction, breakIndex: event.index, breakTime: event.time,
        index: i, time: row.closeTime, close: row.close,
        pivotPrice: event.brokenPivot.price, availableBars: i + 1,
      });
      break;
    }
  }
  failedBreaks.sort((a, b) => a.index - b.index || a.breakIndex - b.breakIndex);
  return {
    status: result.status,
    swings: swings.slice(-28),
    trendlines: lines,
    events: events.slice(-12),
    failedBreaks: failedBreaks.slice(-12),
    latestSwingState,
  };
}
