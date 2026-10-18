import { useCallback, useEffect, useState } from "react";
import { classifyOpportunity, type OpportunityEvidence } from "@/domain/live-opportunity-radar";

const PREF_KEY = "veto:live-entry-alerts:v1";
const NOTIFIED_PREFIX = "veto:live-entry-notified:v1:";
type SavedPreference = { enabled: boolean; armedAt: number };

function readPreference(): SavedPreference {
  if (typeof window === "undefined") return { enabled: false, armedAt: 0 };
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(PREF_KEY) || "null");
    if (parsed && typeof parsed === "object") {
      const value = parsed as Partial<SavedPreference>;
      if (value.enabled === true && typeof value.armedAt === "number" &&
        Number.isFinite(value.armedAt) && value.armedAt > 0 && value.armedAt <= Date.now()) {
        return { enabled: true, armedAt: value.armedAt };
      }
    }
  } catch {
    // Preferences are optional; never block the radar.
  }
  return { enabled: false, armedAt: 0 };
}

function savePreference(value: SavedPreference) {
  try { window.localStorage.setItem(PREF_KEY, JSON.stringify(value)); } catch { /* optional */ }
}

/** Never notify on a price tick, cached entry, replay, WAIT or unverified admission. */
export function isNewVerifiedEntry(
  snapshot: OpportunityEvidence,
  now: number,
  armedAt: number,
): boolean {
  return Number.isFinite(armedAt) && armedAt > 0
    && snapshot.updatedAt > armedAt
    && classifyOpportunity(snapshot, now) === "ENTRY";
}

export function useLiveEntryAlerts(snapshots: OpportunityEvidence[], now: number, ru: boolean) {
  const [pref, setPref] = useState<SavedPreference>(readPreference);
  const [notice, setNotice] = useState<"idle" | "unsupported" | "denied" | "error">("idle");
  const supported = typeof window !== "undefined" && window.isSecureContext && "Notification" in window;
  const permission = supported ? Notification.permission : "default";
  const enabled = supported && pref.enabled && permission === "granted";

  const toggle = useCallback(async () => {
    if (enabled) {
      const next = { enabled: false, armedAt: 0 };
      setPref(next); savePreference(next); setNotice("idle");
      return;
    }
    if (!supported) { setNotice("unsupported"); return; }
    try {
      const result = await Notification.requestPermission();
      if (result !== "granted") { setNotice("denied"); return; }
      // Start AFTER explicit opt-in. We never replay an already-visible entry.
      const next = { enabled: true, armedAt: Date.now() };
      setPref(next); savePreference(next); setNotice("idle");
    } catch {
      setNotice("error");
    }
  }, [enabled, supported]);

  useEffect(() => {
    if (!enabled) return;
    for (const snapshot of snapshots) {
      if (!isNewVerifiedEntry(snapshot, now, pref.armedAt)) continue;
      const id = snapshot.decision.evidenceId;
      if (!id) continue;
      const key = NOTIFIED_PREFIX + snapshot.symbol.toUpperCase();
      try {
        if (window.localStorage.getItem(key) === id) continue;
        // Persist receipt before invoking browser notification to avoid duplicate rerenders.
        window.localStorage.setItem(key, id);
      } catch {
        // Without a durable receipt we cannot guarantee deduplication. Do not spam.
        continue;
      }
      try {
        const direction = snapshot.state === "ENTER_SHORT" ? "SHORT" : "LONG";
        const title = "VETO NOW · " + snapshot.symbol + " " + direction;
        const body = ru
          ? "Новый подтверждённый рыночный допуск. Перед сделкой проверьте портфель и риск."
          : "New verified market admission. Check portfolio and risk before any trade.";
        new Notification(title, { body, tag: "veto-entry-" + snapshot.symbol });
      } catch {
        // Browser may block notifications even after permission is granted.
      }
    }
  }, [enabled, now, pref.armedAt, ru, snapshots]);

  return { enabled, supported, permission, notice, toggle };
}
