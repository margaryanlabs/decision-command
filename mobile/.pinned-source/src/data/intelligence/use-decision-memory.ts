import { parseDecisionMemory } from "@/domain/decision-memory-presentation";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import { usePublicEvidence } from "./use-public-evidence";

export function useDecisionMemory(symbol = "BTC") {
  const upper = symbol.toUpperCase();
  const filter = "?symbol=eq." + encodeURIComponent(upper);
  const source = usePublicEvidence<Record<string, unknown>>(
    "/veto_decision_memory" + filter + "&select=*&order=observed_at.desc&limit=1",
    10_000,
  );
  const now = useEvidenceClock();
  const latest = source.rows[0] ?? null;
  const rawExpiry =
    typeof latest?.["valid_until"] === "string"
      ? Date.parse(latest["valid_until"])
      : Number.NaN;
  const expired = latest !== null && Number.isFinite(rawExpiry) && rawExpiry <= now;
  const memory = latest ? parseDecisionMemory(latest, upper, now) : null;

  return {
    memory,
    snapshots: memory ? [memory] : [],
    transport: source.transport,
    expired,
    integrityRejected: latest !== null && memory === null && !expired,
    error: source.error,
  };
}
