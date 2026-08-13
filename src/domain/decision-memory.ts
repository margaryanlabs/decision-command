import type { ConsolidatedLedgerEvent } from "@/domain/consolidated-ledger";
import { mirrorDecisionMemoryToCloud } from "@/lib/decision-memory-cloud";

export type DecisionVerdict = "PASS" | "REVIEW" | "VETO";
export type DecisionOutcome = "WIN" | "LOSS" | "FLAT" | "OPEN" | "UNKNOWN";

export type DecisionMemoryRecord = {
  id: string;
  createdAt: number;
  symbol: string;
  side: "LONG" | "SHORT";
  verdict: DecisionVerdict;
  decisionScore?: number;
  plannedNotionalUsd?: number;
  plannedRiskUsd?: number;
  primaryVenue?: string | null;
  backupVenue?: string | null;
  routeScore?: number;
  strategy?: string;
  thesis?: string;
  invalidation?: string;
  thesisContractState?: string;
  thesisDegradationPct?: number;
  reasons: string[];
  evidence: string[];
  executedAt?: number;
  closedAt?: number;
  realizedPnlUsd?: number;
  feesUsd?: number;
  fundingUsd?: number;
  outcome: DecisionOutcome;
};

export type DecisionBaseline = {
  sampleSize: number;
  resolvedDecisions: number;
  passCount: number;
  reviewCount: number;
  vetoCount: number;
  vetoRespectRate?: number;
  overrideCount: number;
  overrideLossRate?: number;
  averageDecisionScore?: number;
  netRealizedPnlUsd?: number;
  confidence: "INSUFFICIENT" | "EARLY" | "ESTABLISHED";
};

const STORAGE_KEY = "veto:decision-memory:v1";
const norm = (s?: string) =>
  (s ?? "")
    .toUpperCase()
    .replace(/[-_/](USD|USDT|USDC|PERP)$/g, "")
    .replace(/(USD|USDT|USDC)$/g, "");

export function loadDecisionMemory(): DecisionMemoryRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveDecisionMemory(records: DecisionMemoryRecord[]) {
  const next = records.slice(-500);
  if (typeof window !== "undefined") window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  void mirrorDecisionMemoryToCloud(next).catch(() => undefined);
}

export function rememberDecision(
  record: Omit<DecisionMemoryRecord, "outcome"> & { outcome?: DecisionOutcome },
) {
  const records = loadDecisionMemory();
  const next: DecisionMemoryRecord = { ...record, outcome: record.outcome ?? "OPEN" };
  const index = records.findIndex((item) => item.id === next.id);
  if (index >= 0) records[index] = next;
  else records.push(next);
  saveDecisionMemory(records);
  return next;
}

export function reconcileDecisionMemory(
  records: DecisionMemoryRecord[],
  events: ConsolidatedLedgerEvent[],
): DecisionMemoryRecord[] {
  return records.map((record) => {
    const matching = events.filter(
      (event) => norm(event.symbol) === norm(record.symbol) && event.at >= record.createdAt,
    );
    if (!matching.length) return record;
    const realizedPnlUsd = matching.reduce((sum, event) => sum + event.realizedPnlUsd, 0);
    const feesUsd = matching.reduce((sum, event) => sum + event.feeUsd, 0);
    const fundingUsd = matching.reduce((sum, event) => sum + event.fundingUsd, 0);
    const net = realizedPnlUsd + fundingUsd - feesUsd;
    const hasResolution = matching.some((event) => event.realizedPnlUsd !== 0);
    const next: DecisionMemoryRecord = {
      ...record,
      executedAt: record.executedAt ?? Math.min(...matching.map((event) => event.at)),
      realizedPnlUsd,
      feesUsd,
      fundingUsd,
      outcome: hasResolution ? (net > 0 ? "WIN" : net < 0 ? "LOSS" : "FLAT") : "OPEN",
    };
    const closedAt = hasResolution
      ? Math.max(...matching.map((event) => event.at))
      : record.closedAt;
    if (closedAt !== undefined) next.closedAt = closedAt;
    return next;
  });
}

export function calculateDecisionBaseline(records: DecisionMemoryRecord[]): DecisionBaseline {
  const resolved = records.filter((item) => ["WIN", "LOSS", "FLAT"].includes(item.outcome));
  const vetoes = records.filter((item) => item.verdict === "VETO");
  const overridden = vetoes.filter((item) => item.executedAt);
  const overriddenResolved = overridden.filter((item) =>
    ["WIN", "LOSS", "FLAT"].includes(item.outcome),
  );
  const scores = records
    .map((item) => item.decisionScore)
    .filter((value): value is number => typeof value === "number");
  const net = resolved.reduce(
    (sum, item) => sum + (item.realizedPnlUsd ?? 0) + (item.fundingUsd ?? 0) - (item.feesUsd ?? 0),
    0,
  );
  const confidence: DecisionBaseline["confidence"] =
    resolved.length >= 30 ? "ESTABLISHED" : resolved.length >= 10 ? "EARLY" : "INSUFFICIENT";
  const baseline: DecisionBaseline = {
    sampleSize: records.length,
    resolvedDecisions: resolved.length,
    passCount: records.filter((item) => item.verdict === "PASS").length,
    reviewCount: records.filter((item) => item.verdict === "REVIEW").length,
    vetoCount: vetoes.length,
    overrideCount: overridden.length,
    confidence,
  };
  if (vetoes.length)
    baseline.vetoRespectRate = ((vetoes.length - overridden.length) / vetoes.length) * 100;
  if (overriddenResolved.length)
    baseline.overrideLossRate =
      (overriddenResolved.filter((item) => item.outcome === "LOSS").length /
        overriddenResolved.length) *
      100;
  if (scores.length)
    baseline.averageDecisionScore = scores.reduce((a, b) => a + b, 0) / scores.length;
  if (resolved.length) baseline.netRealizedPnlUsd = net;
  return baseline;
}

export function decisionMemoryEvidence(records: DecisionMemoryRecord[]) {
  const baseline = calculateDecisionBaseline(records);
  if (baseline.confidence === "INSUFFICIENT") {
    return {
      confidence: "LIMITED" as const,
      summary: `Decision Memory has ${baseline.sampleSize} decisions and ${baseline.resolvedDecisions} resolved outcomes. At least 10 resolved decisions are required before VETO claims an early personal baseline.`,
    };
  }
  const override =
    baseline.overrideLossRate == null
      ? "not yet measurable"
      : `${baseline.overrideLossRate.toFixed(0)}% loss rate`;
  return {
    confidence: baseline.confidence === "ESTABLISHED" ? ("HIGH" as const) : ("MEDIUM" as const),
    summary: `Decision Memory: ${baseline.resolvedDecisions} resolved decisions, ${baseline.vetoCount} VETOs, ${baseline.overrideCount} VETO overrides (${override}). Personal baseline confidence: ${baseline.confidence}.`,
  };
}
