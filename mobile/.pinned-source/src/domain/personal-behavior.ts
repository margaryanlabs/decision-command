import type { HyperliquidAccountSnapshot } from "@/data/account/hyperliquid-account";
import type { BehaviorProfile } from "@/domain/trading";
import { reconstructTrades, type ReconstructedTrade } from "@/domain/trade-reconstruction";

function median(values: number[], fallback: number) {
  const sorted = values.filter((value) => Number.isFinite(value) && value > 0).sort((a, b) => a - b);
  if (!sorted.length) return fallback;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function startOfLocalDay(timestamp = Date.now()) {
  const date = new Date(timestamp);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

export type PersonalBehaviorBaseline = {
  profile: BehaviorProfile;
  trades: ReconstructedTrade[];
  dataQuality: "HIGH" | "MEDIUM" | "LOW";
  sampleSize: number;
  realizedToday: number;
  currentLeverageMedian: number;
};

export function derivePersonalBehaviorBaseline(snapshot: HyperliquidAccountSnapshot | null): PersonalBehaviorBaseline {
  if (!snapshot) {
    return {
      profile: {
        consecutiveLosses: 0,
        dailyDrawdownPct: 0,
        medianPositionUsd: 1_000,
        medianLeverage: 1,
        tradesToday: 0,
        maxTradesPerDay: 12,
      },
      trades: [],
      dataQuality: "LOW",
      sampleSize: 0,
      realizedToday: 0,
      currentLeverageMedian: 1,
    };
  }

  const trades = reconstructTrades(snapshot.fills);
  const chronological = [...trades].sort((a, b) => a.closedAt - b.closedAt);
  let consecutiveLosses = 0;
  for (let index = chronological.length - 1; index >= 0; index -= 1) {
    if (chronological[index]!.netPnl < 0) consecutiveLosses += 1;
    else break;
  }

  const dayStart = startOfLocalDay();
  const tradesToday = trades.filter((trade) => trade.closedAt >= dayStart);
  const realizedToday = tradesToday.reduce((sum, trade) => sum + trade.netPnl, 0);
  const accountValue = Math.max(snapshot.accountValue, 1);
  const dailyDrawdownPct = realizedToday < 0 ? Math.abs(realizedToday) / accountValue * 100 : 0;

  const currentLeverageMedian = median(snapshot.positions.map((position) => position.leverage), 1);
  const historicalNotionalMedian = median(trades.map((trade) => trade.entryNotional), Math.max(accountValue * 0.05, 500));

  const sampleSize = trades.length;
  const dataQuality = sampleSize >= 30 ? "HIGH" : sampleSize >= 10 ? "MEDIUM" : "LOW";

  return {
    profile: {
      consecutiveLosses,
      dailyDrawdownPct,
      medianPositionUsd: historicalNotionalMedian,
      medianLeverage: currentLeverageMedian,
      tradesToday: tradesToday.length,
      maxTradesPerDay: 12,
    },
    trades,
    dataQuality,
    sampleSize,
    realizedToday,
    currentLeverageMedian,
  };
}
