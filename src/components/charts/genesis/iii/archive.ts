import {
  LANDING_BTC_WAIT_CASE,
  landingBtcArchive,
} from "../../../../domain/veto-landing-btc-archive.ts";
import type { Candle } from "@/data/market/market-intelligence";
export const archive = landingBtcArchive().rows;
export const episode = LANDING_BTC_WAIT_CASE;
export const initial = archive.length - 3;
export const lowLevel = episode?.support.price;
export const highLevel = episode?.resistance?.price;
export type Range = [number, number];
export const change = (a: number, b: number) => (b / a - 1) * 100;

// Include only whole UTC days. Truncation happens before aggregation.
export function days(rows: Candle[]) {
  const result: Candle[] = [];
  for (let i = 0; i + 5 < rows.length; i++) {
    const first = rows[i]!;
    if (first.openTime % 86400000 !== 0) continue;
    const day = rows.slice(i, i + 6);
    result.push({
      ...first,
      close: day[5]!.close,
      closeTime: day[5]!.closeTime,
      high: Math.max(...day.map((c) => c.high)),
      low: Math.min(...day.map((c) => c.low)),
      volume: day.reduce((n, c) => n + c.volume, 0),
      trades: day.reduce((n, c) => n + (c.trades ?? 0), 0),
    });
  }
  return result;
}
