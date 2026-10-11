/**
 * Only internal pathnames may be restored after authentication.
 * Reject protocol-relative URLs, queries, fragments, backslashes, dot segments
 * and auth / API endpoints. This is navigation only; never an authorization grant.
 */
export function safePrivateDestination(value: unknown): string {
  if (typeof value !== "string" || value.length > 180) return "/app";
  if (!/^\/(?!\/)[A-Za-z0-9_/-]+$/.test(value)) return "/app";
  if (value.includes("..") || value.includes("//")) return "/app";
  if (/^\/(auth|api|onboarding)(\/|$)/.test(value)) return "/app";
  return value;
}
