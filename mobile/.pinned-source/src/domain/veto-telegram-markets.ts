import type { Candle } from "../data/market/market-intelligence";
import { AUTO_CHART_INTERVALS, type AutoChartInterval } from "./auto-chart-analysis.ts";

export const telegramMarkets = [
  { id: "ton-dedust", symbol: "TON", name: "Toncoin", venue: "DeDust", pair: "TON / USD₮", pool: "EQAH4MY1EbqP7Gg2wJkoZvoCG4BYPsEG5lVBXPZn0UqXNz4y", token: "EQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAM9c" },
  { id: "ton-tonco", symbol: "TON", name: "Toncoin", venue: "TONCO", pair: "TON / USD₮", pool: "EQBPTSLamspzALssCkevAbqS2J3GtH7E5Z0tm6XI0DaPyWzE", token: "EQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAM9c" },
  { id: "not-dedust", symbol: "NOT", name: "Notcoin", venue: "DeDust", pair: "NOT / TON", pool: "EQCUhnOllvxtLDEj3_9k0yMeTQ4Wv6rFBtXr2wnzKzucZeER", token: "EQAvlWFDxGF2lXm67y4yzC17wYKD9A0guwPkMs1gOsM__NOT" },
] as const;
export type TelegramMarket = typeof telegramMarkets[number];
export const marketTimeframes = ["5m","15m","1h","4h","1d"] as const satisfies readonly AutoChartInterval[];
export type TelegramTimeframe = typeof marketTimeframes[number];
export type TelegramQuote = { id: TelegramMarket["id"]; price: number; change24h: number | null; observedAt: number; stale: boolean };
export type TelegramChart = { id: TelegramMarket["id"]; interval: TelegramTimeframe; observedAt: number; stale: boolean; rows: Candle[]; forming: Candle | null };

export function parseTelegramCandles(raw: unknown, interval: TelegramTimeframe, observedAt: number) {
  if (!Array.isArray(raw) || raw.length > 180) throw Error("INVALID_OHLCV");
  const ms = AUTO_CHART_INTERVALS[interval];
  const rows = raw.map((item): Candle => {
    if(!Array.isArray(item) || item.length!==6 || item.some(value => typeof value!=="number" || !Number.isFinite(value))) throw Error("INVALID_OHLCV");
    const [seconds,open,high,low,close,volume]=item as number[];
    const openTime=seconds!*1000;
    if(!Number.isSafeInteger(openTime)||openTime<=0||openTime>observedAt||openTime%ms!==0||
      low!<=0||high!<Math.max(open!,close!)||low!>Math.min(open!,close!)||volume!<0)throw Error("INVALID_OHLCV");
    // The provider supplies USD turnover and no trade count on this endpoint.
    return {openTime,closeTime:openTime+ms-1,open:open!,high:high!,low:low!,close:close!,volume:volume!,trades:0};
  }).sort((a,b)=>a.openTime-b.openTime);
  if(rows.some((row,index)=>index>0&&rows[index-1]!.openTime===row.openTime))throw Error("INVALID_OHLCV");
  return {rows:rows.filter(row=>row.closeTime<observedAt),forming:rows.find(row=>row.closeTime>=observedAt)??null};
}
