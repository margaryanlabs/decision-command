import { useEffect } from "react";
import { loadDecisionMemory, saveDecisionMemory, type DecisionMemoryRecord } from "@/domain/decision-memory";
import { loadDecisionMemoryFromCloud } from "@/lib/decision-memory-cloud";

function freshness(record: DecisionMemoryRecord) {
  return record.closedAt ?? record.executedAt ?? record.createdAt;
}

function merge(local: DecisionMemoryRecord[], cloud: DecisionMemoryRecord[]) {
  const byId = new Map<string, DecisionMemoryRecord>();
  for (const record of [...local, ...cloud]) {
    const previous = byId.get(record.id);
    if (!previous || freshness(record) >= freshness(previous)) byId.set(record.id, record);
  }
  return [...byId.values()].sort((a, b) => a.createdAt - b.createdAt).slice(-500);
}

export function CloudMemoryHydrator() {
  useEffect(() => {
    let cancelled = false;
    void loadDecisionMemoryFromCloud()
      .then((cloud) => {
        if (cancelled || !cloud.length) return;
        saveDecisionMemory(merge(loadDecisionMemory(), cloud));
        if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("veto:decision-memory-hydrated"));
      })
      .catch(() => undefined);
    return () => { cancelled = true; };
  }, []);
  return null;
}
