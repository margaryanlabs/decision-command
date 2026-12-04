import { isCurrentDecision } from "./current-decision.ts";
import type { VetoLiveSnapshot } from "../data/intelligence/use-veto-live.ts";

/** Public discovery only: never computes a new signal or authorizes execution. */
export type OpportunityStatus = "ENTRY" | "WAIT" | "VETO" | "OFFLINE";
export type OpportunityFilter = "all" | "entries" | "watching" | "blocked";
export type OpportunitySort = "priority" | "recent";

export type OpportunityEvidence = Pick<
  VetoLiveSnapshot,
  "symbol" | "state" | "updatedAt" | "isLive" | "hydrating" | "evidencePhase" |
  "priceState" | "decision"
>;

export type OpportunityItem<T extends OpportunityEvidence = OpportunityEvidence> = {
  snapshot: T;
  status: OpportunityStatus;
};

const PRIORITY: Record<OpportunityStatus, number> = {
  ENTRY: 0,
  WAIT: 1,
  VETO: 2,
  OFFLINE: 3,
};

/**
 * A current market quote alone is NOT a recommendation. All displayed entries
 * must belong to a fresh, unexpired Trade Admission decision with an owner.
 * An expired or conflicting decision cannot be promoted by a saved snapshot.
 */
export function classifyOpportunity(snapshot: OpportunityEvidence, now: number): OpportunityStatus {
  if (
    !isCurrentDecision(snapshot, now) ||
    snapshot.priceState !== "LIVE" ||
    snapshot.decision.conflict ||
    !snapshot.decision.evidenceId ||
    snapshot.decision.observedAt !== snapshot.updatedAt ||
    snapshot.decision.source === "NONE"
  ) return "OFFLINE";

  const expiry = snapshot.decision.expiresAt;
  if (expiry !== null && (!Number.isFinite(expiry) || expiry <= now)) return "OFFLINE";

  if (snapshot.state === "ENTER_LONG" || snapshot.state === "ENTER_SHORT") {
    if (
      expiry === null ||
      snapshot.decision.source !== "ADMISSION" ||
      snapshot.decision.admission?.action !== snapshot.state ||
      snapshot.decision.admission.symbol.toUpperCase() !== snapshot.symbol.toUpperCase()
    ) return "OFFLINE";
    return "ENTRY";
  }
  if (snapshot.state === "WAIT") return "WAIT";
  if (snapshot.state === "VETO") return "VETO";
  return "OFFLINE";
}

/** Ranking is by actual published state and observation time, never fabricated P&L or edge. */
export function rankOpportunities<T extends OpportunityEvidence>(
  snapshots: readonly T[],
  now: number,
  sort: OpportunitySort = "priority",
): OpportunityItem<T>[] {
  const items = snapshots.map((snapshot) => ({
    snapshot,
    status: classifyOpportunity(snapshot, now),
  }));
  return items.sort((a, b) => {
    const aTime = a.status === "OFFLINE" ? 0 : a.snapshot.updatedAt;
    const bTime = b.status === "OFFLINE" ? 0 : b.snapshot.updatedAt;
    const primary = sort === "recent"
      ? bTime - aTime || PRIORITY[a.status] - PRIORITY[b.status]
      : PRIORITY[a.status] - PRIORITY[b.status] || bTime - aTime;
    return primary || a.snapshot.symbol.localeCompare(b.snapshot.symbol);
  });
}

export function filterOpportunities<T extends OpportunityEvidence>(
  items: readonly OpportunityItem<T>[],
  filter: OpportunityFilter,
  query = "",
): OpportunityItem<T>[] {
  const match = query.trim().toUpperCase();
  return items.filter(({ snapshot, status }) =>
    (!match || snapshot.symbol.toUpperCase().includes(match)) &&
    (filter === "all" ||
      (filter === "entries" && status === "ENTRY") ||
      (filter === "watching" && status === "WAIT") ||
      (filter === "blocked" && status === "VETO"))
  );
}

/** A notification is never a prediction: only newly published, valid entry evidence. */
export function isNewVerifiedEntry(
  snapshot: OpportunityEvidence,
  now: number,
  armedAt: number,
): boolean {
  return Number.isFinite(armedAt) && armedAt > 0
    && snapshot.updatedAt > armedAt
    && classifyOpportunity(snapshot, now) === "ENTRY";
}
