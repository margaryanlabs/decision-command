/**
 * V200: render-only UTC normalization for the last CLOSED candle.
 * An external millisecond timestamp can be finite but outside the JS Date
 * range; never let that crash the headline market quote.
 */
export function v200ClosedBarUtc(milliseconds: number | null): string | null {
  if (milliseconds === null ||
      !Number.isFinite(milliseconds) ||
      Math.abs(milliseconds) > 8_640_000_000_000_000) return null;
  return new Date(milliseconds).toISOString();
}
