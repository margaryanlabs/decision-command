import type { BehaviorProfile, MarketSnapshot, Position } from "@/domain/trading";

export const marketSnapshots: MarketSnapshot[] = [
  { symbol: "BTC", price: 68342, change24h: 2.18, volume24h: 38_400_000_000, openInterest: 19_800_000_000, fundingRate: 0.00018, volatilityScore: 61, liquidityScore: 96, momentumScore: 78, smartMoneyScore: 71, opportunityScore: 82 },
  { symbol: "ETH", price: 3648.2, change24h: 1.36, volume24h: 18_200_000_000, openInterest: 8_900_000_000, fundingRate: 0.00014, volatilityScore: 58, liquidityScore: 92, momentumScore: 69, smartMoneyScore: 74, opportunityScore: 76 },
  { symbol: "SOL", price: 154.62, change24h: 4.31, volume24h: 4_720_000_000, openInterest: 3_140_000_000, fundingRate: 0.00031, volatilityScore: 72, liquidityScore: 88, momentumScore: 84, smartMoneyScore: 79, opportunityScore: 86 },
  { symbol: "HYPE", price: 44.18, change24h: -1.12, volume24h: 824_000_000, openInterest: 1_360_000_000, fundingRate: 0.00042, volatilityScore: 78, liquidityScore: 73, momentumScore: 58, smartMoneyScore: 81, opportunityScore: 71 },
  { symbol: "AAVE", price: 238.4, change24h: 3.04, volume24h: 462_000_000, openInterest: 388_000_000, fundingRate: 0.00009, volatilityScore: 64, liquidityScore: 76, momentumScore: 73, smartMoneyScore: 77, opportunityScore: 74 },
];

export const demoBehavior: BehaviorProfile = {
  consecutiveLosses: 2,
  dailyDrawdownPct: 3.7,
  medianPositionUsd: 5_200,
  medianLeverage: 3.1,
  tradesToday: 7,
  maxTradesPerDay: 10,
};

export const demoPositions: Position[] = [
  { id: "p-1", symbol: "BTC", side: "LONG", sizeUsd: 18_500, entry: 67280, mark: 68342, leverage: 2.5, stop: 65880, target: 71100, pnlUsd: 291.8, pnlPct: 1.58, decisionScore: 84 },
  { id: "p-2", symbol: "SOL", side: "LONG", sizeUsd: 7_800, entry: 151.8, mark: 154.62, leverage: 4, stop: 146.2, target: 164.8, pnlUsd: 144.9, pnlPct: 1.86, decisionScore: 71 },
  { id: "p-3", symbol: "HYPE", side: "SHORT", sizeUsd: 4_100, entry: 45.02, mark: 44.18, leverage: 3, stop: 46.4, target: 41.8, pnlUsd: 76.5, pnlPct: 1.87, decisionScore: 78 },
];

export const regime = {
  score: 68,
  label: "RISK-ON",
  note: "Moderate leverage expansion",
  btcDominance: 54.8,
  breadth: 63,
  fundingComposite: 57,
  volatility: 62,
};
