/**
 * Collision-aware labels for chart evidence. The analytical price and
 * horizontal line NEVER move; only the small explanatory text badge does.
 *
 * Prioritize selected evidence, then the existing deterministic display
 * salience. If the plot is saturated, omit lower-priority labels instead of
 * overlapping them or moving any actual analytical construction.
 */
export type ChartPriceLabelCandidate = {
  id: string;
  idealY: number;
  selected: boolean;
  priority: number;
};
export type ChartPriceLabelPlacement = {
  id: string;
  y: number;
  idealY: number;
  shifted: boolean;
};

export function layoutChartPriceLabels(
  candidates: readonly ChartPriceLabelCandidate[],
  plotTop: number,
  plotBottom: number,
  separation = 19,
): ChartPriceLabelPlacement[] {
  if (!Number.isFinite(plotTop) || !Number.isFinite(plotBottom) ||
      plotBottom - plotTop < 24) return [];
  const gap = Number.isFinite(separation)
    ? Math.max(12, Math.min(32, Math.round(separation))) : 19;
  const minY = Math.ceil(plotTop + 12);
  const maxY = Math.floor(plotBottom - 10);
  if (maxY < minY) return [];

  const ordered = candidates
    .filter((item) =>
      typeof item.id === "string" && item.id.length > 0 &&
      Number.isFinite(item.idealY) &&
      // Text baseline sits slightly above its real price line. Preserve
      // labels for levels exactly on the top/bottom plot boundary.
      item.idealY >= plotTop - 10 && item.idealY <= plotBottom + 10)
    .sort((a, b) =>
      Number(b.selected) - Number(a.selected) ||
      (Number.isFinite(b.priority) ? b.priority : 0) -
        (Number.isFinite(a.priority) ? a.priority : 0) ||
      a.idealY - b.idealY ||
      a.id.localeCompare(b.id));

  const placed: ChartPriceLabelPlacement[] = [];
  const seen = new Set<string>();
  for (const item of ordered) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    const ideal = Math.max(minY, Math.min(maxY, Math.round(item.idealY)));
    let location: number | null = null;
    const maxDistance = maxY - minY;
    // Nearest available pixel, stable tie-break toward the upper side.
    for (let distance = 0; distance <= maxDistance && location === null; distance++) {
      for (const candidateY of distance
        ? [ideal - distance, ideal + distance] : [ideal]) {
        if (candidateY < minY || candidateY > maxY) continue;
        if (placed.every((label) => Math.abs(label.y - candidateY) >= gap)) {
          location = candidateY;
          break;
        }
      }
    }
    if (location !== null) {
      placed.push({
        id: item.id,
        y: location,
        idealY: item.idealY,
        shifted: Math.abs(location - item.idealY) > 2,
      });
    }
  }
  return placed;
}
