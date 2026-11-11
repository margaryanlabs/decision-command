/** Bounded, read-only research evidence. A local hash is not independent attestation. */
import type { Candle } from "@/data/market/market-intelligence";
import { validateStrategies, validateValidationCandles, type ValidationReport,
 type ValidationFundingInput } from "./veto-charts-v113-validation.ts";
import { buildVetoProofDesk } from "./veto-proof-desk.ts";
import {
  CHARTS_STRATEGY_REGISTRY_VERSION,
  DONCHIAN_RESEARCH_SPEC,
  V113_ENGINE_VERSION,
  canResearchDonchian,
} from "./veto-charts-strategy-registry.ts";

export type StrategyDatasetReceipt = Readonly<{
  source: "HYPERLIQUID_PUBLIC_INFO" | "SYNTHETIC_UNIT_TEST";
  symbol: string;
  interval: "1h" | "4h";
  asOf: number;
  bars: number;
  firstAt: number;
  lastAt: number;
  sha256: string;
  timestampAttestation: "NONE";
}>;
export async function createStrategyDatasetReceipt(
  bars: readonly Candle[],
  input: {
    source: StrategyDatasetReceipt["source"];
    symbol: string;
    interval: "1h" | "4h";
    asOf: number;
  },
): Promise<StrategyDatasetReceipt> {
  const checked = validateValidationCandles(
    bars,
    input.interval === "1h" ? 3_600_000 : 14_400_000,
    input.asOf,
  );
  if (
    !checked.valid ||
    !checked.closed.length ||
    !["HYPERLIQUID_PUBLIC_INFO", "SYNTHETIC_UNIT_TEST"].includes(input.source)
  )
    throw new Error("INVALID_DATASET_RECEIPT");
  const closed = checked.closed;
  const payload = JSON.stringify([
    input.source,
    input.symbol,
    input.interval,
    input.asOf,
    closed.map((c) => [
      c.openTime,
      c.closeTime,
      c.open,
      c.high,
      c.low,
      c.close,
      c.volume,
      c.trades,
    ]),
  ]);
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(payload));
  const sha256 = Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
  return Object.freeze({
    ...input,
    bars: closed.length,
    firstAt: closed[0]!.openTime,
    lastAt: closed.at(-1)!.closeTime,
    sha256,
    timestampAttestation: "NONE",
  });
}
export type StrategyResearchPassport = {
  version: "charts-strategy-passport/1.1";
  registryVersion: typeof CHARTS_STRATEGY_REGISTRY_VERSION;
  strategyId: "DONCHIAN_20";
  strategyVersion: string;
  state: "WITHHELD" | "HISTORICAL_DESCRIPTIVE";
  reason: string;
  dataset: StrategyDatasetReceipt;
  spec: typeof DONCHIAN_RESEARCH_SPEC;
  assumptions: {
    engineVersion: typeof V113_ENGINE_VERSION;
    costs: Readonly<ValidationReport["costs"]>;
    fundingMethod: ValidationReport["fundingMethod"];
    fundingRateCount: number;
    usesRealFunding: false;
  };
  researchStage: "HISTORICAL_TEST";
  independentlyRegisteredAt: null;
  testedCandidateCount: number;
  inventoriedPr754Candidates: 9;
  multipleTestingCorrection: "NOT_APPLIED";
  independentOos: "MISSING";
  parameterRobustness: "NOT_TESTED";
  forwardPaper: "NOT_CONNECTED";
  results: null | {
    closedTrades: number;
    netUsd: number;
    expectancyUsd: number | null;
    profitFactor: number | null;
    worstFoldPct: number;
    maxBarCloseDrawdownPct: number;
    meanDeltaVsBuyHoldPp: number;
    betterThanControlFolds: number;
    folds: {
      index: number;
      startAt: number;
      endAt: number;
      returnPct: number;
      trades: number;
      halted: boolean;
    }[];
    feesUsd: number;
    slippageUsd: number;
    estimatedFundingUsd: number;
  };
  blockers: string[];
  forwardPaperPlan: {
    state: "BLOCKED";
    target: "EXISTING_CHARTS_PAPER_WORKER";
    workerStrategy: null;
    balance: "SEPARATE_NEW_EXPERIMENT_REQUIRED";
    canStart: false;
  };
  authorizesTrade: false;
};
export async function buildStrategyResearchPassport(
  report: ValidationReport,
  dataset: StrategyDatasetReceipt,
  evidence?: {candles: readonly Candle[]; funding?: ValidationFundingInput},
): Promise<StrategyResearchPassport> {
  dataset=Object.freeze({...dataset});
  const base = {
    version: "charts-strategy-passport/1.1" as const,
    registryVersion: CHARTS_STRATEGY_REGISTRY_VERSION,
    strategyId: "DONCHIAN_20" as const,
    strategyVersion: DONCHIAN_RESEARCH_SPEC.version,
    dataset,
    spec: DONCHIAN_RESEARCH_SPEC,
    assumptions: {
      engineVersion: V113_ENGINE_VERSION,
      costs: Object.freeze({ ...report.costs }),
      fundingMethod: report.fundingMethod,
      fundingRateCount: report.fundingRateCount,
      usesRealFunding: false as const,
    },
    researchStage: "HISTORICAL_TEST" as const,
    independentlyRegisteredAt: null,
    testedCandidateCount: report.testedCandidateCount,
    inventoriedPr754Candidates: 9 as const,
    multipleTestingCorrection: "NOT_APPLIED" as const,
    independentOos: "MISSING" as const,
    parameterRobustness: "NOT_TESTED" as const,
    forwardPaper: "NOT_CONNECTED" as const,
    forwardPaperPlan: {
      state: "BLOCKED" as const,
      target: "EXISTING_CHARTS_PAPER_WORKER" as const,
      workerStrategy: null,
      balance: "SEPARATE_NEW_EXPERIMENT_REQUIRED" as const,
      canStart: false as const,
    },
    authorizesTrade: false as const,
  };
  const withhold = (reason: string): StrategyResearchPassport => ({
    ...base,
    state: "WITHHELD",
    reason,
    results: null,
    blockers: [reason],
  });
  if (
    report.status !== "RESEARCH_ONLY" ||
    report.engineVersion !== V113_ENGINE_VERSION ||
    report.strategyVersions.DONCHIAN_20 !== DONCHIAN_RESEARCH_SPEC.version ||
    report.testedCandidateCount !== 4 ||
    report.multipleTestingCorrection !== "NOT_APPLIED"
  )
    return withhold("MISSING_OR_INCOMPATIBLE_RESEARCH");
  const src = report.source;
  if (
    !canResearchDonchian(src.symbol, src.interval) ||
    dataset.source !== "HYPERLIQUID_PUBLIC_INFO" ||
    !/^[a-f0-9]{64}$/.test(dataset.sha256) ||
    dataset.timestampAttestation !== "NONE" ||
    src.symbol !== dataset.symbol ||
    src.interval !== dataset.interval ||
    src.asOf !== dataset.asOf ||
    src.bars !== dataset.bars ||
    src.firstAt !== dataset.firstAt ||
    src.lastAt !== dataset.lastAt
  )
    return withhold("DATASET_IDENTITY_MISMATCH_OR_SYNTHETIC");
  // A plausible SHA and mutually consistent aggregates alone cannot establish
  // that the result came from those candles. Re-hash AND re-run the existing
  // engine against a bounded input snapshot, including the actual funding input.
  if(!evidence||!Array.isArray(evidence.candles)||evidence.candles.length>500)
    return withhold("SOURCE_RECOMPUTATION_REQUIRED");
  try {
    const candles=evidence.candles.map(c=>({...c}));
    const funding:ValidationFundingInput=evidence.funding?.mode==="OBSERVED_RATES"?
      {mode:"OBSERVED_RATES",rates:evidence.funding.rates.map(r=>({...r}))}:{mode:"ASSUMED"};
    const verified=await createStrategyDatasetReceipt(candles,{
      source:dataset.source,symbol:dataset.symbol,interval:dataset.interval,asOf:dataset.asOf,
    });
    if(verified.sha256!==dataset.sha256)return withhold("DATASET_HASH_MISMATCH");
    const calculated=validateStrategies(candles,{symbol:dataset.symbol,interval:dataset.interval,
      asOf:dataset.asOf,costs:{...report.costs},funding,includeDonchian:true});
    if(JSON.stringify(calculated)!==JSON.stringify(report))return withhold("REPORT_RECOMPUTATION_MISMATCH");
    report=calculated;
  }catch{return withhold("SOURCE_RECOMPUTATION_FAILED");}
  const proof = buildVetoProofDesk(report),
    row = report.results.find((r) => r.strategy === "DONCHIAN_20");
  const relative = proof.entries.find((r) => r.strategy === "DONCHIAN_20");
  if (
    proof.state !== "HISTORICAL_DESCRIPTIVE" ||
    !row ||
    !relative ||
    !Number.isSafeInteger(row.closedTrades) ||
    row.closedTrades < 0 ||
    row.closedTrades !== row.trades.length ||
    row.closedTrades !== row.folds.reduce((s, f) => s + f.trades, 0) ||
    ![
      row.sumNetUsd,
      row.worstFoldPct,
      row.maxDrawdownPct,
      row.feesUsd,
      row.slippageUsd,
      row.estimatedFundingUsd,
      relative.meanDeltaVsControlPp,
    ].every(Number.isFinite) ||
    row.feesUsd < 0 ||
    row.slippageUsd < 0 ||
    row.maxDrawdownPct < 0 ||
    (row.profitFactor !== null && (!Number.isFinite(row.profitFactor) || row.profitFactor < 0))
  )
    return withhold("INVALID_MATCHED_RESULTS");
  const near = (a: number, b: number) => Math.abs(a - b) <= 1e-6;
  const sum = (key: "netUsd" | "feesUsd" | "slippageUsd" | "estimatedFundingUsd") =>
    row.trades.reduce((total, t) => total + t[key], 0);
  if (
    row.trades.some(
      (t) =>
        t.strategy !== "DONCHIAN_20" ||
        ![t.netUsd, t.feesUsd, t.slippageUsd, t.estimatedFundingUsd].every(Number.isFinite),
    ) ||
    !near(row.sumNetUsd, sum("netUsd")) ||
    !near(row.feesUsd, sum("feesUsd")) ||
    !near(row.slippageUsd, sum("slippageUsd")) ||
    !near(row.estimatedFundingUsd, sum("estimatedFundingUsd")) ||
    row.folds.some(
      (f) =>
        !near(
          f.endEquity - f.startEquity,
          row.trades.filter((t) => t.fold === f.index).reduce((total, t) => total + t.netUsd, 0),
        ),
    )
  )
    return withhold("INCONSISTENT_TRADE_AGGREGATES");
  const blockers = [
    "NO_INDEPENDENT_PREREGISTRATION",
    "NO_INDEPENDENT_OOS",
    "MULTIPLE_TESTING_UNCORRECTED",
    "PARAMETER_ROBUSTNESS_NOT_TESTED",
    "UNCERTAINTY_NOT_ESTIMATED",
    "NO_FORWARD_PAPER",
    "SERVER_ADAPTER_AND_RISK_REVIEW_REQUIRED",
  ];
  if (row.closedTrades < report.minTradesToConsider) blockers.unshift("INSUFFICIENT_TRADE_SAMPLE");
  if (row.sumNetUsd <= 0) blockers.unshift("NON_POSITIVE_NET_RESULT");
  if (relative.meanDeltaVsControlPp <= 0) blockers.unshift("NO_BUY_HOLD_ADVANTAGE");
  return {
    ...base,
    state: "HISTORICAL_DESCRIPTIVE",
    reason: "EXPLORATORY_HISTORY_NOT_QUALIFICATION",
    blockers,
    results: {
      closedTrades: row.closedTrades,
      netUsd: row.sumNetUsd,
      expectancyUsd: row.closedTrades ? row.sumNetUsd / row.closedTrades : null,
      profitFactor: row.profitFactor,
      worstFoldPct: row.worstFoldPct,
      maxBarCloseDrawdownPct: row.maxDrawdownPct,
      meanDeltaVsBuyHoldPp: relative.meanDeltaVsControlPp,
      betterThanControlFolds: relative.betterThanControlFolds,
      folds: row.folds.map(({ index, startAt, endAt, returnPct, trades, halted }) => ({
        index,
        startAt,
        endAt,
        returnPct,
        trades,
        halted,
      })),
      feesUsd: row.feesUsd,
      slippageUsd: row.slippageUsd,
      estimatedFundingUsd: row.estimatedFundingUsd,
    },
  };
}
/** This slice cannot advance evidence states. Durable lifecycle belongs to the
 * existing research trial / server governance, never to a browser score. */
export function reviewStrategyResearchPromotion(
  passport: StrategyResearchPassport,
  target: "OOS_VALIDATED" | "SHADOW" | "FORWARD_PAPER" | "QUALIFIED",
) {
  return {
    target,
    allowed: false as const,
    reasons: passport.blockers.length ? [...passport.blockers] : ["SERVER_GOVERNANCE_REQUIRED"],
    authorizesTrade: false as const,
  };
}
