import type { Candle } from "../data/market/market-intelligence";

export const PUBLIC_CANDLE_INTERVAL_MS = 15 * 60_000;
export type PublicCandleObservation = {
  at: number;
  completedAt: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

/** 
 * Viewer-only projection from public, *completed* exchange observations.
 * Never infer missing candles, prices, bars, order authority or P&L.
 * Only the latest contiguous interval is displayed; source gaps are not bridged.
 */
export function observedClosedCandles(rows: readonly Candle[], now: number): PublicCandleObservation[] {
  if (!Number.isFinite(now) || !Array.isArray(rows)) return [];
  const verified = rows.filter((row) =>
    Number.isFinite(row.openTime) && Number.isFinite(row.closeTime)
    && row.closeTime > row.openTime && row.closeTime <= now
    && row.closeTime >= now - 25 * 60 * 60_000
    && Number.isFinite(row.open) && row.open > 0
    && Number.isFinite(row.close) && row.close > 0
    && Number.isFinite(row.volume) && row.volume >= 0
    && Number.isFinite(row.low) && Number.isFinite(row.high)
    && row.low > 0 && row.low <= row.close && row.close <= row.high
    && row.low <= row.open && row.open <= row.high,
  ).sort((a,b) => a.openTime - b.openTime);
  const tail: PublicCandleObservation[] = [];
  for (const row of verified) {
    if (tail.length > 0 && row.openTime - tail[tail.length - 1]!.at !== PUBLIC_CANDLE_INTERVAL_MS) {
      tail.length = 0;
    }
    tail.push({at:row.openTime,completedAt:row.closeTime,open:row.open,high:row.high,low:row.low,close:row.close,volume:row.volume});
  }
  return tail.slice(-96);
}
