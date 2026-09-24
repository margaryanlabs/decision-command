import { useCallback, useEffect, useMemo, useState } from "react";
import { useHyperliquidAccount } from "@/data/account/use-hyperliquid-account";
import { normalizeHyperliquidAccount, type UnifiedAccountSnapshot } from "@/domain/unified-account";
import { calculateConsolidatedRisk } from "@/domain/consolidated-risk";
import { getConfiguredReadOnlyAccounts, type ConfiguredAccountResult } from "@/data/account/read-only-accounts.rpc";

const ACCOUNT_EVIDENCE_MAX_AGE_MS = 90_000;

export type PortfolioEvidenceStatus = "FRESH" | "REFRESHING" | "DEGRADED" | "STALE" | "UNAVAILABLE";

export function useConsolidatedAccounts() {
  const hyper = useHyperliquidAccount();
  const [serverAccounts, setServerAccounts] = useState<ConfiguredAccountResult[]>([]);
  const [serverStatus, setServerStatus] = useState<"LOADING" | "LIVE" | "ERROR">("LOADING");
  const [serverError, setServerError] = useState<string | null>(null);

  const refreshServerAccounts = useCallback(async () => {
    setServerStatus("LOADING");
    setServerError(null);
    try {
      const next = await getConfiguredReadOnlyAccounts();
      setServerAccounts(next);
      setServerStatus("LIVE");
    } catch (error) {
      // Keep the last confirmed snapshots. A transport failure is not zero exposure.
      setServerStatus("ERROR");
      setServerError(error instanceof Error ? error.message : "Unable to load server accounts");
    }
  }, []);

  useEffect(() => {
    void refreshServerAccounts();
    const timer = window.setInterval(() => void refreshServerAccounts(), 30_000);
    return () => window.clearInterval(timer);
  }, [refreshServerAccounts]);

  const accounts = useMemo(() => {
    const next: UnifiedAccountSnapshot[] = serverAccounts.flatMap((result) =>
      result.ok && result.snapshot ? [result.snapshot] : [],
    );
    if (hyper.snapshot) next.unshift(normalizeHyperliquidAccount(hyper.snapshot));
    return next;
  }, [hyper.snapshot, serverAccounts]);

  const now = Date.now();
  const freshServerSnapshots = serverAccounts.filter(
    (result) =>
      result.ok &&
      result.snapshot &&
      serverStatus !== "ERROR" &&
      now - result.snapshot.fetchedAt <= ACCOUNT_EVIDENCE_MAX_AGE_MS,
  ).length;
  const staleServerSnapshots = serverAccounts.filter(
    (result) =>
      result.ok &&
      result.snapshot &&
      (serverStatus === "ERROR" || now - result.snapshot.fetchedAt > ACCOUNT_EVIDENCE_MAX_AGE_MS),
  ).length;
  const hyperFresh =
    Boolean(hyper.snapshot) &&
    hyper.status === "LIVE" &&
    now - (hyper.snapshot?.fetchedAt ?? 0) <= ACCOUNT_EVIDENCE_MAX_AGE_MS;
  const hyperStale = Boolean(hyper.snapshot) && !hyperFresh;
  const freshSources = freshServerSnapshots + (hyperFresh ? 1 : 0);
  const staleSources = staleServerSnapshots + (hyperStale ? 1 : 0);
  const portfolioEvidenceStatus: PortfolioEvidenceStatus =
    freshSources > 0 && staleSources === 0
      ? serverStatus === "LOADING" || hyper.status === "LOADING"
        ? "REFRESHING"
        : "FRESH"
      : freshSources > 0
        ? "DEGRADED"
        : staleSources > 0
          ? "STALE"
          : "UNAVAILABLE";

  const risk = useMemo(() => calculateConsolidatedRisk(accounts), [accounts]);
  const configuredVenues = serverAccounts.filter((x) => x.configured).length + (hyper.valid ? 1 : 0);
  const liveVenues = accounts.length;
  const technicalErrors = [
    serverError,
    ...serverAccounts.flatMap((item) => item.error ? [`${item.venue}: ${item.error}`] : []),
    hyper.error ? `hyperliquid: ${hyper.error}` : null,
  ].filter((value): value is string => Boolean(value));

  return {
    hyper,
    serverAccounts,
    serverStatus,
    serverError,
    refreshServerAccounts,
    accounts,
    risk,
    configuredVenues,
    liveVenues,
    portfolioEvidenceStatus,
    portfolioEvidenceFresh: portfolioEvidenceStatus === "FRESH",
    freshSources,
    staleSources,
    technicalErrors,
  };
}
