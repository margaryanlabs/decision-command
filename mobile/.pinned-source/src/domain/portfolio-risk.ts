import type { DecisionDraft, Position, TradeSide } from "@/domain/trading";

export type CorrelationMap = Record<string, Record<string, number>>;

export type ExposureBucket = {
  label: string;
  notionalUsd: number;
  sharePct: number;
};

export type PortfolioRiskReport = {
  grossExposureUsd: number;
  netExposureUsd: number;
  grossExposurePct: number;
  portfolioHeatPct: number;
  largestPositionPct: number;
  averageLeverage: number;
  correlatedExposurePct: number;
  concentrationScore: number;
  correlationScore: number;
  leverageScore: number;
  heatScore: number;
  portfolioRiskScore: number;
  topCorrelatedSymbols: string[];
  exposures: ExposureBucket[];
  warnings: string[];
};

function signedNotional(side: TradeSide, sizeUsd: number) {
  return side === "LONG" ? sizeUsd : -sizeUsd;
}

export function analyzePortfolioRisk(
  positions: Position[],
  equity: number,
  correlations: CorrelationMap,
  proposed?: DecisionDraft,
): PortfolioRiskReport {
  const effectivePositions = proposed
    ? [
        ...positions,
        {
          id: "proposed",
          symbol: proposed.symbol,
          side: proposed.side,
          sizeUsd: proposed.sizeUsd,
          entry: proposed.entry,
          mark: proposed.entry,
          leverage: proposed.leverage,
          stop: proposed.stop,
          target: proposed.target,
          pnlUsd: 0,
          pnlPct: 0,
          decisionScore: 0,
        } satisfies Position,
      ]
    : positions;

  const grossExposureUsd = effectivePositions.reduce((sum, p) => sum + p.sizeUsd, 0);
  const netExposureUsd = effectivePositions.reduce((sum, p) => sum + signedNotional(p.side, p.sizeUsd), 0);
  const grossExposurePct = equity > 0 ? (grossExposureUsd / equity) * 100 : 0;
  const largest = effectivePositions.reduce((max, p) => Math.max(max, p.sizeUsd), 0);
  const largestPositionPct = equity > 0 ? (largest / equity) * 100 : 0;
  const averageLeverage = effectivePositions.length
    ? effectivePositions.reduce((sum, p) => sum + p.leverage, 0) / effectivePositions.length
    : 0;

  const riskAtStops = effectivePositions.reduce((sum, p) => {
    const stopDistance = p.entry > 0 ? Math.abs(p.entry - p.stop) / p.entry : 0;
    return sum + p.sizeUsd * stopDistance;
  }, 0);
  const portfolioHeatPct = equity > 0 ? (riskAtStops / equity) * 100 : 0;

  let correlatedNotional = 0;
  const correlatedSymbols = new Set<string>();
  for (let i = 0; i < effectivePositions.length; i += 1) {
    for (let j = i + 1; j < effectivePositions.length; j += 1) {
      const a = effectivePositions[i]!;
      const b = effectivePositions[j]!;
      const corr = correlations[a.symbol]?.[b.symbol] ?? correlations[b.symbol]?.[a.symbol] ?? 0;
      const sameDirection = a.side === b.side;
      if (corr >= 0.65 && sameDirection) {
        correlatedNotional += Math.min(a.sizeUsd, b.sizeUsd) * corr;
        correlatedSymbols.add(a.symbol);
        correlatedSymbols.add(b.symbol);
      }
    }
  }

  const correlatedExposurePct = grossExposureUsd > 0 ? Math.min(100, (correlatedNotional / grossExposureUsd) * 100) : 0;
  const concentrationScore = Math.min(100, largestPositionPct * 2.2 + Math.max(0, grossExposurePct - 75) * 0.35);
  const correlationScore = Math.min(100, correlatedExposurePct * 1.45);
  const leverageScore = Math.min(100, Math.max(0, averageLeverage - 1) * 18);
  const heatScore = Math.min(100, portfolioHeatPct * 18);
  const portfolioRiskScore = Math.round(
    concentrationScore * 0.3 + correlationScore * 0.3 + leverageScore * 0.16 + heatScore * 0.24,
  );

  const bySymbol = new Map<string, number>();
  for (const position of effectivePositions) {
    bySymbol.set(position.symbol, (bySymbol.get(position.symbol) ?? 0) + position.sizeUsd);
  }
  const exposures = [...bySymbol.entries()]
    .map(([label, notionalUsd]) => ({
      label,
      notionalUsd,
      sharePct: grossExposureUsd > 0 ? (notionalUsd / grossExposureUsd) * 100 : 0,
    }))
    .sort((a, b) => b.notionalUsd - a.notionalUsd);

  const warnings: string[] = [];
  if (largestPositionPct > 25) warnings.push(`Largest position consumes ${largestPositionPct.toFixed(1)}% of equity.`);
  if (portfolioHeatPct > 4) warnings.push(`Risk at stops is ${portfolioHeatPct.toFixed(1)}% of equity.`);
  if (correlatedExposurePct > 30) warnings.push(`${correlatedExposurePct.toFixed(0)}% of gross exposure is tied to strongly correlated positions.`);
  if (averageLeverage > 5) warnings.push(`Average leverage is ${averageLeverage.toFixed(1)}x across open risk.`);
  if (warnings.length === 0) warnings.push("No portfolio-level concentration or correlation violation detected.");

  return {
    grossExposureUsd,
    netExposureUsd,
    grossExposurePct,
    portfolioHeatPct,
    largestPositionPct,
    averageLeverage,
    correlatedExposurePct,
    concentrationScore,
    correlationScore,
    leverageScore,
    heatScore,
    portfolioRiskScore,
    topCorrelatedSymbols: [...correlatedSymbols],
    exposures,
    warnings,
  };
}
