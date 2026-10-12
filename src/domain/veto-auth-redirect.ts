/**
 * Redirect targets for confirmation and password recovery.
 *
 * Production is deliberately pinned to the canonical VETO hostname. This
 * avoids a misconfigured Supabase emailRedirectTo or Vite env pointing a
 * real user at localhost, HTTP, or a temporary preview host.
 * A developer can use an explicit localhost origin only in dev mode.
 */
export const VETO_AUTH_ORIGIN = "https://veto-decision-command.vercel.app";

export function buildVetoAuthRedirectUrl(
  intent: "confirm" | "recovery",
  configuredOrigin = "",
  runtimeOrigin = "",
  isDevelopment = false,
) {
  const canonical = `${VETO_AUTH_ORIGIN}/auth?intent=${intent}`;
  if (!isDevelopment) return canonical;
  const candidate = runtimeOrigin.trim() || configuredOrigin.trim();
  try {
    const url = new URL(candidate);
    const isLocal = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      (!isLocal && url.protocol !== "https:") ||
      (isLocal && url.protocol !== "http:" && url.protocol !== "https:")
    ) return canonical;
    return `${url.origin}/auth?intent=${intent}`;
  } catch {
    return canonical;
  }
}
