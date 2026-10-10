import type { VetoLiveSnapshot, VetoLiveTimelineEvent } from "../data/intelligence/use-veto-live.ts";
import type { DecisionState } from "./decision-presentation.ts";

/**
 * Read-only projection for UI charts. Never infers a trading verdict, model score,
 * missing measurement, or performance from price movement or elapsed time.
 */
export type EvidenceAtlasPoint = {
  symbol: string;
  decision: DecisionState;
  phase: VetoLiveSnapshot["evidencePhase"];
  source: VetoLiveSnapshot["decision"]["source"];
  observedAt: number | null;
  coverage: number | null;
  integrity: number | null;
  feed: number | null;
  time: number | null;
  venues: number | null;
  current: boolean;
};

const STATES: readonly DecisionState[] = ["ENTER_LONG", "ENTER_SHORT", "WAIT", "VETO", "UNAVAILABLE"];
const SCORE_KEYS = ["coverage", "integrity", "feed", "time", "venues"] as const;

/** Invalid and missing scores are not zero. */
export function atlasScore(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100
    ? value
    : null;
}
export function projectEvidenceAtlas(snapshots: readonly VetoLiveSnapshot[], now: number): EvidenceAtlasPoint[] {
  return snapshots.map(snapshot => {
    // The hook already applies canonical source freshness; never restore cached
    // decision state or cached percentages as if they were currently observed.
    const current = snapshot.isLive === true
      && snapshot.evidencePhase === "LIVE"
      && Number.isFinite(snapshot.updatedAt)
      && snapshot.updatedAt > 0
      && snapshot.updatedAt <= now + 1_000;
    return {
      symbol: snapshot.symbol,
      decision: current && STATES.includes(snapshot.state) ? snapshot.state : "UNAVAILABLE",
      phase: snapshot.evidencePhase,
      source: current ? snapshot.decision.source : "NONE",
      observedAt: Number.isFinite(snapshot.updatedAt) && snapshot.updatedAt > 0
        && snapshot.updatedAt <= now + 1_000 ? snapshot.updatedAt : null,
      coverage: current ? atlasScore(snapshot.evidenceCoverage) : null,
      integrity: current ? atlasScore(snapshot.dataIntegrity) : null,
      feed: current ? atlasScore(snapshot.integrity.feed) : null,
      time: current ? atlasScore(snapshot.integrity.time) : null,
      venues: current ? atlasScore(snapshot.integrity.venues) : null,
      current,
    };
  });
}

export type EvidenceEventDot = {
  id: string;
  observedAt: string;
  timestamp: number;
  state: Exclude<DecisionState, "UNAVAILABLE">;
  source: "ADMISSION" | "MARKET_SAFETY";
  x: number;
  y: number;
};
const EVENT_Y: Record<EvidenceEventDot["state"], number> = {
  ENTER_LONG: 14,
  WAIT: 38,
  VETO: 62,
  ENTER_SHORT: 86,
};

/** Position observed events on an actual time axis, with no interpolated state. */
export function projectEvidenceEvents(
  events: readonly VetoLiveTimelineEvent[],
  symbol: string,
  now: number,
  limit = 24,
): EvidenceEventDot[] {
  const unique = new Map<string, Omit<EvidenceEventDot, "x" | "y">>();
  for (const event of events) {
    const stamp = Date.parse(event.observedAt);
    if (
      event.symbol !== symbol || typeof event.id !== "string" || !event.id ||
      !Number.isFinite(stamp) || stamp > now + 1_000 ||
      stamp < now - 24 * 60 * 60 * 1_000 ||
      event.state === "UNAVAILABLE" || !STATES.includes(event.state) ||
      (event.source !== "ADMISSION" && event.source !== "MARKET_SAFETY")
    ) continue;
    unique.set(event.id, {
      id: event.id, observedAt: event.observedAt, timestamp: stamp,
      state: event.state, source: event.source,
    });
  }
  const bounded = [...unique.values()]
    .sort((a, b) => a.timestamp - b.timestamp || a.id.localeCompare(b.id))
    .slice(-Math.min(60, Math.max(1, Math.floor(limit))));
  const first = bounded[0]?.timestamp ?? 0;
  const last = bounded[bounded.length - 1]?.timestamp ?? 0;
  return bounded.map(item => ({
    ...item,
    x: first === last ? 50 : (100 * (item.timestamp - first)) / (last - first),
    y: EVENT_Y[item.state],
  }));
}

/** No labels or charts should imply the percentages have the same denominator. */
export function availableAtlasScores(point: EvidenceAtlasPoint) {
  return SCORE_KEYS.filter(key => point[key] !== null).map(key => ({ key, value: point[key]! }));
}
