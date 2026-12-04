import type { BehaviorEvent } from "@/domain/behavior-engine";
import type { CorrelationMap } from "@/domain/portfolio-risk";

export const demoCorrelations: CorrelationMap = {
  BTC: { ETH: 0.82, SOL: 0.74, HYPE: 0.42, AAVE: 0.66 },
  ETH: { BTC: 0.82, SOL: 0.79, HYPE: 0.48, AAVE: 0.76 },
  SOL: { BTC: 0.74, ETH: 0.79, HYPE: 0.57, AAVE: 0.61 },
  HYPE: { BTC: 0.42, ETH: 0.48, SOL: 0.57, AAVE: 0.36 },
  AAVE: { BTC: 0.66, ETH: 0.76, SOL: 0.61, HYPE: 0.36 },
};

export const demoBehaviorEvents: BehaviorEvent[] = [
  { id: "e1", at: "2026-08-09T09:42:00+04:00", symbol: "BTC", type: "LOSS", pnlUsd: -420, note: "BTC long stopped at planned invalidation." },
  { id: "e2", at: "2026-08-09T09:50:00+04:00", symbol: "SOL", type: "OPEN", sizeUsd: 7800, leverage: 4, note: "SOL long opened eight minutes after BTC loss." },
  { id: "e3", at: "2026-08-09T11:18:00+04:00", symbol: "SOL", type: "LOSS", pnlUsd: -690, note: "SOL trade closed below invalidation." },
  { id: "e4", at: "2026-08-09T11:25:00+04:00", symbol: "ETH", type: "OPEN", sizeUsd: 11200, leverage: 7, note: "ETH long opened seven minutes after SOL loss." },
  { id: "e5", at: "2026-08-09T11:31:00+04:00", symbol: "ETH", type: "STOP_MOVE", note: "ETH stop widened 0.9% after entry." },
  { id: "e6", at: "2026-08-09T11:39:00+04:00", symbol: "ETH", type: "STOP_MOVE", note: "ETH stop widened again after price moved against position." },
  { id: "e7", at: "2026-08-09T14:05:00+04:00", symbol: "HYPE", type: "OPEN", sizeUsd: 4100, leverage: 3, note: "HYPE short within baseline sizing." },
  { id: "e8", at: "2026-08-09T16:12:00+04:00", symbol: "HYPE", type: "WIN", pnlUsd: 76.5, note: "Partial HYPE profit realized." },
];
