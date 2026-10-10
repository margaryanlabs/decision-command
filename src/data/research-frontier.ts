/**
 * Financial Frontier public publication snapshot.
 * Editorially transcribed from docs/research/FINANCIAL_FRONTIER_MISSION_P04_2026-10-10.md
 * and docs/research/FINANCIAL_FRONTIER_E1_2026-10-10.md.
 *
 * IMPORTANT: not a live database; never advertise it as one.
 * The P04 session did not archive source CSV bytes / Python mission output.
 * None of these findings establish alpha, novelty or independent replication.
 */
export type FrontierAsset = "BTCUSDT" | "ETHUSDT" | "SOLUSDT";

export interface FrontierObservation {
  symbol: FrontierAsset;
  baselineBrier: number;
  extendedBrier: number;
  delta: number;
  descriptiveCi: readonly [number, number];
  positiveTestEvents: number;
  testObservations: number;
}

export const FRONTIER_PUBLICATION = {
  publishedOn: "2026-10-10",
  title: "Financial Frontier / Project Zero",
  researchVersion: "v0.4 — draft research",
  paperId: "FF-P04-20261010",
  evidenceStatus: "EXPLORATORY_NOT_INDEPENDENTLY_REPLICATED",
  evidenceAuthority: "RESEARCH_ONLY",
  productionAdmission: "BLOCKED",
  discoveredPrinciples: 0,
  completedMarketResearchReports: 2,
  persistentAutonomousResearch: false,
  liveDataFeedOnThisPage: false,
  sourceType: "Binance USD-M closed 15-minute OHLCV with aggregate taker-buy volume",
  sourceInterval: "15m",
  sourceWindowUtc: {
    from: "2026-09-29T23:30:00Z",
    to: "2026-10-10T09:30:00Z",
  },
  acquisition: "Read-only Binance connector, 1,000 continuous closed bars per asset; historical L2 NOT available",
  testMethod: "Frozen E1a-inspired logistic baseline/extended, per-asset chronological train/buffer/purge/test, descriptive 8-bar block bootstrap",
  samplePerAsset: {
    train: 579,
    buffer: 193,
    purge: 1,
    test: 193,
  },
  // Rounded display figures, not full-fidelity raw experiment artifacts.
  observations: [
    { symbol: "BTCUSDT", baselineBrier: 0.105863, extendedBrier: 0.108156, delta: +0.002294, descriptiveCi: [-0.000397, +0.005735], positiveTestEvents: 24, testObservations: 193 },
    { symbol: "ETHUSDT", baselineBrier: 0.108675, extendedBrier: 0.107540, delta: -0.001135, descriptiveCi: [-0.003534, +0.000668], positiveTestEvents: 24, testObservations: 193 },
    { symbol: "SOLUSDT", baselineBrier: 0.092744, extendedBrier: 0.092561, delta: -0.000184, descriptiveCi: [-0.001120, +0.000756], positiveTestEvents: 20, testObservations: 193 },
  ] as const satisfies readonly FrontierObservation[],
  priorPilot: {
    id: "FF-E1A-20261010",
    testObservations: 870,
    baselineBrier: 0.107451,
    extendedBrier: 0.107225,
    brierDelta: -0.000226,
    descriptiveCi: [-0.001254, +0.000973] as const,
    caution: "Earlier exploratory pilot; confidence interval includes zero. Not independent of P04.",
  },
  experiments: [
    {
      id: "FF-E1-L2-20261010",
      status: "AWAITING_SEQUENCE_COMPLETE_HISTORICAL_L2",
      subjectEn: "Structural order-book resilience",
      subjectRu: "Структурная устойчивость стакана",
      descriptionEn: "Does past depth recovery time contain information about future adverse price events?",
      descriptionRu: "Помогает ли история восстановления глубины стакана предсказывать неблагоприятные ценовые события?",
      constraintEn: "Historical sequence-complete L2 and independent outcome testing are not yet established.",
      constraintRu: "Нет подтверждённого полного исторического L2 и независимого теста исходов.",
    },
    {
      id: "FF-E1A-20261010",
      status: "EXPLORATORY_INCONCLUSIVE",
      subjectEn: "Aggressive-flow proxy",
      subjectRu: "Приближённый анализ агрессивного потока",
      descriptionEn: "Can aggregate taker-buy volume improve short-horizon risk forecasts over volatility baselines?",
      descriptionRu: "Может ли агрегированный поток агрессивных покупок улучшить краткосрочный прогноз риска относительно базовой модели волатильности?",
      constraintEn: "Observed Brier deltas are small, mixed across assets and not statistically defensible.",
      constraintRu: "Изменения ошибки малы, неоднозначны между активами и статистически неубедительны.",
    },
  ],
} as const;

export function frontierIntervalIncludesZero(interval: readonly [number, number]): boolean {
  return interval[0] <= 0 && interval[1] >= 0;
}

export function frontierBrierDeltaLabel(delta: number): string {
  return `${delta > 0 ? "+" : delta < 0 ? "−" : ""}${Math.abs(delta).toFixed(6)}`;
}

export function frontierAllInconclusive(): boolean {
  return FRONTIER_PUBLICATION.observations.every(
    (observation) => frontierIntervalIncludesZero(observation.descriptiveCi),
  );
}
