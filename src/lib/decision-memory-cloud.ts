import type { DecisionMemoryRecord } from "@/domain/decision-memory";
import { supabase } from "@/lib/supabase";

const USER_DECISION_MEMORY_TABLE = "veto_user_decision_memory";

function toIso(value?: number) {
  return typeof value === "number" ? new Date(value).toISOString() : null;
}

function toRow(userId: string, record: DecisionMemoryRecord) {
  return {
    user_id: userId,
    decision_id: record.id,
    created_at: new Date(record.createdAt).toISOString(),
    symbol: record.symbol,
    side: record.side,
    verdict: record.verdict,
    decision_score: record.decisionScore ?? null,
    planned_notional_usd: record.plannedNotionalUsd ?? null,
    planned_risk_usd: record.plannedRiskUsd ?? null,
    primary_venue: record.primaryVenue ?? null,
    backup_venue: record.backupVenue ?? null,
    route_score: record.routeScore ?? null,
    reasons: record.reasons,
    evidence: record.evidence,
    executed_at: toIso(record.executedAt),
    closed_at: toIso(record.closedAt),
    realized_pnl_usd: record.realizedPnlUsd ?? null,
    fees_usd: record.feesUsd ?? null,
    funding_usd: record.fundingUsd ?? null,
    outcome: record.outcome,
    updated_at: new Date().toISOString(),
  };
}

export async function mirrorDecisionMemoryToCloud(records: DecisionMemoryRecord[]) {
  if (!supabase || !records.length) return { synced: 0, reason: "UNAVAILABLE" as const };
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { synced: 0, reason: "SIGNED_OUT" as const };
  const { error } = await supabase
    .from(USER_DECISION_MEMORY_TABLE)
    .upsert(records.map((record) => toRow(user.id, record)), { onConflict: "user_id,decision_id" });
  if (error) throw error;
  return { synced: records.length, reason: "SYNCED" as const };
}

export async function loadDecisionMemoryFromCloud(): Promise<DecisionMemoryRecord[]> {
  if (!supabase) return [];
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return [];
  const { data, error } = await supabase
    .from(USER_DECISION_MEMORY_TABLE)
    .select("decision_id,created_at,symbol,side,verdict,decision_score,planned_notional_usd,planned_risk_usd,primary_venue,backup_venue,route_score,reasons,evidence,executed_at,closed_at,realized_pnl_usd,fees_usd,funding_usd,outcome")
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .limit(500);
  if (error) throw error;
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
