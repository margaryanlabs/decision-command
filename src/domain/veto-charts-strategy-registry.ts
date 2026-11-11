/** Charts research catalogue. Describes evidence; grants no execution authority.
 * Institutional StrategySpec / MetaController remain in the Python data plane.
 */
export const CHARTS_STRATEGY_REGISTRY_VERSION = "charts-strategy-registry/1.0" as const;
export const V113_ENGINE_VERSION = "charts-historical-v113/1.1" as const;
export const PR754_COMMIT = "4504646bd10580cea21e713785981007f76d937a" as const;
export const DEFAULT_VALIDATION_IDS = Object.freeze([
  "MOMENTUM_PROXY",
  "REVERSION_PROXY",
  "BREAKOUT_PROXY",
  "BUY_HOLD",
] as const);
export type HistoricalStrategyId = (typeof DEFAULT_VALIDATION_IDS)[number] | "DONCHIAN_20";
export const HISTORICAL_STRATEGY_VERSIONS: Readonly<Record<HistoricalStrategyId, string>> =
  Object.freeze({
    MOMENTUM_PROXY: "v113-momentum/1.0",
    REVERSION_PROXY: "v113-reversion/1.0",
    BREAKOUT_PROXY: "v113-breakout/1.0",
    BUY_HOLD: "v113-buy-hold/1.0",
    DONCHIAN_20: "pr754-donchian20-long-v113/1.0",
  });
export const HISTORICAL_STRATEGY_LABELS: Readonly<Record<HistoricalStrategyId, string>> =
  Object.freeze({
    MOMENTUM_PROXY: "Trend · SMA 5/20",
    REVERSION_PROXY: "Mean Reversion · Z-score",
    BREAKOUT_PROXY: "Breakout · диапазон 20",
    BUY_HOLD: "Контроль · удержание",
    DONCHIAN_20: "Donchian 20 · Long/Flat · 1h",
  });
export const V113_RESEARCH_POLICY = Object.freeze({
  version: "v113-long-flat-risk/1.0",
  initialEquityUsd: 1000,
  allocationPct: 45,
  stopPct: 2.2,
  targetPct: 4.4,
  dailyLossHaltPct: 3,
  drawdownHaltPct: 8,
  execution: "NEXT_BAR_OPEN_STOP_FIRST" as const,
  drawdownMeasurement: "BAR_CLOSE_EQUITY" as const,
  funding: "ASSUMPTION_OR_OBSERVED_RATE_ESTIMATE" as const,
});
const upstream = Object.freeze({
  repository: "margaryanlabs/decision-command",
  commit: PR754_COMMIT,
  file: "src/lib/paper/strategies.ts",
  pr: 754,
});
const sourceOnly = [
  ["SWING_BREAKOUT", "Structure Break / BOS"],
  ["EMA_TREND", "EMA 9/21 Trend Rider"],
  ["MACD_MOMENTUM", "MACD + ADX"],
  ["ADX_TREND", "Directional ADX"],
  ["BOLLINGER_REVERSION", "Bollinger Mean Reversion"],
  ["RSI2_PULLBACK", "RSI(2) Pullback"],
  ["VOLATILITY_SQUEEZE", "Volatility Squeeze"],
  ["AUTO_REGIME", "AUTO_REGIME"],
] as const;
export const DONCHIAN_RESEARCH_SPEC = Object.freeze({
  id: "DONCHIAN_20" as const,
  title: "Donchian 20",
  source: upstream,
  version: HISTORICAL_STRATEGY_VERSIONS.DONCHIAN_20,
  ideaAt: null,
  independentlyRegisteredAt: null,
  implementation: "src/domain/veto-charts-donchian-research.ts",
  markets: Object.freeze(["BTC", "ETH"] as const),
  timeframe: "1h" as const,
  parameters: Object.freeze({
    channelBars: 20,
    confirmationCloses: 2,
    historyBars: 120,
    minimumBars: 85,
    emaFast: 21,
    emaSlow: 55,
    adxPeriod: 14,
    minimumAdx: 23,
    minimumAtrPct: 0.06,
    maximumAtrPct: 8,
    highVolAtrPct: 5,
    highVolStdPct: 5,
  }),
  entryRules:
    "Two closed prices above the prior 20-bar high (excluding both confirmation bars); EMA21>EMA55, ADX14>=23; original volatility veto.",
  exitRules:
    "V113: 2.2% stop, 4.4% target, fold flush, daily/drawdown halt. Stop-first; adverse stop gaps; risk exit at next open.",
  riskPolicy: V113_RESEARCH_POLICY,
  costModel:
    "Selected V113 fees/slippage per side; funding assumption or observed-rate estimate; no oracle settlement, queue or market impact.",
  adaptations: Object.freeze([
    "LONG_FLAT_ONLY",
    "V113_EXITS_NOT_PR754_ATR_PARTIALS",
    "V113_ALLOCATION_NOT_PR754_RISK_SIZING",
    "NO_CLIENT_LIVE_ENGINE",
  ] as const),
  researchStatus: "HISTORICAL_ONLY" as const,
  backtestStatus: "RUN_REQUIRED_PER_DATASET" as const,
  forwardPaperStatus: "NOT_CONNECTED" as const,
  rejectionReason: "NO_PREREGISTERED_OOS_OR_FORWARD_EVIDENCE" as const,
  evidenceLinks: Object.freeze(["docs/charts-release/STRATEGY_REGISTRY_20261111.md"]),
  authorizesTrade: false as const,
});
/** The other eight implementations are inventoried, not imported or certified. */
export const CHARTS_RESEARCH_STRATEGIES = Object.freeze([
  DONCHIAN_RESEARCH_SPEC,
  ...sourceOnly.map(([id, title]) =>
    Object.freeze({
      id,
      title,
      source: upstream,
      version: null,
      implementation: null,
      ideaAt: null,
      independentlyRegisteredAt: null,
      markets: null,
      timeframe: null,
      entryRules: null,
      exitRules: null,
      riskPolicy: null,
      costModel: null,
      researchStatus: "SOURCE_ONLY" as const,
      backtestStatus: "NOT_INTEGRATED" as const,
      forwardPaperStatus: "NOT_CONNECTED" as const,
      rejectionReason: "ADAPTER_AND_EVIDENCE_REVIEW_REQUIRED" as const,
      authorizesTrade: false as const,
    }),
  ),
]);
export function canResearchDonchian(symbol: string, interval: string): boolean {
  return (symbol === "BTC" || symbol === "ETH") && interval === "1h";
}
