import { parseDecisionMemory, type DecisionMemory } from "@/domain/decision-memory-presentation";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import { usePublicEvidence } from "./use-public-evidence";

export function useDecisionMemory(symbol = "BTC") {
  const upper = symbol.toUpperCase();
  const filter = "?symbol=eq." + encodeURIComponent(upper);
  const source = usePublicEvidence<Record<string, unknown>>(
    "/veto_decision_memory" + filter + "&select=*&order=observed_at.desc&limit=5",
    10_000,
  );
  const now = useEvidenceClock();
  const snapshots = source.rows
    .map((row) => parseDecisionMemory(row, upper, now))
    .filter((row): row is DecisionMemory => row !== null);

  return {
    memory: snapshots[0] ?? null,
    snapshots,
    transport: source.transport,
    integrityRejected: source.rows.length > 0 && snapshots.length === 0,
    error: source.error,
  };
}
