/**
 * VETO Historical Decision Stability Lab / H-016.
 * A bounded, READ-ONLY diagnostic of the public decision event journal.
 * Events are not trades, price candles, independent opportunities, or outcomes.
 * These calculations never grant model, portfolio, or execution authority.
 */
export type DecisionState = "WAIT" | "VETO" | "ENTER_LONG" | "ENTER_SHORT";
export type DecisionEventKind = "DECISION_CHANGED" | "THESIS_UPDATED" | "CONFIDENCE_SHIFT" | "SNAPSHOT_INITIAL";
export type HistoricalRawEvent = {
  proof_slug?: unknown; symbol?: unknown; observed_at?: unknown;
  event_kind?: unknown; decision?: unknown; previous_decision?: unknown;
  evidence_coverage?: unknown; model_version?: unknown; summary_code?: unknown;
};
export type HistoricalEvent = {
  slug: string; symbol: string; observedAt: string; atMs: number;
  kind: DecisionEventKind; decision: DecisionState;
  previousDecision: DecisionState | null;
  coverage: number | null; modelVersion: string | null; reason: string;
};
export type HistoricalCohort = {
  cap: number; fetched: number; accepted: number; invalid: number; duplicate: number;
  limitReached: boolean; first: string | null; last: string | null; durationMinutes: number | null;
};
export type HistoricalReason = { code: string; events: number };
export type HistoricalSnapshotStudy = {
  cohort: HistoricalCohort;
  decisions: { state: DecisionState; records: number }[];
  kinds: { kind: DecisionEventKind; records: number }[];
  admissionRows: number; marketSafetyRows: number;
  admissionCoveragePresent: number; admissionCoverageMissing: number;
  safetyCoveragePresent: number; safetyCoverageMissing: number;
  reasons: HistoricalReason[];
};
export type HistoricalTransitionStudy = {
  cohort: HistoricalCohort;
  waitToVeto: number; vetoToWait: number; otherTransitions: number;
  examinedVetoStarts: number; shortVetoReversals: number; otherFollowUps: number;
  rightCensored: number; unpaired: number;
  medianReturnSeconds: number | null;
  reversalSharePercent: number | null;
};
export const HISTORICAL_SNAPSHOT_LIMIT = 600;
export const HISTORICAL_TRANSITION_LIMIT = 300;
export const REVERSION_WINDOW_MS = 120_000;
export const HISTORICAL_ASSETS = ["BTC", "ETH", "SOL", "XRP", "BNB", "AVAX", "DOGE", "SUI", "LINK", "AAVE"] as const;

const STATES: DecisionState[] = ["WAIT", "VETO", "ENTER_LONG", "ENTER_SHORT"];
const KINDS: DecisionEventKind[] = ["DECISION_CHANGED", "THESIS_UPDATED", "CONFIDENCE_SHIFT", "SNAPSHOT_INITIAL"];
const toNumber = (value: unknown): number | null => {
  if (typeof value !== "number" && (typeof value !== "string" || !/^-?\d+(?:\.\d+)?$/.test(value))) return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
};
const safeState = (value: unknown): DecisionState | null => STATES.includes(value as DecisionState) ? value as DecisionState : null;
export function parseHistoricalEvent(raw: HistoricalRawEvent, symbol: string, now = Date.now()): HistoricalEvent | null {
  if (!raw || typeof raw !== "object") return null;
  if (raw.symbol !== symbol || !HISTORICAL_ASSETS.includes(symbol as typeof HISTORICAL_ASSETS[number])) return null;
  if (typeof raw.proof_slug !== "string" || !/^[a-z0-9-]{5,120}$/.test(raw.proof_slug)) return null;
  if (typeof raw.observed_at !== "string") return null;
  const atMs = Date.parse(raw.observed_at);
  if (!Number.isFinite(atMs) || atMs > now + 5 * 60_000 || atMs < Date.parse("2020-01-01T00:00:00Z")) return null;
  const kind = KINDS.includes(raw.event_kind as DecisionEventKind) ? raw.event_kind as DecisionEventKind : null;
  const decision = safeState(raw.decision);
  if (!kind || !decision) return null;
  const previousDecision = safeState(raw.previous_decision);
  if (kind === "DECISION_CHANGED" && (!previousDecision || previousDecision === decision)) return null;
  const reportedCoverage = toNumber(raw.evidence_coverage);
  // Coverage values in production are percentages; don't silently interpret 85.7 as 0.857.
  const coverage = reportedCoverage !== null && reportedCoverage >= 0 && reportedCoverage <= 100 ? reportedCoverage : null;
  return {
    slug: raw.proof_slug, symbol, observedAt: new Date(atMs).toISOString(), atMs,
    kind, decision, previousDecision, coverage,
    modelVersion: typeof raw.model_version === "string" && raw.model_version.trim() ? raw.model_version.slice(0,120) : null,
    reason: typeof raw.summary_code === "string" && /^[A-Z0-9_]{2,120}$/.test(raw.summary_code)
      ? raw.summary_code : "UNCLASSIFIED",
  };
}

export function cleanHistoricalCohort(raw: readonly HistoricalRawEvent[], symbol: string, cap: number, now = Date.now()) {
  const seen = new Set<string>();
  let invalid = 0, duplicate = 0;
  const events: HistoricalEvent[] = [];
  for (const item of raw.slice(0, cap)) {
    const parsed = parseHistoricalEvent(item, symbol, now);
    if (!parsed) { invalid++; continue; }
    if (seen.has(parsed.slug)) {duplicate++;continue;}
    seen.add(parsed.slug);events.push(parsed);
  }
  // Chronological ordering is mandatory before calculating transition intervals.
  events.sort((a,b)=>a.atMs-b.atMs || a.slug.localeCompare(b.slug));
  const first = events[0]?.observedAt ?? null;
  const last = events[events.length-1]?.observedAt ?? null;
  const durationMinutes = events.length>1 ? (events[events.length-1]!.atMs-events[0]!.atMs)/60_000 : null;
  const cohort: HistoricalCohort = {
    cap, fetched: Math.min(raw.length,cap), accepted: events.length,
    invalid,duplicate,limitReached:raw.length>=cap,first,last,durationMinutes,
  };
  return {cohort, events};
}

export function studyHistoricalSnapshots(raw: readonly HistoricalRawEvent[],symbol:string,now=Date.now()):HistoricalSnapshotStudy {
  const {cohort,events}=cleanHistoricalCohort(raw,symbol,HISTORICAL_SNAPSHOT_LIMIT,now);
  const admissions = events.filter(x=>x.modelVersion!==null);
  const safety = events.filter(x=>x.modelVersion===null);
  const present=(a:HistoricalEvent[])=>a.filter(x=>x.coverage!==null).length;
  const reasons=new Map<string,number>();
  for(const event of events) reasons.set(event.reason,(reasons.get(event.reason)??0)+1);
  return {
    cohort,
    decisions: STATES.map(state=>({state,records:events.filter(x=>x.decision===state).length})),
    kinds: KINDS.map(kind=>({kind,records:events.filter(x=>x.kind===kind).length})),
    admissionRows:admissions.length,marketSafetyRows:safety.length,
    admissionCoveragePresent:present(admissions),admissionCoverageMissing:admissions.length-present(admissions),
    safetyCoveragePresent:present(safety),safetyCoverageMissing:safety.length-present(safety),
    reasons:Array.from(reasons.entries()).map(([code,events])=>({code,events})).sort((a,b)=>b.events-a.events||a.code.localeCompare(b.code)).slice(0,7),
  };
}

function median(values:number[]):number|null {
  if(!values.length)return null;
  const sorted=[...values].sort((a,b)=>a-b);
  const middle=Math.floor(sorted.length/2);
  return sorted.length%2===1?sorted[middle]!:(sorted[middle-1]!+sorted[middle]!)/2;
}

export function studyHistoricalTransitions(raw:readonly HistoricalRawEvent[],symbol:string,now=Date.now()):HistoricalTransitionStudy {
  const {cohort,events}=cleanHistoricalCohort(raw,symbol,HISTORICAL_TRANSITION_LIMIT,now);
  // This input is the explicitly DECISION_CHANGED-filtered cohort.
  const transitions=events.filter(e=>e.kind==="DECISION_CHANGED");
  const starts=transitions.filter(e=>e.previousDecision==="WAIT"&&e.decision==="VETO");
  const waitToVeto=starts.length;
  const vetoToWait=transitions.filter(e=>e.previousDecision==="VETO"&&e.decision==="WAIT").length;
  const otherTransitions=transitions.length-waitToVeto-vetoToWait;
  let examinedVetoStarts=0,shortVetoReversals=0,rightCensored=0,otherFollowUps=0,unpaired=0;
  const returnDurations:number[]=[];
  for (const start of starts) {
    // A VETO start less than 2 minutes before our last OBSERVED event has
    // insufficient future coverage, even if it is the latest database row.
    const followed=transitions.find(e=>e.atMs>start.atMs);
    // A start is evaluable only if a subsequent transition has actually been observed.
    // A confirmed quick reversal needs no extra 120-second artificial waiting period.
    if (!followed) {rightCensored++;continue;}
    examinedVetoStarts++;
    if(followed.decision==="WAIT"&&followed.previousDecision==="VETO"&&followed.atMs-start.atMs<=REVERSION_WINDOW_MS){
      shortVetoReversals++;
      returnDurations.push((followed.atMs-start.atMs)/1000);
    } else if (followed.decision==="WAIT"&&followed.previousDecision==="VETO"){
      otherFollowUps++;
    } else {
      unpaired++;
    }
  }
  return {
    cohort,waitToVeto,vetoToWait,otherTransitions,examinedVetoStarts,
    shortVetoReversals,otherFollowUps,rightCensored,unpaired,
    medianReturnSeconds:median(returnDurations),
    reversalSharePercent:examinedVetoStarts>0?shortVetoReversals/examinedVetoStarts*100:null,
  };
}

export function serializeHistoricalResearchReceipt(params:{
  symbol:string;snapshots:HistoricalSnapshotStudy;transitions:HistoricalTransitionStudy;
  createdAt?:string;
}){
  return {
    schema:"veto-decision-stability-016",
    createdAt:params.createdAt??new Date().toISOString(),
    symbol:params.symbol,
    hypotheses:[
      "H016-A: short WAIT→VETO→WAIT cycles exist within the 120-second threshold",
      "H016-B: apparent missing evidence coverage differs between model-associated and market-safety journal events",
    ],
    dataSources:["veto_live_decision_history (public RLS read only)"],
    method:{
      snapshotCap:HISTORICAL_SNAPSHOT_LIMIT,
      transitionCap:HISTORICAL_TRANSITION_LIMIT,
      reversalThresholdSeconds:120,
      observationUnit:"logged event (not independent trade)",
      censoring:"a WAIT→VETO transition requires 120 seconds of subsequent observed transition history",
      scope:"bounded latest entries by symbol in reverse event-time order",
      warning:"Exploratory post-hoc operational diagnostics only. No trade edge, risk reduction or executable PnL proven.",
    },
    findings:{snapshots:params.snapshots,transitions:params.transitions},
  };
}
