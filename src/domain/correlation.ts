import type { Candle } from "@/data/market/market-intelligence";
import type { CorrelationMap } from "@/domain/portfolio-risk";

function returns(candles: Candle[]) {
  const closes = candles.map((c) => c.close).filter((v) => Number.isFinite(v) && v > 0);
  return closes.slice(1).map((close, i) => Math.log(close / (closes[i] ?? close)));
}

export function pearson(a: number[], b: number[]) {
  const n = Math.min(a.length, b.length);
  if (n < 8) return 0;
  const x = a.slice(-n);
  const y = b.slice(-n);
  const mx = x.reduce((s, v) => s + v, 0) / n;
  const my = y.reduce((s, v) => s + v, 0) / n;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i += 1) {
    const xv = (x[i] ?? 0) - mx;
    const yv = (y[i] ?? 0) - my;
    num += xv * yv;
    dx += xv * xv;
    dy += yv * yv;
  }
  return dx > 0 && dy > 0 ? Math.max(-1, Math.min(1, num / Math.sqrt(dx * dy))) : 0;
}

export function buildCorrelationMap(series: Record<string, Candle[]>): CorrelationMap {
  const symbols = Object.keys(series);
  const map: CorrelationMap = {};
  for (const symbol of symbols) map[symbol] = { [symbol]: 1 };
  for (let i = 0; i < symbols.length; i += 1) {
    for (let j = i + 1; j < symbols.length; j += 1) {
      const a = symbols[i]!;
      const b = symbols[j]!;
      const corr = pearson(returns(series[a] ?? []), returns(series[b] ?? []));
      map[a]![b] = corr;
      map[b]![a] = corr;
    }
  }
  return map;
}
