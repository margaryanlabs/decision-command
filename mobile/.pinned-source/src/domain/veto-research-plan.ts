import {
  isScannerMarketIdentity,
  type VetoScanCandidate,
} from "./veto-opportunity-scanner.ts";
import {AUTO_CHART_INTERVALS} from "./auto-chart-analysis.ts";
import {
  explainVetoOpportunity,
  type VetoScanLanguage,
} from "./veto-opportunity-explanation.ts";
import {tradeRiskBudgetPreview} from "./veto-trade-risk-preview.ts";

/**
 * VETO research → risk review. Reuses the existing hypothetical Risk Budget.
 * Never executes, admits, authorizes or saves an order. Candidate status is
 * NOT a recommendation, live quote, model edge, or profit probability.
 */
export type VetoResearchRiskInputs = {
  /** Explicitly typed hypothetical entry, never inferred from a closed bar. */
  referenceEntry: number;
  /** User-chosen technical invalidation; NOT a verified venue stop order. */
  invalidation: number;
  accountEquityUsd: number;
  riskBudgetPct: number;
  /** The user's assumption, not an exchange-estimated fill. */
  estimatedRoundTripCostPct?: number;
  maxNotionalUsd?: number;
};
export type VetoResearchPlanState =
  | "BLOCKED_SOURCE" | "WAIT"
  | "NEEDS_RISK_INPUTS" | "INVALID_RISK_INPUTS"
  | "NEEDS_COST_ASSUMPTION" | "PLAN_REVIEW";
export type VetoResearchPlan = {
  state: VetoResearchPlanState;
  evidenceKey: string | null;
  source: {instrumentId: string;venue: VetoScanCandidate["venue"];
    timeframe: VetoScanCandidate["timeframe"];lastCloseTime: number | null;
    lastClose: number | null;asOf: number;fetchedAt: number};
  direction: VetoScanCandidate["direction"];
  headline: string;
  reasons: string[];
  nextStep: string;
  warning: string;
  risk: ReturnType<typeof tradeRiskBudgetPreview> | null;
  isLiveQuote: false;
  authorizesTrade: false;
  paperExecutionEnabled: false;
};
const numeric = (x: unknown): x is number =>
  typeof x==="number"&&Number.isFinite(x);
const copy = (ru: string,en: string,language: VetoScanLanguage) =>
  language==="ru"?ru:en;

/** Pure read-only plan evaluation. `now` must be supplied by the caller. */
export function reviewVetoResearchPlan(
  candidate: VetoScanCandidate,
  now: number,
  riskInputs?: VetoResearchRiskInputs,
  language: VetoScanLanguage = "ru",
): VetoResearchPlan {
  const note=explainVetoOpportunity(candidate,language);
  const evidence=candidate.evidence;
  const source={
    instrumentId:candidate.instrumentId,venue:candidate.venue,
    timeframe:candidate.timeframe,lastCloseTime:evidence.lastCloseTime,
    lastClose:evidence.lastClose,asOf:evidence.asOf,
    fetchedAt:evidence.sourceFetchedAt,
  };
  // A local research receipt (NOT a server signature or durable owner ID).
  // Different provider observations or filter results on the SAME candle must
  // not silently share the same key in a future Paper/Journal interface.
  const evidenceKey=evidence.lastCloseTime===null?null:
    JSON.stringify([
      "VETO_SCAN_EVIDENCE_V1",
      candidate.venue,candidate.instrumentId,candidate.timeframe,
      evidence.lastCloseTime,evidence.asOf,evidence.sourceFetchedAt,
      evidence.lastClose,evidence.recentHigh,evidence.recentLow,
      evidence.breakoutPct,evidence.breakdownPct,
      evidence.relativeVolume,evidence.atrPct,
      candidate.state,candidate.direction,candidate.reasons,
    ]);
  const base={
    source,evidenceKey,direction:candidate.direction,headline:note.headline,
    reasons:note.reasons,nextStep:note.nextStep,warning:note.caveat,
    risk:null,isLiveQuote:false as const,authorizesTrade:false as const,
    paperExecutionEnabled:false as const,
  };
  // This is a redundant read-side gate; the scanner's own adapters must
  // independently verify the source and protect public API ingress.
  const intervalMs=AUTO_CHART_INTERVALS[candidate.timeframe];
  const freshnessOk=Number.isSafeInteger(now)&&
    Number.isFinite(intervalMs)&&
    Number.isSafeInteger(evidence.asOf)&&
    Number.isSafeInteger(evidence.sourceFetchedAt)&&
    typeof evidence.lastCloseTime==="number"&&
    Number.isSafeInteger(evidence.lastCloseTime)&&
    evidence.asOf<=now&&
    evidence.sourceFetchedAt<=evidence.asOf&&
    evidence.lastCloseTime<=evidence.sourceFetchedAt&&
    now-evidence.lastCloseTime<=2*intervalMs+90_000&&
    now-evidence.sourceFetchedAt<=120_000&&
    evidence.sourceFetchedAt>=1_600_000_000_000&&
    numeric(evidence.lastClose)&&evidence.lastClose>0&&
    isScannerMarketIdentity(candidate.instrumentId,candidate.venue);
  // Do not rely on TypeScript enums to validate runtime API payloads.
  // A malformed direction must never silently enter the SHORT risk path.
  const knownState=candidate.state==="CANDIDATE"||
    candidate.state==="WAIT"||candidate.state==="UNAVAILABLE";
  const validDirection=candidate.state==="CANDIDATE"
    ? candidate.direction==="LONG_RESEARCH"||
      candidate.direction==="SHORT_RESEARCH"
    : candidate.direction===null;
  if(!freshnessOk||!knownState||!validDirection||candidate.state==="UNAVAILABLE"){
    return {...base,evidenceKey:null,direction:null,state:"BLOCKED_SOURCE",
      headline:copy("Достоверность исследования не подтверждена",
        "Research integrity is not verified",language),
      nextStep:copy("Обновите данные биржи и дождитесь закрытой свечи.",
        "Refresh exchange evidence and wait for a verified closed candle.",language)};
  }
  if(candidate.state==="WAIT" || candidate.direction===null)
    return {...base,state:"WAIT"};
  if(!riskInputs){
    return {...base,state:"NEEDS_RISK_INPUTS",
      nextStep:copy("Укажите предполагаемый вход, отмену сценария, капитал и допустимый риск.",
        "Enter a hypothetical entry, invalidation, equity and risk limit.",language)};
  }
  // Pure existing calculator. Invalid entry/stop orientation or dangerous
  // numbers cannot become a research plan.
  const preview=tradeRiskBudgetPreview({
    side:candidate.direction==="LONG_RESEARCH"?"LONG":"SHORT",
    entry:riskInputs.referenceEntry,
    stop:riskInputs.invalidation,
    accountEquityUsd:riskInputs.accountEquityUsd,
    riskBudgetPct:riskInputs.riskBudgetPct,
    ...(riskInputs.estimatedRoundTripCostPct===undefined?{}:
      {estimatedRoundTripCostPct:riskInputs.estimatedRoundTripCostPct}),
    ...(riskInputs.maxNotionalUsd===undefined?{}:
      {maxNotionalUsd:riskInputs.maxNotionalUsd}),
  });
  if(preview===null)return {...base,state:"INVALID_RISK_INPUTS",
    nextStep:copy("Проверьте цену входа, расположение отмены и размер риска.",
      "Check the hypothetical entry, invalidation and risk budget.",language)};
  if(preview.costsIncluded!==true)
    return {...base,risk:preview,state:"NEEDS_COST_ASSUMPTION",
      nextStep:copy("Укажите предполагаемые издержки: без них размер позиции может быть завышен.",
        "Provide a round-trip cost assumption; otherwise size may be overstated.",language)};
  return {...base,risk:preview,state:"PLAN_REVIEW",
    nextStep:copy("Проверьте свежую исполнимую цену, комиссии, проскальзывание и ограничения перед Paper.",
      "Verify a fresh executable quote, fees, slippage and limits before Paper.",language)};
}
