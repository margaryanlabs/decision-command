import { useCallback, useEffect, useMemo, useState } from "react";
import { useConsolidatedAccounts } from "@/data/account/use-consolidated-accounts";
import { getConfiguredVenueLedger, type VenueLedgerResult } from "@/data/account/consolidated-ledger.rpc";
import { ledgerFromAccounts, mergeLedgerEvents, summarizeLedger } from "@/domain/consolidated-ledger";

export function useConsolidatedLedger() {
  const accounts = useConsolidatedAccounts();
  const [serverLedger, setServerLedger] = useState<VenueLedgerResult[]>([]);
  const [status, setStatus] = useState<"LOADING" | "LIVE" | "ERROR">("LOADING");
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setStatus("LOADING"); setError(null);
    try { setServerLedger(await getConfiguredVenueLedger()); setStatus("LIVE"); }
    catch (cause) { setStatus("ERROR"); setError(cause instanceof Error ? cause.message : "Unable to load consolidated ledger"); }
  }, []);

  useEffect(() => { void refresh(); const timer = window.setInterval(() => void refresh(), 60_000); return () => window.clearInterval(timer); }, [refresh]);

  const accountEvents = useMemo(() => ledgerFromAccounts(accounts.accounts), [accounts.accounts]);
  const venueEvents = useMemo(() => serverLedger.flatMap((result) => result.ok ? result.events : []), [serverLedger]);
  const events = useMemo(() => mergeLedgerEvents(accountEvents, venueEvents), [accountEvents, venueEvents]);
  const summary = useMemo(() => summarizeLedger(events), [events]);

  return { ...accounts, events, summary, serverLedger, ledgerStatus: status, ledgerError: error, refreshLedger: refresh };
}
