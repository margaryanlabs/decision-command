import type { CredentialDescriptor, PermissionScope, VenueId } from "@/domain/execution-infra";

export const LIVE_EXECUTION_ENABLED = false as const;

export type CredentialInput = {
  venue: VenueId;
  apiKey?: string;
  apiSecret?: string;
  passphrase?: string;
  scopes: PermissionScope[];
};

export type CredentialValidation = { ok: boolean; errors: string[] };

export function validateCredentialIntent(input: CredentialInput): CredentialValidation {
  const errors: string[] = [];
  if (input.scopes.includes("TRADE") && !LIVE_EXECUTION_ENABLED) errors.push("Live trading is disabled by VETO feature gate.");
  if (!input.scopes.includes("MARKET_READ") && !input.scopes.includes("ACCOUNT_READ")) errors.push("At least one read scope is required.");
  if (input.scopes.includes("TRADE") && !input.scopes.includes("ACCOUNT_READ")) errors.push("Trade scope requires account-read scope for reconciliation.");
  return { ok: errors.length === 0, errors };
}

export function redactCredential(value?: string) {
  if (!value) return "not-provided";
  if (value.length < 8) return "••••";
  return `${value.slice(0, 3)}••••${value.slice(-3)}`;
}

export function fingerprintCredential(value?: string) {
  if (!value) return undefined;
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) hash = Math.imul(31, hash) + value.charCodeAt(i) | 0;
  return `fp_${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

export function descriptorFromInput(input: CredentialInput): CredentialDescriptor {
  return { venue: input.venue, scopes: [...new Set(input.scopes)], fingerprint: fingerprintCredential(input.apiKey), createdAt: Date.now() };
}

export function assertNoWithdrawalScope(scopes: string[]) {
  if (scopes.some((scope) => /withdraw/i.test(scope))) throw new Error("VETO never accepts withdrawal permissions.");
}

/**
 * Important boundary: raw API secrets must never be written to localStorage,
 * logs, analytics, client-visible state, or the order ledger. A future server
 * vault implementation should return an opaque credential reference only.
 */
export function refuseClientSecretPersistence(): never {
  throw new Error("Raw exchange credentials cannot be persisted in the browser. Use the server-side vault boundary.");
}
