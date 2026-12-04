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
  if (!Number.isSafeInteger(minY)||!Number.isSafeInteger(maxY)||maxY < minY) return [];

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
    // Every free interval starts or ends at a plot boundary or exactly
    // gap pixels from an occupied baseline. Testing those edges and the
    // ideal point gives the same nearest legal integer without a pixel scan.
    const choices=[ideal,minY,maxY,...placed.flatMap(label=>[label.y-gap,label.y+gap])];
    let bestDistance=Infinity;
    for(const y of choices){
      if(!Number.isSafeInteger(y)||y<minY||y>maxY)continue;
      const distance=Math.abs(y-ideal);
      if(distance>bestDistance||(distance===bestDistance&&location!==null&&y>=location))continue;
      if(placed.some(label=>Math.abs(label.y-y)<gap))continue;
      location=y;
      bestDistance=distance;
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


/** Bounded screen-space badges for BOS / SHIFT? events. Market coordinates
 * are never changed; only the optional explanatory rectangle is relocated.
 *
 * Existing S/R and Fibonacci price badges have already been allocated along
 * the right edge. Structure labels search nearby free screen positions, and
 * abstain rather than covering another badge when no position can be found.
 * Sorting is stable even if React's object order changes between renders.
 */
export type ChartScreenRect = {
  x: number;
  y: number;
  width: number;
  height: number;
};
export type ChartStructureBadgeCandidate = ChartScreenRect & {
  id: string;
  selected: boolean;
  priority: number;
};
export type ChartStructureBadgePlacement = {
  id: string;
  x: number;
  y: number;
  shifted: boolean;
};
const overlaps = (a: ChartScreenRect, b: ChartScreenRect, gap = 3): boolean =>
  a.x < b.x + b.width + gap &&
  a.x + a.width + gap > b.x &&
  a.y < b.y + b.height + gap &&
  a.y + a.height + gap > b.y;

export function layoutChartStructureBadges(
  candidates: readonly ChartStructureBadgeCandidate[],
  reserved: readonly ChartScreenRect[],
  plot: ChartScreenRect,
): ChartStructureBadgePlacement[] {
  if (![plot.x, plot.y, plot.width, plot.height].every(Number.isFinite) ||
      plot.width < 80 || plot.height < 30 || !Number.isFinite(plot.x+plot.width)||!Number.isFinite(plot.y+plot.height)) return [];
  const obstacles = reserved.filter((r) =>
    [r.x, r.y, r.width, r.height].every(Number.isFinite) &&
    r.width > 0 && r.height > 0);
  const placed: ChartStructureBadgePlacement[] = [];
  const seen = new Set<string>();
  const occupied: ChartScreenRect[] = [...obstacles];
  const shifts: ReadonlyArray<readonly [number, number]> = [
    [0, 0], [0, -26], [0, 26], [-18, 0], [18, 0],
    [-25, -26], [-25, 26], [25, -26], [25, 26],
    [0, -52], [0, 52], [-52, 0], [52, 0],
    [-45, -26], [45, 26], [-45, 26], [45, -26],
    [0, -78], [0, 78], [-80, 0], [80, 0],
    [-72, -52], [72, -52], [-72, 52], [72, 52],
  ];
  const ordered = candidates
    .filter((c) =>
      typeof c.id === "string" && c.id.length > 0 &&
      [c.x, c.y, c.width, c.height].every(Number.isFinite) &&
      c.width > 0 && c.height > 0 &&
      c.width <= plot.width && c.height <= plot.height)
    .sort((a, b) =>
      Number(b.selected) - Number(a.selected) ||
      (Number.isFinite(b.priority) ? b.priority : 0) -
        (Number.isFinite(a.priority) ? a.priority : 0) ||
      a.id.localeCompare(b.id));
  for (const item of ordered) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    for (const [dx, dy] of shifts) {
      const x = Math.min(plot.x + plot.width - item.width,
        Math.max(plot.x, item.x + dx));
      const y = Math.min(plot.y + plot.height - item.height,
        Math.max(plot.y, item.y + dy));
      const candidate: ChartScreenRect = {
        x, y, width: item.width, height: item.height,
      };
      if (occupied.some((box) => overlaps(candidate, box))) continue;
      occupied.push(candidate);
      placed.push({
        id: item.id, x, y,
        shifted: Math.abs(x - item.x) > 2 || Math.abs(y - item.y) > 2,
      });
      break;
    }
  }
  return placed;
}
