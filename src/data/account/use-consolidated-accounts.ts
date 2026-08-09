import { useCallback, useEffect, useMemo, useState } from "react";
import { useHyperliquidAccount } from "@/data/account/use-hyperliquid-account";
import { normalizeHyperliquidAccount, type UnifiedAccountSnapshot } from "@/domain/unified-account";
import { calculateConsolidatedRisk } from "@/domain/consolidated-risk";
import { getConfiguredReadOnlyAccounts, type ConfiguredAccountResult } from "@/data/account/read-only-accounts.rpc";

export function useConsolidatedAccounts() {
  const hyper = useHyperliquidAccount();
  const [serverAccounts, setServerAccounts] = useState<ConfiguredAccountResult[]>([]);
  const [serverStatus, setServerStatus] = useState<"LOADING" | "LIVE" | "ERROR">("LOADING");
  const [serverError, setServerError] = useState<string | null>(null);

  const refreshServerAccounts = useCallback(async () => {
    setServerStatus("LOADING"); setServerError(null);
    try { const next = await getConfiguredReadOnlyAccounts(); setServerAccounts(next); setServerStatus("LIVE"); }
    catch (error) { setServerStatus("ERROR"); setServerError(error instanceof Error ? error.message : "Unable to load server accounts"); }
  }, []);

  useEffect(() => { void refreshServerAccounts(); const timer = window.setInterval(() => void refreshServerAccounts(), 30_000); return () => window.clearInterval(timer); }, [refreshServerAccounts]);

  const accounts = useMemo(() => {
    const next: UnifiedAccountSnapshot[] = serverAccounts.flatMap((result) => result.ok && result.snapshot ? [result.snapshot] : []);
    if (hyper.snapshot) next.unshift(normalizeHyperliquidAccount(hyper.snapshot));
    return next;
  }, [hyper.snapshot, serverAccounts]);

  const risk = useMemo(() => calculateConsolidatedRisk(accounts), [accounts]);
  const configuredVenues = serverAccounts.filter((x) => x.configured).length + (hyper.valid ? 1 : 0);
  const liveVenues = serverAccounts.filter((x) => x.ok).length + (hyper.snapshot ? 1 : 0);

  return { hyper, serverAccounts, serverStatus, serverError, refreshServerAccounts, accounts, risk, configuredVenues, liveVenues };
}
