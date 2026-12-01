import { useCallback, useEffect, useRef, useState } from "react";
import type { DiscoveryScan } from "@/domain/market-discovery";

const PREF_KEY = "veto:discovery-alert-opt-in:v1";
const RECEIPT_PREFIX = "veto:discovery-alert-receipt:v1:";
const COOLDOWN_MS = 30 * 60_000;

type Pref = { enabled: boolean; armedAt: number };
function readPref(): Pref {
  try {
    const item: unknown = JSON.parse(localStorage.getItem(PREF_KEY) ?? "null");
    if (item && typeof item === "object" && (item as Pref).enabled === true) {
      const armedAt = (item as Pref).armedAt;
      if (typeof armedAt === "number" && armedAt > 0 && armedAt <= Date.now())
        return { enabled: true, armedAt };
    }
  } catch { /* Local state is optional. */ }
  return { enabled: false, armedAt: 0 };
}
function writePref(next: Pref) {
  try { localStorage.setItem(PREF_KEY, JSON.stringify(next)); } catch { /* optional */ }
}

/**
 * Page-local discovery alerts. Research observations never grant order authority.
 * Snapshot-on-open is a baseline, not a "new" event. Notification requires
 * explicit consent, a newly appearing anomaly, and a durable cooldown receipt.
 */
export function useMarketDiscoveryAlerts(scan: DiscoveryScan) {
  const [pref, setPref] = useState<Pref>({ enabled: false, armedAt: 0 });
  const [mounted, setMounted] = useState(false);
  const [notice, setNotice] = useState<"idle" | "denied" | "unsupported" | "error">("idle");
  const seen = useRef<Set<string>>(new Set());
  const established = useRef(false);

  useEffect(() => {
    setMounted(true);
    setPref(readPref());
  }, []);
  const supported = mounted && typeof window !== "undefined" &&
    window.isSecureContext && "Notification" in window;
  const enabled = supported && pref.enabled && Notification.permission === "granted";

  const toggle = useCallback(async () => {
    if (enabled) {
      const next = { enabled: false, armedAt: 0 };
      setPref(next); writePref(next); setNotice("idle"); return;
    }
    if (!supported) { setNotice("unsupported"); return; }
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") { setNotice("denied"); return; }
      const next = { enabled: true, armedAt: Date.now() };
      // Enabling notifications never replays cards already displayed.
      seen.current = new Set(scan.observations.map(item => item.id));
      setPref(next); writePref(next); setNotice("idle");
    } catch { setNotice("error"); }
  }, [enabled, supported, scan.observations]);

  useEffect(() => {
    // A missing provider is not a zero-anomaly result. Do not clear the
    // baseline during reconnect, otherwise a stale observation could replay.
    if (scan.status === "INSUFFICIENT") return;
    const current = new Set(scan.observations.map(item => item.id));
    if (!established.current) {
      seen.current = current;
      established.current = true;
      return;
    }
    for (const observation of scan.observations) {
      if (!enabled || seen.current.has(observation.id)) continue;
      if (observation.observedAt <= pref.armedAt ||
        observation.contextAgeMs < 0 || observation.contextAgeMs > 45_000) continue;
      const key = RECEIPT_PREFIX + observation.id;
      try {
        const last = Number(localStorage.getItem(key) ?? 0);
        if (Number.isFinite(last) && last > 0 && scan.evaluatedAt - last < COOLDOWN_MS) continue;
        localStorage.setItem(key, String(scan.evaluatedAt));
      } catch {
        // No receipt means no safe deduplication.
        continue;
      }
      try {
        new Notification("VETO / " + observation.symbol + " · research anomaly", {
          body: observation.pattern.replaceAll("_", " ") +
            ". Observed market anomaly only. Not an entry recommendation.",
          tag: "veto-discovery-" + observation.id,
        });
      } catch { /* Browser may still suppress notifications. */ }
    }
    seen.current = current;
  }, [enabled, pref.armedAt, scan]);

  return { enabled, supported, notice, toggle };
}
