/**
 * V63: one screen-space collision boundary between conditional scenario
 * badges and existing price/structure evidence badges on the right chart rail.
 *
 * This module is presentation-only. Trigger prices, horizontal levels,
 * evidence timestamps, chart candles and conditional confirmation rules NEVER
 * move. A crowded badge is withheld; the condition remains accessible through
 * the existing Market Map / Scenario Focus.
 */
import { chartScenarioHitBox, type ChartScenarioRailMarker } from "./chart-scenario-rail.ts";
import type { ChartScreenRect } from "./chart-label-layout.ts";

export type ScenarioOverlayBounds = {
  railStart: number;
  railRight: number;
  top: number;
  bottom: number;
};

function validBox(box: ChartScreenRect): boolean {
  return [box.x, box.y, box.width, box.height].every(Number.isFinite) &&
    box.width > 0 && box.height > 0;
}

function intersects(a: ChartScreenRect, b: ChartScreenRect, gap = 3): boolean {
  return a.x < b.x + b.width + gap &&
    b.x < a.x + a.width + gap &&
    a.y < b.y + b.height + gap &&
    b.y < a.y + a.height + gap;
}

/**
 * Return only label baselines that can be drawn without covering a source
 * price, S/R/Fibonacci badge, or an observed structure-event badge.
 *
 * Missing map entry means "line without badge", NOT an invalid condition.
 */
export function layoutChartScenarioOverlayLabels(
  markers: readonly ChartScenarioRailMarker[],
  reserved: readonly ChartScreenRect[],
  bounds: ScenarioOverlayBounds,
): ReadonlyMap<string, number> {
  const { railStart, railRight, top, bottom } = bounds;
  const output = new Map<string, number>();
  if (![railStart, railRight, top, bottom].every(Number.isFinite) ||
      bottom - top < 32 || railRight - railStart < 38) return output;

  const obstacles: ChartScreenRect[] = reserved.filter(validBox).map(box => ({ ...box }));
  const ordered = markers.filter(marker =>
    typeof marker.id === "string" && marker.id.length > 0 &&
    Number.isFinite(marker.y) && Number.isFinite(marker.idealY) &&
    marker.idealY >= top && marker.idealY <= bottom
  ).sort((a, b) =>
    Number(b.selected) - Number(a.selected) ||
    a.idealY - b.idealY ||
    a.id.localeCompare(b.id));

  // Small first, symmetric shifts keep the tag close to its observed level.
  // Never move more than 72 screen pixels from the ORIGINAL scenario label.
  const offsets = [0, -12, 12, -24, 24, -36, 36, -48, 48, -60, 60, -72, 72];
  for (const marker of ordered) {
    if (output.has(marker.id)) continue;
    for (const offset of offsets) {
      const baseline = marker.y + offset;
      const box = chartScenarioHitBox(railStart, railRight, baseline, top, bottom);
      if (!box) continue;
      // Refuse a candidate that the hit-box clamping moved far away.
      if (Math.abs((box.y + 17) - marker.y) > 76) continue;
      if (obstacles.some(other => intersects(box, other))) continue;
      output.set(marker.id, box.y + 17);
      obstacles.push(box);
      break;
    }
  }
  return output;
}
