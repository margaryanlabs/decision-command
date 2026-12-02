import { finiteRange, timestampMs } from "./evidence-freshness.ts";

export type HistoricalMarketState = "NO_DATA" | "OBSERVE" | "WAIT" | "READY" | "VETO";
export type MarketStateHistoryRecord = {
  symbol: string;
  entered_at: string;
  market_state: string;
  previous_state?: string | null;
  data_quality_score: number | null;
  safety_score: number | null;
};
export type MarketStateTimelinePoint = {
  id: string;
  symbol: string;
  at: number;
  enteredAt: string;
  state: HistoricalMarketState;
  ordinal: number;
  previous: string | null;
  quality: number | null;
  safety: number | null;
};
export const MARKET_STATE_ORDINAL: Record<HistoricalMarketState, number> = {
  NO_DATA: 0,
  OBSERVE: 1,
  WAIT: 2,
  READY: 3,
  VETO: 4,
};
export const MARKET_TIMELINE_LIMIT = 720;
export const MARKET_TIMELINE_WINDOWS = [60, 360] as const;
export type MarketTimelineWindow = (typeof MARKET_TIMELINE_WINDOWS)[number];

export function projectMarketStateTimeline(input: {
  rows: readonly MarketStateHistoryRecord[];
  symbol: string;
  now: number;
  windowMinutes: MarketTimelineWindow;
}): {
  points: MarketStateTimelinePoint[];
  counts: Record<HistoricalMarketState, number>;
  lastObservedAt: number | null;
  sourceCapped: boolean;
} {
  const { rows, symbol, now, windowMinutes } = input;
  const since = now - windowMinutes * 60_000;
  const seen = new Set<string>();
  const points: MarketStateTimelinePoint[] = [];
  // All rows originate from an explicitly RLS-readable, timestamp-filtered
  // historical relation. Still revalidate before a number reaches the chart.
  for (const row of rows) {
    if (!row || row.symbol !== symbol || !Object.hasOwn(MARKET_STATE_ORDINAL, row.market_state)) continue;
    const at = timestampMs(row.entered_at);
    if (at === null || at > now + 1_000 || at < since) continue;
    const state = row.market_state as HistoricalMarketState;
    const id = symbol + ":" + at + ":" + state;
    if (seen.has(id)) continue;
    seen.add(id);
    points.push({
      id, symbol, at, enteredAt: row.entered_at,
      state, ordinal: MARKET_STATE_ORDINAL[state],
      previous: typeof row.previous_state === "string" ? row.previous_state : null,
      quality: state !== "NO_DATA" && finiteRange(row.data_quality_score, 0, 100) ? row.data_quality_score : null,
      safety: state !== "NO_DATA" && finiteRange(row.safety_score, 0, 100) ? row.safety_score : null,
    });
  }
  points.sort((a,b)=>a.at-b.at || a.id.localeCompare(b.id));
  const counts: Record<HistoricalMarketState, number> = {
    NO_DATA:0, OBSERVE:0, WAIT:0, READY:0, VETO:0,
  };
  for(const point of points) counts[point.state]++;
  return {
    points,
    counts,
    lastObservedAt: points.at(-1)?.at ?? null,
    // If the REST page was truncated, the full time window may contain more
    // observations. Do not label the chart as exhaustive or compute duration.
    sourceCapped: rows.length >= MARKET_TIMELINE_LIMIT,
  };
}
