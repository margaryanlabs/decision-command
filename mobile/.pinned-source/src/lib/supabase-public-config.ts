export const VERIFIED_SUPABASE_URL = "https://iabqsmenoiksrnyoxabz.supabase.co";

// Supabase publishable keys are intentionally browser-safe. Never place a secret/service-role key here.
export const VERIFIED_SUPABASE_PUBLISHABLE_KEY =
  "sb_publishable_irBgX3wfygSBhQBH_uf-oQ_IlXPQ_5R";

export function resolvePublicSupabaseConfig(urlOverride?: string, keyOverride?: string) {
  const url = String(urlOverride ?? "").trim().replace(/\/+$/, "") || VERIFIED_SUPABASE_URL;
  const publishableKey = String(keyOverride ?? "").trim() || VERIFIED_SUPABASE_PUBLISHABLE_KEY;

  return { url, publishableKey } as const;
}
