import { useEffect, useMemo, useState } from "react";
import type { ConsolidatedLedgerEvent } from "@/domain/consolidated-ledger";
import { loadDecisionMemory, reconcileDecisionMemory, saveDecisionMemory, type DecisionMemoryRecord } from "@/domain/decision-memory";
import { loadDecisionMemoryFromCloud } from "@/lib/decision-memory-cloud";

function mergeDecisionMemory(local: DecisionMemoryRecord[], cloud: DecisionMemoryRecord[]) {
  const byId = new Map<string, DecisionMemoryRecord>();
  for (const record of [...local, ...cloud]) {
    const previous = byId.get(record.id);
    if (!previous) { byId.set(record.id, record); continue; }
    const previousFreshness = previous.closedAt ?? previous.executedAt ?? previous.createdAt;
    const nextFreshness = record.closedAt ?? record.executedAt ?? record.createdAt;
    byId.set(record.id, nextFreshness >= previousFreshness ? record : previous);
  }
  return [...byId.values()].sort((a, b) => a.createdAt - b.createdAt).slice(-500);
}

export function useDecisionMemory(events: ConsolidatedLedgerEvent[]) {
  const [records, setRecords] = useState<DecisionMemoryRecord[]>(() => loadDecisionMemory());
  const [cloudState, setCloudState] = useState<"LOCAL" | "SYNCING" | "SYNCED" | "UNAVAILABLE">("LOCAL");

  useEffect(() => {
    let cancelled = false;
    setCloudState("SYNCING");
    void loadDecisionMemoryFromCloud()
      .then((cloud) => {
        if (cancelled) return;
        const merged = mergeDecisionMemory(loadDecisionMemory(), cloud);
        saveDecisionMemory(merged);
        setRecords(merged);
        setCloudState(cloud.length ? "SYNCED" : "LOCAL");
      })
      .catch(() => { if (!cancelled) setCloudState("UNAVAILABLE"); });
    return () => { cancelled = true; };
  }, []);

  const reconciled = useMemo(() => reconcileDecisionMemory(records, events), [records, events]);

  useEffect(() => {
    const before = JSON.stringify(records);
    const after = JSON.stringify(reconciled);
    if (before === after) return;
    saveDecisionMemory(reconciled);
    setRecords(reconciled);
  }, [records, reconciled]);

  return { records: reconciled, cloudState };
}
