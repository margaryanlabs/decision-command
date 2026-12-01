export type DecisionMemoryAnalogue = {
  state_id: string;
  rank: number;
  similarity: number;
  period: string;
  signed_outcome_bps: number;
  mfe_bps: number;
  mae_bps: number;
  observed_at: string;
  outcome_horizon: string;
  calculation_version: string;
  lineage_reference: string;
};

export type DecisionMemory = {
  decision_id: string;
  symbol: string;
  observed_at: string;
  valid_until: string;
  decision: "ENTER" | "WAIT" | "REDUCE" | "EXIT" | "VETO";
  direction: "LONG" | "SHORT";
  trade_horizon: string;
  outcome_horizon: "5m" | "15m" | "1h" | "4h" | "24h";
  horizon: string;
  sample_size: number;
  positive_outcome_share: number;
  negative_outcome_share: number;
  median_outcome_bps: number;
  median_mfe_bps: number;
  median_mae_bps: number;
  expected_outcome_bps: number | null;
  average_similarity: number;
  confidence: "MODERATE" | "HIGH";
  data_periods: string[];
  analogues: DecisionMemoryAnalogue[];
  similarity_methodology_version: string;
  methodology_version: string;
  semantic_scope: "DESCRIPTIVE_ONLY";
  source_reference: string;
  grants_decision_authority: false;
  grants_risk_authority: false;
  grants_execution_authority: false;
};

const DECISIONS = new Set(["ENTER", "WAIT", "REDUCE", "EXIT", "VETO"]);
const DIRECTIONS = new Set(["LONG", "SHORT"]);
const CONFIDENCE = new Set(["MODERATE", "HIGH"]);
const OUTCOME_HORIZONS = new Set(["5m", "15m", "1h", "4h", "24h"]);
const MEMORY_METHODOLOGY_VERSION = "veto-decision-memory-v1";
const SIMILARITY_METHODOLOGY_VERSIONS = new Set([
  "regime-similarity-v2",
  "admission-replay-similarity-v1",
]);
const OUTCOME_CALCULATION_VERSION = "outcome-path-v2";
const PUBLIC_ANALOGUE_ID = /^analogue:[0-9a-f]{20}$/;
const PUBLIC_LINEAGE = /^sha256:[0-9a-f]{64}$/;
const OUTCOME_FOR_TRADE: Record<string, string> = {
  scalp: "5m",
  "5m": "5m",
  "15m": "15m",
  "1h": "1h",
  "4h": "4h",
  "24h": "24h",
  swing: "24h",
};

function object(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function finite(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function timestamp(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseAnalogue(value: unknown, expectedOutcomeHorizon: string): DecisionMemoryAnalogue | null {
  const row = object(value);
  if (!row) return null;
  const stateId = text(row["state_id"]);
  const period = text(row["period"]);
  const observedAt = text(row["observed_at"]);
  const outcomeHorizon = text(row["outcome_horizon"]);
  const calculationVersion = text(row["calculation_version"]);
  const lineageReference = text(row["lineage_reference"]);
  const rank = finite(row["rank"]);
  const similarity = finite(row["similarity"]);
  const signedOutcome = finite(row["signed_outcome_bps"]);
  const mfe = finite(row["mfe_bps"]);
  const mae = finite(row["mae_bps"]);
  if (
    !stateId ||
    !PUBLIC_ANALOGUE_ID.test(stateId) ||
    !period ||
    !observedAt ||
    timestamp(observedAt) === null ||
    !outcomeHorizon ||
    outcomeHorizon !== expectedOutcomeHorizon ||
    calculationVersion !== OUTCOME_CALCULATION_VERSION ||
    !lineageReference ||
    !PUBLIC_LINEAGE.test(lineageReference) ||
    rank === null ||
    !Number.isInteger(rank) ||
    rank < 1 ||
    similarity === null ||
    similarity < 0 ||
    similarity > 1 ||
    signedOutcome === null ||
    mfe === null ||
    mfe < 0 ||
    mae === null ||
    mae < 0
  ) {
    return null;
  }
  return {
    state_id: stateId,
    rank,
    similarity,
    period,
    signed_outcome_bps: signedOutcome,
    mfe_bps: mfe,
    mae_bps: mae,
    observed_at: observedAt,
    outcome_horizon: outcomeHorizon,
    calculation_version: calculationVersion,
    lineage_reference: lineageReference,
  };
}

export function parseDecisionMemory(
  value: unknown,
  expectedSymbol: string,
  nowMs = Date.now(),
): DecisionMemory | null {
  const row = object(value);
  if (!row) return null;
  const decisionId = text(row["decision_id"]);
  const symbol = text(row["symbol"])?.toUpperCase() ?? null;
  const observedAt = text(row["observed_at"]);
  const validUntil = text(row["valid_until"]);
  const observedMs = timestamp(observedAt);
  const expiryMs = timestamp(validUntil);
  const decision = text(row["decision"]);
  const direction = text(row["direction"]);
  const tradeHorizon = text(row["trade_horizon"]);
  const outcomeHorizon = text(row["outcome_horizon"]);
  const sampleSize = finite(row["sample_size"]);
  const positive = finite(row["positive_outcome_share"]);
  const negative = finite(row["negative_outcome_share"]);
  const medianOutcome = finite(row["median_outcome_bps"]);
  const medianMfe = finite(row["median_mfe_bps"]);
  const medianMae = finite(row["median_mae_bps"]);
  const expected =
    row["expected_outcome_bps"] === null ? null : finite(row["expected_outcome_bps"]);
  const averageSimilarity = finite(row["average_similarity"]);
  const confidence = text(row["confidence"]);
  const periods = Array.isArray(row["data_periods"])
    ? row["data_periods"].filter(
        (item): item is string => typeof item === "string" && item.length > 0,
      )
    : [];
  const similarityVersion = text(row["similarity_methodology_version"]);
  const methodologyVersion = text(row["methodology_version"]);
  const sourceReference = text(row["source_reference"]);
  const analogueRows = row["analogues"];
  if (
    !decisionId ||
    !symbol ||
    symbol !== expectedSymbol.toUpperCase() ||
    !observedAt ||
    observedMs === null ||
    observedMs > nowMs + 1000 ||
    !validUntil ||
    expiryMs === null ||
    expiryMs <= observedMs ||
    expiryMs <= nowMs ||
    !decision ||
    !DECISIONS.has(decision) ||
    !direction ||
    !DIRECTIONS.has(direction) ||
    !tradeHorizon ||
    !outcomeHorizon ||
    !OUTCOME_HORIZONS.has(outcomeHorizon) ||
    OUTCOME_FOR_TRADE[tradeHorizon.toLowerCase()] !== outcomeHorizon ||
    sampleSize === null ||
    !Number.isInteger(sampleSize) ||
    sampleSize < 30 ||
    positive === null ||
    positive < 0 ||
    positive > 100 ||
    negative === null ||
    negative < 0 ||
    negative > 100 ||
    positive + negative > 100.0001 ||
    medianOutcome === null ||
    medianMfe === null ||
    medianMfe < 0 ||
    medianMae === null ||
    medianMae < 0 ||
    (row["expected_outcome_bps"] !== null && expected === null) ||
    averageSimilarity === null ||
    averageSimilarity < 0 ||
    averageSimilarity > 1 ||
    !confidence ||
    !CONFIDENCE.has(confidence) ||
    new Set(periods).size < 2 ||
    row["semantic_scope"] !== "DESCRIPTIVE_ONLY" ||
    row["grants_decision_authority"] !== false ||
    row["grants_risk_authority"] !== false ||
    row["grants_execution_authority"] !== false ||
    !similarityVersion ||
    !SIMILARITY_METHODOLOGY_VERSIONS.has(similarityVersion) ||
    methodologyVersion !== MEMORY_METHODOLOGY_VERSION ||
    !sourceReference ||
    !Array.isArray(analogueRows) ||
    analogueRows.length < 3 ||
    analogueRows.length > 5
  ) {
    return null;
  }

  const analogues = analogueRows
    .map((item) => parseAnalogue(item, outcomeHorizon))
    .filter((item): item is DecisionMemoryAnalogue => item !== null)
    .sort((a, b) => a.rank - b.rank || a.state_id.localeCompare(b.state_id));
  if (
    analogues.length !== analogueRows.length ||
    new Set(analogues.map((item) => item.state_id)).size !== analogues.length ||
    new Set(analogues.map((item) => item.lineage_reference)).size !== analogues.length ||
    analogues.some((item, index) => item.rank !== index + 1) ||
    analogues.some(
      (item) => (timestamp(item.observed_at) ?? Number.POSITIVE_INFINITY) >= observedMs,
    )
  ) {
    return null;
  }

  return {
    decision_id: decisionId,
    symbol,
    observed_at: observedAt,
    valid_until: validUntil,
    decision: decision as DecisionMemory["decision"],
    direction: direction as DecisionMemory["direction"],
    trade_horizon: tradeHorizon,
    outcome_horizon: outcomeHorizon as DecisionMemory["outcome_horizon"],
    horizon: tradeHorizon,
    sample_size: sampleSize,
    positive_outcome_share: positive,
    negative_outcome_share: negative,
    median_outcome_bps: medianOutcome,
    median_mfe_bps: medianMfe,
    median_mae_bps: medianMae,
    expected_outcome_bps: expected,
    average_similarity: averageSimilarity,
    confidence: confidence as DecisionMemory["confidence"],
    data_periods: [...new Set(periods)].sort(),
    analogues,
    similarity_methodology_version: similarityVersion,
    methodology_version: methodologyVersion,
    semantic_scope: "DESCRIPTIVE_ONLY",
    source_reference: sourceReference,
    grants_decision_authority: false,
    grants_risk_authority: false,
    grants_execution_authority: false,
  };
}
