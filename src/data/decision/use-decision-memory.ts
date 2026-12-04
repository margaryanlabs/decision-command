import { useEffect, useMemo, useState } from "react";
import type { ConsolidatedLedgerEvent } from "@/domain/consolidated-ledger";
import { loadDecisionMemory, reconcileDecisionMemory, saveDecisionMemory, type DecisionMemoryRecord } from "@/domain/decision-memory";
export function useDecisionMemory(events: ConsolidatedLedgerEvent[]) {
  const [records, setRecords] = useState<DecisionMemoryRecord[]>(() => loadDecisionMemory());
  // Ownerless legacy local records must not be combined with cloud data.
  const cloudState = "LOCAL" as const;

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
