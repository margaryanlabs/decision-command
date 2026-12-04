import {
  isScenarioWatchArchive,
  type ScenarioWatch,
} from "./veto-charts-scenario-watch.ts";

/** Only the tiny storage interface is needed: deterministic test doubles and
 * browsers use the same validation rules. This is not a signed server ledger. */
/** One canonical device-only key for terminal and account views. Not a user-scoped server record. */
export const VETO_WATCH_STORAGE_KEY = "veto-charts-scenario-watches-v1" as const;
/** Legacy bytes have no verifiable owner. Never assign them to a newly
 * authenticated account or silently import them into the guest namespace.
 * Browser isolation is a UI boundary, not encryption or server RLS. */
export function watchArchiveKey(owner:string|null):string{
  return owner===null||owner==="guest"
    ? VETO_WATCH_STORAGE_KEY+":v2:guest"
    : VETO_WATCH_STORAGE_KEY+":v2:account:"+encodeURIComponent(owner);
}

export const VETO_WATCH_ARCHIVE_LIMIT = 10 as const;
export type WatchArchiveStore = Pick<Storage, "getItem" | "setItem">;
export type WatchArchiveFailure = "UNAVAILABLE" | "CORRUPT" | "CONFLICT" | "INVALID";
export type WatchArchiveRead =
  | { ok: true; raw: string | null; watches: ScenarioWatch[] }
  | { ok: false; reason: WatchArchiveFailure };
export type WatchArchiveWrite =
  | { ok: true; raw: string }
  | { ok: false; reason: WatchArchiveFailure };

/** Null is a genuinely absent archive; empty-string is corrupt user data.
 * Never repair or overwrite an unknown future storage schema automatically. */
export function readWatchArchive(
  store: WatchArchiveStore,
  key: string,
  limit: number,
): WatchArchiveRead {
  try {
    const raw = store.getItem(key);
    const parsed: unknown = raw === null ? [] : JSON.parse(raw);
    if (!isScenarioWatchArchive(parsed, limit)) return { ok: false, reason: "CORRUPT" };
    return { ok: true, raw, watches: parsed };
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof SyntaxError ? "CORRUPT" : "UNAVAILABLE",
    };
  }
}

/** A storage event only applies to the same localStorage area and key.
 * Caller injects the storage getter because it may itself throw SecurityError
 * after browser permissions change mid-session.
 * This does NOT make cross-tab localStorage writes transactional. */
export function classifyWatchArchiveStorageEvent(
  event: Pick<StorageEvent, "storageArea" | "key" | "newValue">,
  getStorage: () => Storage,
  key: string,
  observedRaw: string | null,
): "IGNORE" | "CONFLICT" | "UNAVAILABLE" {
  try {
    const storage = getStorage();
    if (!storage) return "UNAVAILABLE";
    if (event.storageArea !== storage ||
        (event.key !== key && event.key !== null)) return "IGNORE";
    // A clear() event has a null key and invalidates the observed archive.
    return event.key === null || event.newValue !== observedRaw
      ? "CONFLICT" : "IGNORE";
  } catch {
    return "UNAVAILABLE";
  }
}

/** Optimistic conflict protection for multiple open tabs.
 * All writes must be validated and be based on the last observed raw bytes.
 * This cannot replace a server-side transactional storage system, but it
 * prevents ordinary stale tabs from silently overwriting another tab. */
export function writeWatchArchive(
  store: WatchArchiveStore,
  key: string,
  expectedRaw: string | null,
  next: readonly ScenarioWatch[],
  limit: number,
): WatchArchiveWrite {
  if (!isScenarioWatchArchive(next, limit)) return { ok: false, reason: "INVALID" };
  let raw: string;
  try {
    if (store.getItem(key) !== expectedRaw) return { ok: false, reason: "CONFLICT" };
    raw = JSON.stringify(next);
    store.setItem(key, raw);
    // Verify the acknowledged bytes, not just the absence of exceptions.
    if (store.getItem(key) !== raw) return { ok: false, reason: "UNAVAILABLE" };
    return { ok: true, raw };
  } catch {
    return { ok: false, reason: "UNAVAILABLE" };
  }
}
