import type { DecisionMemoryRecord } from "@/domain/decision-memory";
import { supabase } from "@/lib/supabase";

const USER_DECISION_MEMORY_TABLE = "veto_user_decision_memory";

/** Legacy records carry no owner provenance. Never assign the current
 * authenticated user to arbitrary browser records. Keep existing cloud rows
 * intact until an owner-scoped migration and explicit write contract exist. */
export async function mirrorDecisionMemoryToCloud(_records: DecisionMemoryRecord[]) {
  return { synced: 0, reason: "UNAVAILABLE" as const };
}

export async function loadDecisionMemoryFromCloud(): Promise<DecisionMemoryRecord[]> {
  if (!supabase) return [];
  const { data: { user }, error: identityError } = await supabase.auth.getUser();
  if (identityError || !user) return [];
  const { data, error } = await supabase
    .from(USER_DECISION_MEMORY_TABLE)
    .select("decision_id,created_at,symbol,side,verdict,decision_score,planned_notional_usd,planned_risk_usd,primary_venue,backup_venue,route_score,reasons,evidence,executed_at,closed_at,realized_pnl_usd,fees_usd,funding_usd,outcome")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .limit(500);
  if (error) throw error;
  const { data: { user: verified }, error: verifyError } = await supabase.auth.getUser();
  if (verifyError || !verified || verified.id !== user.id) return [];
  return (data ?? []).map((row) => ({
    id: row.decision_id,
    createdAt: new Date(row.created_at).getTime(),
    symbol: row.symbol,
    side: row.side,
    verdict: row.verdict,
    decisionScore: row.decision_score ?? undefined,
    plannedNotionalUsd: row.planned_notional_usd ?? undefined,
    plannedRiskUsd: row.planned_risk_usd ?? undefined,
    primaryVenue: row.primary_venue ?? null,
    backupVenue: row.backup_venue ?? null,
    routeScore: row.route_score ?? undefined,
    reasons: Array.isArray(row.reasons) ? row.reasons : [],
    evidence: Array.isArray(row.evidence) ? row.evidence : [],
    executedAt: row.executed_at ? new Date(row.executed_at).getTime() : undefined,
    closedAt: row.closed_at ? new Date(row.closed_at).getTime() : undefined,
    realizedPnlUsd: row.realized_pnl_usd ?? undefined,
    feesUsd: row.fees_usd ?? undefined,
    fundingUsd: row.funding_usd ?? undefined,
    outcome: row.outcome,
  })) as DecisionMemoryRecord[];
}
