import type { DecisionSnapshot } from "@/domain/decision-attribution";

const STORAGE_KEY = "moneyset.decision.snapshots.v1";
const MAX_ITEMS = 500;

export function loadDecisionSnapshots(): DecisionSnapshot[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is DecisionSnapshot => Boolean(item?.id && item?.symbol && item?.createdAt));
  } catch {
    return [];
  }
}

export function saveDecisionSnapshot(snapshot: DecisionSnapshot) {
  if (typeof window === "undefined") return;
  const current = loadDecisionSnapshots().filter((item) => item.id !== snapshot.id);
  const next = [snapshot, ...current].sort((a, b) => b.createdAt - a.createdAt).slice(0, MAX_ITEMS);
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
}

export function clearDecisionSnapshots() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEY);
}
