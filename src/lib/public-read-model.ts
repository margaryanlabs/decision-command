import { resolvePublicSupabaseConfig } from "./supabase-public-config";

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

export async function fetchPublicReadModelRows<T>(
  pathAndQuery: string,
  signal: AbortSignal,
): Promise<T[]> {
  const config = getPublicReadModelConfig();
  if (!config) throw new Error("SUPABASE_ENV_MISSING");
  const path = pathAndQuery.startsWith("/") ? pathAndQuery : `/${pathAndQuery}`;
  const response = await fetch(`${config.url}/rest/v1${path}`, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
    headers: {
      apikey: config.key,
      // A publishable key is an API key, not a user access-token JWT.
      ...(config.key.startsWith("eyJ") ? { Authorization: `Bearer ${config.key}` } : {}),
    },
  });
  if (!response.ok) throw new Error(`READ_MODEL_HTTP_${response.status}`);
  const data: unknown = await response.json();
  if (!Array.isArray(data) || data.some((row) => !row || typeof row !== "object" || Array.isArray(row))) {
    throw new Error("READ_MODEL_INVALID_PAYLOAD");
  }
  return data as T[];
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
