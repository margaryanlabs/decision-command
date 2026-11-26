import type { AutoChartInterval } from "./auto-chart-analysis.ts";
import type { WorkspaceInterval } from "./chart-workspace.ts";

/** Only intervals with the existing complete terminal pipeline may be selected.
 * Native transport capabilities alone do not grant analysis or strategy access. */
export const TERMINAL_TIMEFRAMES = ["5m", "15m", "1h", "4h", "1d"] as const satisfies readonly AutoChartInterval[];
export const DEFAULT_TIMEFRAME_FAVORITES: readonly AutoChartInterval[] = ["5m", "15m", "1h", "4h", "1d"];
export const TIMEFRAME_FAVORITES_KEY = "veto-chart-timeframe-favorites-v1";

export function isTerminalTimeframe(value: unknown): value is AutoChartInterval {
  return typeof value === "string" && (TERMINAL_TIMEFRAMES as readonly string[]).includes(value);
}

export function normalizeTimeframeFavorites(value: unknown): AutoChartInterval[] {
  if (!Array.isArray(value)) return [...DEFAULT_TIMEFRAME_FAVORITES];
  const chosen = new Set(value.filter(isTerminalTimeframe));
  return TERMINAL_TIMEFRAMES.filter(tf => chosen.has(tf));
}

export function toggleTimeframeFavorite(
  favorites: readonly AutoChartInterval[], interval: AutoChartInterval,
): AutoChartInterval[] {
  const chosen = new Set(normalizeTimeframeFavorites(favorites));
  if (isTerminalTimeframe(interval)) {
    if (chosen.has(interval)) chosen.delete(interval);
    else chosen.add(interval);
  }
  return TERMINAL_TIMEFRAMES.filter(tf => chosen.has(tf));
}

export function quickTimeframes(
  favorites: readonly AutoChartInterval[], current: AutoChartInterval,
  maximum = 3,
): AutoChartInterval[] {
  if (!isTerminalTimeframe(current)) return [];
  const count = Math.max(1, Math.min(TERMINAL_TIMEFRAMES.length, Math.floor(maximum) || 1));
  const chosen = new Set(normalizeTimeframeFavorites(favorites).slice(0, count));
  if (!chosen.has(current)) {
    if (chosen.size >= count) chosen.delete([...chosen].at(-1)!);
    chosen.add(current);
  }
  return TERMINAL_TIMEFRAMES.filter(tf => chosen.has(tf));
}

export function timeframeLabel(tf: AutoChartInterval): string {
  return tf.toUpperCase();
}

export const TERMINAL_TIMEFRAME_GROUPS = [
  {id:"minutes", intervals:["5m","15m"]},
  {id:"hours", intervals:["1h","4h"]},
  {id:"days", intervals:["1d"]},
] as const satisfies readonly {id:string;intervals:readonly AutoChartInterval[]}[];


/** One toolbar for all admitted workspace intervals. Keep the current
 * research-only interval visible without promoting it to trading favorites. */
export function quickWorkspaceTimeframes(favorites:readonly AutoChartInterval[],current:WorkspaceInterval,maximum=3):WorkspaceInterval[]{
  if(isTerminalTimeframe(current))return quickTimeframes(favorites,current,maximum);
  const count=Math.max(1,Math.min(TERMINAL_TIMEFRAMES.length,Math.floor(maximum)||1));
  return [...normalizeTimeframeFavorites(favorites).slice(0,count-1),current];
}
