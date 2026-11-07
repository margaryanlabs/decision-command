/**
 * Keyboard candle navigation is restricted to the exact observed prefix and
 * visible chart viewport. No generated future bar can ever be selected.
 */
export function stepObservedCandleTime(
  rows: readonly { closeTime: number }[],
  visibleStart: number,
  visibleEnd: number,
  selectedCloseTime: number | null,
  direction: -1 | 1,
): number | null {
  if (!Number.isInteger(visibleStart) || !Number.isInteger(visibleEnd) ||
      visibleStart < 0 || visibleEnd < visibleStart ||
      visibleEnd >= rows.length || (direction !== -1 && direction !== 1)) return null;
  const selectedIndex = selectedCloseTime == null ? -1
    : rows.findIndex((candle) => candle.closeTime === selectedCloseTime);
  const current = selectedIndex >= visibleStart && selectedIndex <= visibleEnd
    ? selectedIndex : visibleEnd;
  const next = Math.min(visibleEnd, Math.max(visibleStart, current + direction));
  const closeTime = rows[next]?.closeTime;
  return closeTime != null && Number.isFinite(closeTime) ? closeTime : null;
}
