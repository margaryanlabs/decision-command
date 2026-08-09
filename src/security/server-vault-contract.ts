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
};

export interface CredentialVault {
  store(input: { venue: VenueId; scopes: PermissionScope[]; apiKey: string; apiSecret: string; passphrase?: string }): Promise<VaultMetadata>;
  metadata(ref: VaultCredentialRef): Promise<VaultMetadata | null>;
  rotate(ref: VaultCredentialRef, secret: { apiKey: string; apiSecret: string; passphrase?: string }): Promise<VaultMetadata>;
  revoke(ref: VaultCredentialRef): Promise<void>;
  withCredential<T>(ref: VaultCredentialRef, operation: (credential: { apiKey: string; apiSecret: string; passphrase?: string }) => Promise<T>): Promise<T>;
}

/**
 * Architectural contract only. The implementation must live server-side and
 * use an encrypted KMS-backed secret store. Client code receives only opaque
 * VaultCredentialRef values. Never return raw secrets from metadata methods.
 */
export const VAULT_IMPLEMENTATION_STATUS = "CONTRACT_ONLY" as const;
