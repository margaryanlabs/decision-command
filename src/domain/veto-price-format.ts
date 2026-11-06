/** Presentation only: never round input values before signal/Watch analysis.
 * Small token quotes require more digits than BTC; tiny values use explicit
 * scientific notation rather than appearing as zero. */
const cachedFormats = new Map<number, Intl.NumberFormat>();
function numberFormat(decimals: number): Intl.NumberFormat {
  let format = cachedFormats.get(decimals);
  if (!format) {
    format = new Intl.NumberFormat("en-US", {
      maximumFractionDigits: decimals, useGrouping: true,
    });
    cachedFormats.set(decimals, format);
  }
  return format;
}

export function formatVetoPrice(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  if (value === 0) return "0";
  const magnitude = Math.abs(value);
  if (magnitude < 0.000000000001) return value.toExponential(3);
  const decimals = magnitude < 1
    ? Math.min(12, Math.max(4, Math.ceil(-Math.log10(magnitude)) + 3))
    : magnitude < 10 ? 4
    : magnitude < 100 ? 3 : 2;
  return numberFormat(decimals).format(value);
}
