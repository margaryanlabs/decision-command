import {
  AUTO_CHART_INTERVALS,
  type AutoChartInterval,
  type AutoChartResult,
} from "./auto-chart-analysis.ts";

// The interval ending at the last verified close, never a rolling mid quote.
// A missing bar or duplicate must invalidate the whole day.
export function closedDay(
  result: Pick<AutoChartResult, "rows" | "status" | "lastCloseTime">,
  interval: AutoChartInterval,
) {
  const duration = AUTO_CHART_INTERVALS[interval];
  const count = 86_400_000 / duration;
  if (result.status !== "READY" || !Number.isInteger(count) || result.rows.length < count)
    return null;
  const rows = result.rows.slice(-count);
  let high = -Infinity,
    low = Infinity,
    volume = 0;
  for (const [i, row] of rows.entries()) {
    if (
      !Number.isSafeInteger(row.openTime) ||
      row.openTime % duration !== 0 ||
      !Number.isSafeInteger(row.closeTime) ||
      row.openTime !== rows[0]!.openTime + i * duration ||
      row.closeTime !== row.openTime + duration - 1 ||
      ![row.open, row.close, row.high, row.low, row.volume].every(Number.isFinite) ||
      row.volume < 0 ||
      row.low <= 0 ||
      Math.min(row.open, row.close) < row.low ||
      Math.max(row.open, row.close) > row.high
    )
      return null;
    high = Math.max(high, row.high);
    low = Math.min(low, row.low);
    volume += row.volume;
  }
  return rows.at(-1)!.closeTime === result.lastCloseTime && Number.isFinite(volume)
    ? { high, low, volume }
    : null;
}
