import type { ConsolidatedLedgerEvent } from "@/domain/consolidated-ledger";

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

export function loadDecisionMemory(): DecisionMemoryRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

export function saveDecisionMemory(records: DecisionMemoryRecord[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records.slice(-500)));
}

export function rememberDecision(record: Omit<DecisionMemoryRecord, "outcome"> & { outcome?: DecisionOutcome }) {
  const records = loadDecisionMemory();
  const next: DecisionMemoryRecord = { ...record, outcome: record.outcome ?? "OPEN" };
  const index = records.findIndex((x) => x.id === next.id);
  if (index >= 0) records[index] = next; else records.push(next);
  saveDecisionMemory(records);
  return next;
}

export function reconcileDecisionMemory(records: DecisionMemoryRecord[], events: ConsolidatedLedgerEvent[]) {
  return records.map((record) => {
    const matching = events.filter((event) => event.symbol?.toUpperCase() === record.symbol.toUpperCase() && event.at >= record.createdAt);
    if (!matching.length) return record;
    const realizedPnlUsd = matching.reduce((sum, event) => sum + event.realizedPnlUsd, 0);
    const feesUsd = matching.reduce((sum, event) => sum + event.feeUsd, 0);
    const fundingUsd = matching.reduce((sum, event) => sum + event.fundingUsd, 0);
    const net = realizedPnlUsd + fundingUsd - feesUsd;
    const hasResolution = matching.some((event) => event.realizedPnlUsd !== 0);
    return {
      ...record,
      executedAt: record.executedAt ?? Math.min(...matching.map((event) => event.at)),
      closedAt: hasResolution ? Math.max(...matching.map((event) => event.at)) : record.closedAt,
      realizedPnlUsd,
      feesUsd,
      fundingUsd,
      outcome: hasResolution ? (net > 0 ? "WIN" : net < 0 ? "LOSS" : "FLAT") : "OPEN",
    };
  });
}

export function calculateDecisionBaseline(records: DecisionMemoryRecord[]): DecisionBaseline {
  const resolved = records.filter((x) => ["WIN", "LOSS", "FLAT"].includes(x.outcome));
  const vetoes = records.filter((x) => x.verdict === "VETO");
  const overridden = vetoes.filter((x) => x.executedAt);
  const overriddenResolved = overridden.filter((x) => ["WIN", "LOSS", "FLAT"].includes(x.outcome));
  const scores = records.map((x) => x.decisionScore).filter((x): x is number => typeof x === "number");
  const net = resolved.reduce((sum, x) => sum + (x.realizedPnlUsd ?? 0) + (x.fundingUsd ?? 0) - (x.feesUsd ?? 0), 0);
  const confidence: DecisionBaseline["confidence"] = resolved.length >= 30 ? "ESTABLISHED" : resolved.length >= 10 ? "EARLY" : "INSUFFICIENT";
  return {
    sampleSize: records.length,
    resolvedDecisions: resolved.length,
    passCount: records.filter((x) => x.verdict === "PASS").length,
    reviewCount: records.filter((x) => x.verdict === "REVIEW").length,
    vetoCount: vetoes.length,
    vetoRespectRate: vetoes.length ? (vetoes.length - overridden.length) / vetoes.length * 100 : undefined,
    overrideCount: overridden.length,
    overrideLossRate: overriddenResolved.length ? overriddenResolved.filter((x) => x.outcome === "LOSS").length / overriddenResolved.length * 100 : undefined,
    averageDecisionScore: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : undefined,
    netRealizedPnlUsd: resolved.length ? net : undefined,
    confidence,
  };
}

export function decisionMemoryEvidence(records: DecisionMemoryRecord[]) {
  const baseline = calculateDecisionBaseline(records);
  if (baseline.confidence === "INSUFFICIENT") return {
    confidence: "LIMITED" as const,
    summary: `Decision Memory has ${baseline.sampleSize} decisions and ${baseline.resolvedDecisions} resolved outcomes. At least 10 resolved decisions are required before VETO claims an early personal baseline.`,
  };
  const override = baseline.overrideLossRate == null ? "not yet measurable" : `${baseline.overrideLossRate.toFixed(0)}% loss rate`;
  return {
    confidence: baseline.confidence === "ESTABLISHED" ? "HIGH" as const : "MEDIUM" as const,
    summary: `Decision Memory: ${baseline.resolvedDecisions} resolved decisions, ${baseline.vetoCount} VETOs, ${baseline.overrideCount} VETO overrides (${override}). Personal baseline confidence: ${baseline.confidence}.`,
  };
}
