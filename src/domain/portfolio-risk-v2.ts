import type { HyperliquidPosition } from "@/data/account/hyperliquid-account";
import type { CorrelationMap } from "@/domain/portfolio-risk";
import type { DecisionDraft, TradeSide } from "@/domain/trading";

export type LiveRiskPosition = HyperliquidPosition & { markPrice: number; signedNotional: number; liquidationDistancePct: number | null };
export type CorrelationCluster = { symbols: string[]; exposureUsd: number; direction: TradeSide; averageCorrelation: number };
export type LivePortfolioRisk = {
  grossExposureUsd: number; netExposureUsd: number; grossExposurePct: number; marginUtilizationPct: number;
  largestPositionPct: number; leverageConcentrationPct: number; nearestLiquidationPct: number | null;
  correlatedExposurePct: number; portfolioHeatPct: number; riskScore: number;
  clusters: CorrelationCluster[]; positions: LiveRiskPosition[]; warnings: string[];
};

function sideSign(side: TradeSide) { return side === "LONG" ? 1 : -1; }
function clamp(v: number) { return Math.max(0, Math.min(100, v)); }

function normalize(positions: HyperliquidPosition[], marks: Record<string, number>): LiveRiskPosition[] {
  return positions.map((p) => {
    const markPrice = marks[p.symbol] || (p.positionValue && p.size ? p.positionValue / p.size : p.entryPrice);
    const liq = p.liquidationPrice && markPrice > 0 ? Math.abs(markPrice - p.liquidationPrice) / markPrice * 100 : null;
    return { ...p, markPrice, signedNotional: sideSign(p.side) * Math.abs(p.positionValue), liquidationDistancePct: liq };
  });
}

function clustersFor(positions: LiveRiskPosition[], correlations: CorrelationMap): CorrelationCluster[] {
  const seen = new Set<string>();
  const clusters: CorrelationCluster[] = [];
  for (const p of positions) {
    if (seen.has(p.symbol)) continue;
    const group = [p];
    for (const q of positions) {
      if (q.symbol === p.symbol || q.side !== p.side) continue;
      const c = correlations[p.symbol]?.[q.symbol] ?? correlations[q.symbol]?.[p.symbol] ?? 0;
      if (c >= 0.65) group.push(q);
    }
    if (group.length < 2) continue;
    group.forEach((x) => seen.add(x.symbol));
    const pairs: number[] = [];
    for (let i = 0; i < group.length; i += 1) for (let j = i + 1; j < group.length; j += 1) pairs.push(correlations[group[i]!.symbol]?.[group[j]!.symbol] ?? correlations[group[j]!.symbol]?.[group[i]!.symbol] ?? 0);
    clusters.push({ symbols: group.map((x) => x.symbol), exposureUsd: group.reduce((s, x) => s + Math.abs(x.positionValue), 0), direction: p.side, averageCorrelation: pairs.length ? pairs.reduce((s, x) => s + x, 0) / pairs.length : 0 });
  }
  return clusters.sort((a, b) => b.exposureUsd - a.exposureUsd);
}

export function analyzeLivePortfolioRisk(input: { positions: HyperliquidPosition[]; equity: number; marginUsed: number; marks: Record<string, number>; correlations: CorrelationMap; proposed?: DecisionDraft }): LivePortfolioRisk {
  const proposedPosition: HyperliquidPosition[] = input.proposed ? [{ symbol: input.proposed.symbol, side: input.proposed.side, size: input.proposed.entry > 0 ? input.proposed.sizeUsd / input.proposed.entry : 0, entryPrice: input.proposed.entry, positionValue: input.proposed.sizeUsd, unrealizedPnl: 0, leverage: input.proposed.leverage }] : [];
  const positions = normalize([...input.positions, ...proposedPosition], input.marks);
  const grossExposureUsd = positions.reduce((s, p) => s + Math.abs(p.positionValue), 0);
  const netExposureUsd = positions.reduce((s, p) => s + p.signedNotional, 0);
  const grossExposurePct = input.equity > 0 ? grossExposureUsd / input.equity * 100 : 0;
  const largestPositionPct = input.equity > 0 ? Math.max(0, ...positions.map((p) => Math.abs(p.positionValue) / input.equity * 100)) : 0;
  const marginUtilizationPct = input.equity > 0 ? input.marginUsed / input.equity * 100 : 0;
  const highLevNotional = positions.filter((p) => p.leverage >= 5).reduce((s, p) => s + Math.abs(p.positionValue), 0);
  const leverageConcentrationPct = grossExposureUsd > 0 ? highLevNotional / grossExposureUsd * 100 : 0;
  const liquidationDistances = positions.map((p) => p.liquidationDistancePct).filter((v): v is number => v != null && Number.isFinite(v));
  const nearestLiquidationPct = liquidationDistances.length ? Math.min(...liquidationDistances) : null;
  const clusters = clustersFor(positions, input.correlations);
  const correlatedExposureUsd = clusters.reduce((s, c) => s + c.exposureUsd, 0);
  const correlatedExposurePct = grossExposureUsd > 0 ? Math.min(100, correlatedExposureUsd / grossExposureUsd * 100) : 0;
  const proposedRiskUsd = input.proposed && input.proposed.entry > 0 ? input.proposed.sizeUsd * Math.abs(input.proposed.entry - input.proposed.stop) / input.proposed.entry : 0;
  const existingHeatProxy = positions.filter((p) => p.symbol !== input.proposed?.symbol || p.entryPrice !== input.proposed?.entry).reduce((s, p) => s + Math.abs(p.positionValue) / Math.max(1, p.leverage) * 0.015, 0);
  const portfolioHeatPct = input.equity > 0 ? (existingHeatProxy + proposedRiskUsd) / input.equity * 100 : 0;
  const liqRisk = nearestLiquidationPct == null ? 0 : clamp((15 - nearestLiquidationPct) * 6.5);
  const riskScore = Math.round(clamp(largestPositionPct * 1.15 + correlatedExposurePct * 0.28 + leverageConcentrationPct * 0.2 + marginUtilizationPct * 0.22 + portfolioHeatPct * 5 + liqRisk * 0.22));
  const warnings: string[] = [];
  if (largestPositionPct > 30) warnings.push(`Largest position is ${largestPositionPct.toFixed(1)}% of equity.`);
  if (correlatedExposurePct > 45) warnings.push(`${correlatedExposurePct.toFixed(0)}% of gross exposure sits inside same-direction correlation clusters.`);
  if (leverageConcentrationPct > 35) warnings.push(`${leverageConcentrationPct.toFixed(0)}% of gross exposure uses 5x+ leverage.`);
  if (nearestLiquidationPct != null && nearestLiquidationPct < 12) warnings.push(`Nearest liquidation is only ${nearestLiquidationPct.toFixed(1)}% from mark.`);
  if (portfolioHeatPct > 5) warnings.push(`Projected portfolio heat reaches ${portfolioHeatPct.toFixed(2)}% of equity.`);
  if (!warnings.length) warnings.push("No major portfolio pressure boundary is currently breached.");
  return { grossExposureUsd, netExposureUsd, grossExposurePct, marginUtilizationPct, largestPositionPct, leverageConcentrationPct, nearestLiquidationPct, correlatedExposurePct, portfolioHeatPct, riskScore, clusters, positions, warnings };
}

export function simulatePortfolioImpact(base: LivePortfolioRisk, projected: LivePortfolioRisk) {
  return {
    riskDelta: projected.riskScore - base.riskScore,
    grossDeltaUsd: projected.grossExposureUsd - base.grossExposureUsd,
    heatDeltaPct: projected.portfolioHeatPct - base.portfolioHeatPct,
    correlationDeltaPct: projected.correlatedExposurePct - base.correlatedExposurePct,
    largestPositionDeltaPct: projected.largestPositionPct - base.largestPositionPct,
  };
}
