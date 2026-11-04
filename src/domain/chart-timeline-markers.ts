import type { ChartIntelligenceObject } from "./chart-intelligence.ts";

/**
 * Causal Time Machine markers. Mark only structure events that are confirmed
 * in the currently available candle prefix. Coordinates are positions in the
 * real, strictly increasing closed-candle sequence, not invented timestamps.
 * This is a navigation aid, never a historical prediction ledger.
 */
export type ChartTimelineMarker = {
  id: string;
  closeTime: number;
  index: number;
  percent: number;
  state: "CONFIRMED" | "CANDIDATE";
  label: string;
};

export function chartTimelineMarkers(
  objects: readonly ChartIntelligenceObject[],
  closeTimes: readonly number[],
  cursorCloseTime: number | null,
  limit = 8,
): ChartTimelineMarker[] {
  if (closeTimes.length < 64 || cursorCloseTime == null ||
      !Number.isFinite(cursorCloseTime)) return [];
  if (!closeTimes.every((time, index) =>
    Number.isFinite(time) && (index === 0 || time > closeTimes[index - 1]!))) return [];

  const indexByTime = new Map(closeTimes.map((time, index) => [time, index]));
  const maxIndex = closeTimes.length - 1;
  const cap = Number.isFinite(limit) ? Math.max(0, Math.min(12, Math.floor(limit))) : 8;
  // The event list comes from the current historical prefix only.
  const eligible = objects.filter((object) =>
    object.kind === "structure_event" &&
    (object.state === "CONFIRMED" || object.state === "CANDIDATE") &&
    object.confirmedAt <= cursorCloseTime &&
    object.anchors.every((a) => a.confirmedAt <= cursorCloseTime) &&
    indexByTime.has(object.confirmedAt) &&
    (indexByTime.get(object.confirmedAt) ?? -1) >= 59,
  );
  const sorted = eligible.toSorted((a, b) =>
    b.confirmedAt - a.confirmedAt ||
    Number(b.state === "CONFIRMED") - Number(a.state === "CONFIRMED") ||
    a.id.localeCompare(b.id));
  const picked: ChartTimelineMarker[] = [];
  // Avoid stacked touch targets on the same narrow timeline track.
  const minIndexGap = Math.max(1, Math.ceil(maxIndex * 0.035));
  for (const object of sorted) {
    if (picked.length >= cap) break;
    const index = indexByTime.get(object.confirmedAt)!;
    if (picked.some((marker) => Math.abs(marker.index - index) < minIndexGap)) continue;
    picked.push({
      id: object.id,
      closeTime: object.confirmedAt,
      index,
      percent: Math.round((index / maxIndex) * 10000) / 100,
      state: object.state === "CANDIDATE" ? "CANDIDATE" : "CONFIRMED",
      label: object.label,
    });
  }
  return picked.sort((a, b) => a.index - b.index || a.id.localeCompare(b.id));
}
