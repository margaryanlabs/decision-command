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
  attributionVersion?: "decision-linked-v2";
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

// v1 is deliberately quarantined in place: no verified owner exists.
const OWNER_STORAGE_PREFIX = "veto:decision-memory:v2:institutional:";
type MemoryScope = Readonly<{owner:string;key:string}>;
let activeScope:MemoryScope|null=null;
let revision=0;
const listeners=new Set<()=>void>();
function publishMemoryChange(){revision++;for(const listener of listeners)listener();}
export function subscribeDecisionMemory(listener:()=>void){
 listeners.add(listener);return()=>{listeners.delete(listener);};
}
export function decisionMemoryRevision(){return revision;}
export function currentDecisionMemoryScope(){return activeScope;}
/** Browser-only binding by the existing verified institutional identity bridge.
 * A new handle invalidates every pending operation from the previous session. */
export function bindDecisionMemoryOwner(owner:unknown){
 if(typeof window==="undefined")return null;
 activeScope=typeof owner==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(owner)
  ?Object.freeze({owner,key:OWNER_STORAGE_PREFIX+owner}):null;
 publishMemoryChange();return activeScope;
}
export function notifyDecisionMemoryStorage(key:string|null){
 if(activeScope&&(key===null||key===activeScope.key))publishMemoryChange();
}
const norm = (s?: string) =>
  (s ?? "")
    .toUpperCase()
    .replace(/[-_/](USD|USDT|USDC|PERP)$/g, "")
    .replace(/(USD|USDT|USDC)$/g, "");

export function loadDecisionMemory(scope:MemoryScope|null=activeScope): DecisionMemoryRecord[] {
  if (typeof window === "undefined" || !scope || scope!==activeScope) return [];
  try {
    const raw = window.localStorage.getItem(scope.key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(-500) : [];
  } catch {
    return [];
  }
}

/** Bulk writes require the exact captured owner handle; legacy unscoped
 * callers cannot overwrite another account following an auth transition. */
export function saveDecisionMemory(records: DecisionMemoryRecord[],scope:MemoryScope|null=null):boolean {
  if(typeof window==="undefined"||!scope||scope!==activeScope)return false;
  try{
   window.localStorage.setItem(scope.key, JSON.stringify(records.slice(-500)));
   publishMemoryChange();return true;
  }catch{return false;}
}

export function rememberDecision(
  record: Omit<DecisionMemoryRecord, "outcome"> & { outcome?: DecisionOutcome },
) {
  const scope=activeScope;
  if(!scope)throw Error("DECISION_MEMORY_OWNER_REQUIRED");
  const records = loadDecisionMemory(scope);
  const next: DecisionMemoryRecord = { ...record, outcome: record.outcome ?? "OPEN" };
  const index = records.findIndex((item) => item.id === next.id);
  if (index >= 0) records[index] = next;
  else records.push(next);
  if(!saveDecisionMemory(records,scope))throw Error("DECISION_MEMORY_WRITE_UNAVAILABLE");
  return next;
}

export function reconcileDecisionMemory(
  records: DecisionMemoryRecord[],
  events: ConsolidatedLedgerEvent[],
): DecisionMemoryRecord[] {
  const byId = new Map<string, ConsolidatedLedgerEvent>();
  const conflicts = new Set<string>();
  for (const event of events) {
    const previous = byId.get(event.id);
    if (
      previous &&
      [
        "decisionId",
        "symbol",
        "positionSide",
        "positionEffect",
        "at",
        "type",
        "realizedPnlUsd",
        "feeUsd",
        "fundingUsd",
      ].some(
        (key) =>
          previous[key as keyof ConsolidatedLedgerEvent] !==
          event[key as keyof ConsolidatedLedgerEvent],
      )
    )
      conflicts.add(event.id);
    else byId.set(event.id, event);
  }
  return records.map((record) => {
    const matching = [...byId.values()].filter(
      (event) =>
        !conflicts.has(event.id) &&
        event.decisionId === record.id &&
        event.positionSide === record.side &&
        norm(event.symbol) === norm(record.symbol) &&
        event.at >= record.createdAt &&
        [event.at, event.realizedPnlUsd, event.feeUsd, event.fundingUsd].every(Number.isFinite),
    );
    if (!matching.length) return record;
    const realizedPnlUsd = matching.reduce((sum, event) => sum + event.realizedPnlUsd, 0);
    const feesUsd = matching.reduce((sum, event) => sum + event.feeUsd, 0);
    const fundingUsd = matching.reduce((sum, event) => sum + event.fundingUsd, 0);
    const net = realizedPnlUsd + fundingUsd - feesUsd;
    const fills = matching.filter((event) => event.type === "FILL");
    // A realized partial fill is not proof that the entire decision is closed.
    const closes = fills.filter((event) => event.positionEffect === "CLOSE");
    const hasResolution = closes.length > 0;
    const next: DecisionMemoryRecord = {
      ...record,
      realizedPnlUsd,
      feesUsd,
      fundingUsd,
      outcome: hasResolution ? (net > 0 ? "WIN" : net < 0 ? "LOSS" : "FLAT") : "OPEN",
      attributionVersion: "decision-linked-v2",
    };
    if (fills.length) next.executedAt = Math.min(...fills.map((event) => event.at));
    else delete next.executedAt;
    const closedAt = hasResolution ? Math.max(...closes.map((event) => event.at)) : undefined;
    if (closedAt !== undefined) next.closedAt = closedAt;
    else delete next.closedAt;
    return next;
  });
}

export function hasVerifiedDecisionOutcome(record: DecisionMemoryRecord): boolean {
  return (
    record.attributionVersion === "decision-linked-v2" &&
    ["WIN", "LOSS", "FLAT"].includes(record.outcome) &&
    Number.isFinite(record.closedAt) &&
    [record.realizedPnlUsd, record.feesUsd, record.fundingUsd].every(Number.isFinite)
  );
}

export function calculateDecisionBaseline(records: DecisionMemoryRecord[]): DecisionBaseline {
  const resolved = records.filter(hasVerifiedDecisionOutcome);
  const vetoes = records.filter((item) => item.verdict === "VETO");
  const overridden = vetoes.filter(
    (item) => item.attributionVersion === "decision-linked-v2" && Number.isFinite(item.executedAt),
  );
  const overriddenResolved = overridden.filter(hasVerifiedDecisionOutcome);
  const scores = records
    .map((item) => item.decisionScore)
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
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
  // Missing execution evidence does not establish that a VETO was respected.
  // An adherence rate needs an explicit observed user action and observation window.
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
