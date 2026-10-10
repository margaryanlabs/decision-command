/**
 * VETO Alpha Factory — bounded parameter-grid research V0.4.
 *
 * Grid points are PREDECLARED, not AI-discovered strategies or scientific
 * discoveries. Candidate screening reads DEVELOPMENT only. Validation is
 * scored only after shortlist selection; final 20% sealed holdout is never
 * touched. Multiple-testing and selection bias remain unresolved.
 *
 * No external data, arbitrary generated code, capital or trading authority.
 */
import { scoreResearchWindow, type Candle, type Family, type StrategySpec } from "./alpha-factory.ts";

export const EVOLUTION_PROTOCOL = "alpha-factory-grid-development-selection-v0.4";
const FAST = [4, 6, 8, 10, 12, 15, 18, 21] as const;
const SLOW = [24, 30, 36, 48, 60, 72, 96] as const;
const BREAKOUT = [8, 10, 12, 16, 20, 24, 28, 32, 36, 42, 48, 56, 64, 72, 84, 96] as const;
const REVERT = [12, 16, 20, 24, 28, 32, 36, 40, 48, 56, 64, 72, 84, 96] as const;
const THRESHOLDS = [1, 1.25, 1.5, 1.75, 2, 2.5] as const;
const MAX_SHORTLIST = 6;

export const PARAMETER_GRID: readonly StrategySpec[] = Object.freeze([
  ...FAST.flatMap((fast) => SLOW.filter((slow) => slow > fast + 2).map((slow) => ({
    id: "GRID-TREND-" + fast + "-" + slow, family: "TREND" as const, fast, slow,
  }))),
  ...BREAKOUT.map((window) => ({
    id: "GRID-BREAK-" + window, family: "BREAKOUT" as const, window,
  })),
  ...REVERT.flatMap((window) => THRESHOLDS.map((threshold) => ({
    id: "GRID-REVERT-" + window + "-" + String(threshold).replace(".", "p"),
    family: "MEAN_REVERSION" as const, window, threshold,
  }))),
]);

type WindowResult = ReturnType<typeof scoreResearchWindow>;
export interface GridCandidate {
  spec: StrategySpec;
  developmentReturnPct: number;
  developmentDrawdownPct: number;
  developmentEntries: number;
  developmentTurnover: number;
  developmentRankScore: number;
  eligibleForShortlist: boolean;
}
export interface EvolvedShortlistItem extends GridCandidate {
  validationReturnPct: number;
  validationDrawdownPct: number;
  validationEntries: number;
  validationTurnover: number;
  developmentPositiveValidationNegative: boolean;
  status: "EXPLORATORY_ONLY_NO_ADMISSION";
}
export interface GridEvolution {
  protocol: typeof EVOLUTION_PROTOCOL;
  authority: "RESEARCH_ONLY";
  candidateCount: number;
  eligibleDevelopmentCount: number;
  selectedCount: number;
  dataRows: number;
  screenedOnlyOn: "DEVELOPMENT";
  validationUse: "DESCRIPTIVE_REPORT_AFTER_SELECTION";
  holdoutUse: "UNOPENED";
  split: {
    startIndex: number;
    developmentEndExclusive: number;
    validationEndExclusive: number;
    sealedHoldoutBars: number;
  };
  feesBps: number;
  topDevelopmentCandidates: GridCandidate[];
  shortlisted: EvolvedShortlistItem[];
  assessment: "EXPLORATORY_GRID_SEARCH_NOT_CONFIRMED_ALPHA";
  scientificWarnings: string[];
}
function summary(s: WindowResult) {
  // A transparent, descriptive development-screening heuristic.
  // NOT a statistically justified utility or portfolio optimising function.
  return s.returnPct - 0.8 * s.maxDrawdownPct - 0.03 * s.turnover;
}
function scoreSpec(spec: StrategySpec, bars: readonly Candle[], start: number, end: number, bps: number): GridCandidate {
  const s = scoreResearchWindow(bars, spec, start, end, bps);
  return {
    spec,
    developmentReturnPct: s.returnPct,
    developmentDrawdownPct: s.maxDrawdownPct,
    developmentEntries: s.entries,
    developmentTurnover: s.turnover,
    developmentRankScore: summary(s),
    eligibleForShortlist: s.entries >= 3 && s.maxDrawdownPct < 60,
  };
}
export function evaluateParameterGrid(bars: readonly Candle[], bps = 9): GridEvolution {
  if (bars.length < 500 || bars.length > 2000) {
    throw new Error("Strategy Evolution requires 500–2,000 historical candles; never truncate a research dataset silently.");
  }
  if (!Number.isFinite(bps) || bps < 0 || bps > 500) throw new Error("Invalid turnover cost");
  const devEnd = Math.floor(bars.length * 0.6);
  const valEnd = Math.floor(bars.length * 0.8);
  // Warmup begins within development and excludes the first 132 candles
  // so the entire largest lookback can form from the earlier data.
  const start = 132;
  if (devEnd - start < 160 || valEnd - devEnd < 100) throw new Error("Research windows too short");
  // Important: no validation or holdout candle is passed to the screening
  // evaluator. The original 156-model parameter grid is fixed ex ante.
  const developmentData = bars.slice(0, devEnd);
  const screened = PARAMETER_GRID.map((spec) => scoreSpec(spec, developmentData, start, devEnd, bps));
  screened.sort((a, b) => b.developmentRankScore - a.developmentRankScore ||
    a.spec.id.localeCompare(b.spec.id));
  const chosen: GridCandidate[] = [];
  const perFamily = new Map<Family, number>();
  for (const candidate of screened) {
    if (!candidate.eligibleForShortlist || chosen.length >= MAX_SHORTLIST) continue;
    const count = perFamily.get(candidate.spec.family) ?? 0;
    if (count >= 2) continue;
    chosen.push(candidate);
    perFamily.set(candidate.spec.family, count + 1);
  }
  // Validation is now accessed for the already chosen maximum six models.
  // It is NOT used for reselection or retuning.
  const shortlisted: EvolvedShortlistItem[] = chosen.map((candidate) => {
    const observed = scoreResearchWindow(bars, candidate.spec, devEnd, valEnd, bps);
    return {
      ...candidate,
      validationReturnPct: observed.returnPct,
      validationDrawdownPct: observed.maxDrawdownPct,
      validationEntries: observed.entries,
      validationTurnover: observed.turnover,
      developmentPositiveValidationNegative: candidate.developmentReturnPct > 0 && observed.returnPct < 0,
      status: "EXPLORATORY_ONLY_NO_ADMISSION",
    };
  });
  return {
    protocol: EVOLUTION_PROTOCOL,
    authority: "RESEARCH_ONLY",
    candidateCount: PARAMETER_GRID.length,
    eligibleDevelopmentCount: screened.filter((x) => x.eligibleForShortlist).length,
    selectedCount: shortlisted.length,
    dataRows: bars.length,
    screenedOnlyOn: "DEVELOPMENT",
    validationUse: "DESCRIPTIVE_REPORT_AFTER_SELECTION",
    holdoutUse: "UNOPENED",
    split: { startIndex: start, developmentEndExclusive: devEnd, validationEndExclusive: valEnd,
      sealedHoldoutBars: bars.length - valEnd },
    feesBps: bps,
    topDevelopmentCandidates: screened.slice(0, 12),
    shortlisted,
    assessment: "EXPLORATORY_GRID_SEARCH_NOT_CONFIRMED_ALPHA",
    scientificWarnings: [
      "156 fixed parameter variants are highly dependent; no 156 independent scientific tests are claimed.",
      "Development optimization incurs data-snooping and selection bias; no corrected p-value, Sharpe or profitability claim.",
      "Validation is scored AFTER development selection and is descriptive, not independent scientific replication.",
      "Repeated viewing, parameter changes or scrolling windows contaminate validation; keep holdout unscored.",
      "Close-to-close historical returns do not model actual fills, short borrow, impact, funding or capital capacity.",
      "Any future predictive score, even positive, carries NO admission or order-execution authority.",
    ],
  };
}
