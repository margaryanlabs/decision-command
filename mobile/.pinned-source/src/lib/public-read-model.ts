import { resolvePublicSupabaseConfig } from "./supabase-public-config";
import { acquirePublicReadPermit, notePublicReadOverload, notePublicReadSuccess } from "./read-model-pressure";

export type PublicReadModelTransport = "MISSING_ENV" | "CONNECTING" | "LIVE" | "EMPTY" | "DEGRADED";

const { url: rawUrl, publishableKey: rawKey } = resolvePublicSupabaseConfig(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
);

export const publicReadModelConfigured = Boolean(rawUrl && rawKey);

export function getPublicReadModelConfig() {
  if (!rawUrl || !rawKey) return null;
  return { url: rawUrl.replace(/\/$/, ""), key: rawKey };
}

/**
 * Bounded recovery for read-only public evidence. Only transient connectivity,
 * 429 and 5xx are eligible; auth/RLS/404/invalid JSON fail immediately.
 * React Query still owns deduplication and cache. No unsafe stale promotion.
 */
export async function fetchPublicReadModelRows<T>(
  pathAndQuery: string,
  signal: AbortSignal,
): Promise<T[]> {
  const config = getPublicReadModelConfig();
  if (!config) throw new Error("SUPABASE_ENV_MISSING");
  const path = pathAndQuery.startsWith("/") ? pathAndQuery : `/${pathAndQuery}`;
  // A timeout in a large historical/secondary query must not open the circuit
  // for heartbeat, safety, market state, and live admission snapshots.
  const secondaryHistoryRead = /^\/veto_(?:live_decision_history|decision_memory)(?:\?|$)/.test(path);
  const endpoint = `${config.url}/rest/v1${path}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (signal.aborted) throw signal.reason ?? new Error("READ_MODEL_ABORTED");
    const release = await acquirePublicReadPermit(signal);
    try {
      const response = await fetch(endpoint, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(8_000)]),
        headers: {
          apikey: config.key,
          ...(config.key.startsWith("eyJ") ? { Authorization: `Bearer ${config.key}` } : {}),
        },
      });
      // Permissions, routing or bad schema are not connection blips.
      if (!response.ok) {
        if (response.status === 429 || response.status >= 500) {
          // A loaded DB needs less work, not a wave of immediate retries.
          if (!secondaryHistoryRead) notePublicReadOverload();
        }
        throw new Error(`READ_MODEL_HTTP_${response.status}`);
      }
      const data: unknown = await response.json();
      if (!Array.isArray(data) || data.some((row) => !row || typeof row !== "object" || Array.isArray(row))) {
        throw new Error("READ_MODEL_INVALID_PAYLOAD");
      }
      notePublicReadSuccess();
      return data as T[];
    } catch (error) {
      if (signal.aborted) throw error;
      const code = error instanceof Error ? error.message : "";
      const retryable = error instanceof TypeError || error instanceof DOMException && error.name === "TimeoutError";
      if (attempt !== 0 || !retryable || code.startsWith("READ_MODEL_")) throw error;
      if (!secondaryHistoryRead) notePublicReadOverload();
      await backoff(signal, 300);
    } finally {
      release();
    }
  }
  throw new Error("READ_MODEL_RETRY_EXHAUSTED");
}
function backoff(signal: AbortSignal, ms: number): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(signal.reason ?? new Error("READ_MODEL_ABORTED")); return; }
    const finish = () => { clearTimeout(timer); signal.removeEventListener("abort", cancel); };
    const cancel = () => { finish(); reject(signal.reason ?? new Error("READ_MODEL_ABORTED")); };
    const timer = setTimeout(() => { finish(); resolve(); }, ms);
    signal.addEventListener("abort", cancel, { once: true });
  });
}

export function readModelTransportReason(transport: PublicReadModelTransport): string {
  switch (transport) {
    case "MISSING_ENV": return "SUPABASE_ENV_MISSING";
    case "CONNECTING": return "READ_MODEL_CONNECTING";
    case "EMPTY": return "READ_MODEL_EMPTY";
    case "DEGRADED": return "READ_MODEL_UNREACHABLE";
    default: return "READ_MODEL_LIVE";
  }
}
