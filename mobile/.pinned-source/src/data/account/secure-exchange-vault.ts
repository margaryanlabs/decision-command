import { supabase } from "@/lib/supabase";

export type SecureCexVenue = "binance" | "bybit";

type VaultResponse = {
  ok: boolean;
  code?: string;
  connection?: {
    credentialRef?: string;
    venue?: SecureCexVenue;
    status?: string;
    accountLabel?: string;
    lastVerifiedAt?: string;
  };
  connections?: Array<{
    credential_ref: string;
    venue: SecureCexVenue;
    status: string;
    account_label: string;
    last_verified_at: string | null;
  }>;
};

export type VaultAction = "connect" | "rotate" | "verify" | "refresh" | "status" | "revoke" | "disconnect";

export async function invokeSecureExchangeVault(
  action: VaultAction,
  venue?: SecureCexVenue,
  credentials?: { apiKey: string; apiSecret: string },
): Promise<VaultResponse> {
  if (!supabase) throw new Error("VAULT_UNAVAILABLE");

  const stateChanging = action === "connect" || action === "rotate" || action === "revoke" || action === "disconnect";
  const { data, error } = await supabase.functions.invoke<VaultResponse>("veto-exchange-vault", {
    body: {
      action,
      venue,
      ...(credentials ? { credentials } : {}),
      ...(stateChanging ? { idempotencyKey: crypto.randomUUID() } : {}),
    },
  });

  // Never surface transport/provider payloads in normal UX: exact diagnostics remain server-side.
  if (error || !data) throw new Error("VAULT_UNAVAILABLE");
  if (!data.ok) throw new Error(data.code ?? "VAULT_UNAVAILABLE");
  return data;
}
