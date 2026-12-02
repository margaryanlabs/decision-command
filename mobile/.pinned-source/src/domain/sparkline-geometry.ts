/**
 * A sparkline is an observed series, not a forecast. Never turn missing,
 * nonfinite, or singleton data into a fabricated trend.
 *
 * Geometric padding keeps strokes from clipping in small SVG viewports.
 */
export function sparklinePoints(data: readonly number[]): string | null {
  if (data.length === 0 || data.some((value) => !Number.isFinite(value))) {
    return null;
  }
  if (data.length === 1) return "50,50";

  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min;
  if (!Number.isFinite(span)) return null;

  return data
    .map((value, index) => {
      const x = (index / (data.length - 1)) * 100;
      const y = span === 0 ? 50 : 90 - ((value - min) / span) * 80;
      return `${Number(x.toFixed(2))},${Number(y.toFixed(2))}`;
    })
    .join(" ");
}
