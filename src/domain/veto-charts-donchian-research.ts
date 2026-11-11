/** Narrow adaptation of PR #754 strategies.ts @ 4504646b (Donchian + diagnostics).
 * Preserves its 120-bar EMA/Wilder ADX/volatility filters. Exits belong to V113.
 * Call only with observations available asOf; the current candle is rejected.
 */
import type { Candle } from "@/data/market/market-intelligence";
import { DONCHIAN_RESEARCH_SPEC } from "./veto-charts-strategy-registry.ts";
const p = DONCHIAN_RESEARCH_SPEC.parameters;
export type DonchianResearchVariant={channelBars:18|20|22;minimumAdx:21|23|25};
export function validDonchianResearchVariant(v:unknown):v is DonchianResearchVariant{
  if(!v||typeof v!=="object"||Array.isArray(v))return false;
  const row=v as Record<string,unknown>;
  return Object.keys(row).length===2&&[18,20,22].includes(row["channelBars"] as number)&&
    [21,23,25].includes(row["minimumAdx"] as number);
}
const mean = (v: readonly number[]) => v.reduce((s, n) => s + n, 0) / v.length;
function ema(v: readonly number[], period: number): number {
  let value = mean(v.slice(0, period));
  for (let i = period; i < v.length; i++) value += ((v[i]! - value) * 2) / (period + 1);
  return value;
}
function adx(bars: readonly Candle[]): number {
  const ranges: number[] = [],
    plus: number[] = [],
    minus: number[] = [];
  for (let i = 1; i < bars.length; i++) {
    const b = bars[i]!,
      prev = bars[i - 1]!,
      rise = b.high - prev.high,
      fall = prev.low - b.low;
    ranges.push(
      Math.max(b.high - b.low, Math.abs(b.high - prev.close), Math.abs(b.low - prev.close)),
    );
    plus.push(rise > fall && rise > 0 ? rise : 0);
    minus.push(fall > rise && fall > 0 ? fall : 0);
  }
  const n = p.adxPeriod;
  let tr = ranges.slice(0, n).reduce((s, x) => s + x, 0);
  let up = plus.slice(0, n).reduce((s, x) => s + x, 0);
  let down = minus.slice(0, n).reduce((s, x) => s + x, 0);
  const dx: number[] = [];
  for (let i = n - 1; i < ranges.length; i++) {
    if (i >= n) {
      tr = tr - tr / n + ranges[i]!;
      up = up - up / n + plus[i]!;
      down = down - down / n + minus[i]!;
    }
    const pos = (100 * up) / Math.max(tr, 1e-12),
      neg = (100 * down) / Math.max(tr, 1e-12);
    dx.push(pos + neg ? (100 * Math.abs(pos - neg)) / (pos + neg) : 0);
  }
  let value = mean(dx.slice(0, n));
  for (let i = n; i < dx.length; i++) value = (value * (n - 1) + dx[i]!) / n;
  return value;
}
export type DonchianObservation = {
  action: "LONG" | "WAIT" | "VETO" | "INSUFFICIENT_EVIDENCE";
  reason: string;
  confirmedAt: number | null;
  channelHigh: number | null;
  atrPct: number | null;
  adx: number | null;
  authorizesTrade: false;
};
export function observeDonchianResearch(
  input: readonly Candle[],
  asOf: number,
  variant?:DonchianResearchVariant,
): DonchianObservation {
  const blank = {
    confirmedAt: null,
    channelHigh: null,
    atrPct: null,
    adx: null,
    authorizesTrade: false as const,
  };
  if(variant!==undefined&&!validDonchianResearchVariant(variant))
    return {...blank,action:"VETO",reason:"UNSUPPORTED_RESEARCH_VARIANT"};
  if (!Number.isSafeInteger(asOf) || asOf <= 0 || !Array.isArray(input))
    return { ...blank, action: "VETO", reason: "INVALID_SOURCE" };
  const bars = input.slice(-p.historyBars);
  if (
    bars.some(
      (b, i) =>
        !b ||
        ![b.openTime, b.closeTime, b.open, b.high, b.low, b.close, b.volume, b.trades].every(
          Number.isFinite,
        ) ||
        !Number.isSafeInteger(b.openTime) ||
        b.openTime % 3_600_000 !== 0 ||
        b.closeTime !== b.openTime + 3_599_999 ||
        b.closeTime >= asOf ||
        b.open <= 0 ||
        b.close <= 0 ||
        b.low <= 0 ||
        b.high < Math.max(b.open, b.close) ||
        b.low > Math.min(b.open, b.close) ||
        b.volume < 0 ||
        b.trades < 0 ||
        (i > 0 && b.openTime - bars[i - 1]!.openTime !== 3_600_000),
    )
  )
    return { ...blank, action: "VETO", reason: "UNCLOSED_CORRUPT_OR_GAPPED_SOURCE" };
  if (bars.length < p.minimumBars)
    return { ...blank, action: "INSUFFICIENT_EVIDENCE", reason: "NEED_85_CLOSED_BARS" };
  const last = bars.at(-1)!,
    prev = bars.at(-2)!,
    closes = bars.map((b) => b.close);
  const recent = bars.slice(-15);
  const tr = recent
    .slice(1)
    .map((b, i) =>
      Math.max(
        b.high - b.low,
        Math.abs(b.high - recent[i]!.close),
        Math.abs(b.low - recent[i]!.close),
      ),
    );
  const atrPct = (mean(tr) / last.close) * 100,
    strength = adx(bars);
  const tail = closes.slice(-20),
    avg = mean(tail);
  const volatility = (Math.sqrt(mean(tail.map((x) => (x - avg) ** 2))) / last.close) * 100;
  const channelHigh = Math.max(...bars.slice(-((variant?.channelBars??p.channelBars)+2), -2).map((b) => b.high));
  const detail = {
    confirmedAt: last.closeTime,
    channelHigh,
    atrPct,
    adx: strength,
    authorizesTrade: false as const,
  };
  if (
    atrPct < p.minimumAtrPct ||
    atrPct > p.maximumAtrPct ||
    atrPct > p.highVolAtrPct ||
    volatility > p.highVolStdPct
  )
    return { ...detail, action: "VETO", reason: "VOLATILITY_FILTER" };
  if (!(strength >= (variant?.minimumAdx??p.minimumAdx) && ema(closes, p.emaFast) > ema(closes, p.emaSlow)))
    return { ...detail, action: "WAIT", reason: "UPTREND_NOT_CONFIRMED" };
  if (!(prev.close > channelHigh && last.close > channelHigh))
    return { ...detail, action: "WAIT", reason: "TWO_CLOSE_BREAKOUT_ABSENT" };
  return { ...detail, action: "LONG", reason: "DONCHIAN_TWO_CLOSED_BREAKOUT" };
}
