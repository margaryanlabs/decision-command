import type { VenueId } from "@/domain/execution-infra";
import type { UnifiedAccountSnapshot } from "@/domain/unified-account";
import type { VaultCredentialRef } from "@/security/server-vault-contract";

export type AccountConnectorRequest = {
  venue: Exclude<VenueId, "hyperliquid">;
  credentialRef: VaultCredentialRef;
};

export type AccountConnectorHealth = {
  venue: VenueId;
  status: "CONNECTED" | "DEGRADED" | "AUTH_FAILED" | "REVOKED";
  latencyMs?: number;
  checkedAt: number;
  detail?: string;
};

export type ReadOnlyAccountConnector = {
  venue: Exclude<VenueId, "hyperliquid">;
  fetchSnapshot(credentialRef: VaultCredentialRef): Promise<UnifiedAccountSnapshot>;
  verify(credentialRef: VaultCredentialRef): Promise<AccountConnectorHealth>;
};

/**
 * Browser-facing gateway. Signing is deliberately absent from the client.
 * The server resolves credentialRef inside the vault, signs the venue request,
 * normalizes the response, then returns only non-secret account data.
 */
export async function fetchAuthenticatedAccount(
  endpoint: string,
  request: AccountConnectorRequest,
): Promise<UnifiedAccountSnapshot> {
  if (!request.credentialRef.startsWith("cred_")) throw new Error("Invalid credential reference.");
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    credentials: "include",
    body: JSON.stringify(request),
  });
  if (response.status === 401 || response.status === 403) throw new Error("Exchange credential verification failed.");
  if (!response.ok) throw new Error(`Account connector failed: ${response.status}`);
  const snapshot = await response.json() as UnifiedAccountSnapshot;
  if (snapshot.venue !== request.venue) throw new Error("Account connector venue mismatch.");
  return snapshot;
}

export const AUTHENTICATED_CONNECTOR_STATUS: Record<Exclude<VenueId, "hyperliquid">, "SERVER_REQUIRED"> = {
  binance: "SERVER_REQUIRED",
  bybit: "SERVER_REQUIRED",
  okx: "SERVER_REQUIRED",
};
