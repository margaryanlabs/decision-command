import type { PermissionScope, VenueId } from "@/domain/execution-infra";

export type VaultCredentialRef = `cred_${string}`;

export type VaultMetadata = {
  ref: VaultCredentialRef;
  venue: VenueId;
  scopes: PermissionScope[];
  fingerprint: string;
  createdAt: number;
  rotatedAt?: number;
  revokedAt?: number;
  lastVerifiedAt?: number;
  status?: "PENDING" | "VERIFIED" | "INVALID" | "REVOKED";
};

export type VaultCredentialInput = {
  venue: VenueId;
  scopes: PermissionScope[];
  apiKey: string;
  apiSecret: string;
  passphrase?: string;
};

export interface CredentialVault {
  store(input: VaultCredentialInput): Promise<VaultMetadata>;
  metadata(ref: VaultCredentialRef): Promise<VaultMetadata | null>;
  list(): Promise<VaultMetadata[]>;
  verify(ref: VaultCredentialRef): Promise<VaultMetadata>;
  rotate(ref: VaultCredentialRef, secret: { apiKey: string; apiSecret: string; passphrase?: string }): Promise<VaultMetadata>;
  revoke(ref: VaultCredentialRef): Promise<void>;
  withCredential<T>(ref: VaultCredentialRef, operation: (credential: { apiKey: string; apiSecret: string; passphrase?: string }) => Promise<T>): Promise<T>;
}

export function assertReadOnlyVaultInput(input: VaultCredentialInput) {
  if (input.scopes.includes("TRADE")) throw new Error("VETO read-only vault refuses TRADE scope.");
  if (!input.scopes.includes("ACCOUNT_READ")) throw new Error("ACCOUNT_READ scope is required.");
  if (input.scopes.some((scope) => /withdraw/i.test(scope))) throw new Error("Withdrawal permissions are never accepted.");
  if (!input.apiKey.trim() || !input.apiSecret.trim()) throw new Error("API key and secret are required.");
}

/**
 * Architectural contract. The implementation lives server-side in an
 * encrypted KMS-backed secret store. Browser code may send a secret only to
 * the vault over TLS and must immediately discard it; client-visible state,
 * logs, analytics and storage receive only opaque VaultCredentialRef values.
 */
export const VAULT_IMPLEMENTATION_STATUS = "SERVER_REQUIRED" as const;
