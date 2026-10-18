import { useCallback, useEffect, useState } from "react";
import type { MarketSnapshot } from "@/domain/trading";
import type { DiscoveryScan } from "@/domain/market-discovery";
import {
  advanceDiscoveryStudy, discoveryStudySummary, parseDiscoveryStudy,
  type DiscoveryForwardCase,
} from "@/domain/discovery-forward-study";

const STORAGE_KEY = "veto:discovery-prospective-cases:v1";
const OPT_IN_KEY = "veto:discovery-prospective-opt-in:v1";

function readSaved() {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "[]");
    return parseDiscoveryStudy(parsed, Date.now());
  } catch { return []; }
}

/**
 * Browser-local experiment only. No DB writes or server backfill. Leaving this
 * page closed yields missing follow-ups, not manufactured future outcomes.
 */
export function useDiscoveryProspectiveStudy(scan: DiscoveryScan, markets: MarketSnapshot[], connection: string, now: number) {
  const [cases, setCases] = useState<DiscoveryForwardCase[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [collecting, setCollecting] = useState(false);
  const [storageOk, setStorageOk] = useState(true);

  useEffect(() => {
    setCases(readSaved());
    try { setCollecting(window.localStorage.getItem(OPT_IN_KEY) === "enabled"); }
    catch { setStorageOk(false); }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded || !storageOk) return;
    setCases(previous => {
      const next = advanceDiscoveryStudy(previous, scan, markets, connection, now, collecting);
      const unchanged = next.length === previous.length && next.every((item,index) =>
        item === previous[index] ||
        (item.id === previous[index]?.id &&
          item.status === previous[index]?.status &&
          item.measuredAt === previous[index]?.measuredAt));
      return unchanged ? previous : next;
    });
  }, [loaded, storageOk, scan, markets, connection, now, collecting]);

  useEffect(() => {
    if (!loaded || !storageOk) return;
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cases)); }
    catch { setStorageOk(false); setCollecting(false); }
  }, [cases, loaded, storageOk]);

  const toggle = useCallback(() => {
    if (!storageOk) return;
    const next = !collecting;
    try {
      window.localStorage.setItem(OPT_IN_KEY, next ? "enabled" : "disabled");
      setCollecting(next);
    } catch {
      setStorageOk(false);
      setCollecting(false);
    }
  }, [collecting, storageOk]);

  return { cases, summary: discoveryStudySummary(cases),
    collecting: loaded && collecting && storageOk, loaded, storageOk, toggle };
}
