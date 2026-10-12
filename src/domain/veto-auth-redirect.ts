/**
 * Keep production email confirmation and recovery links on the canonical HTTPS
 * application. Ignore misconfigured localhost or cross-origin environment
 * values, which can strand users after opening an email on another device.
 * Local development may use its own browser origin.
 */
export const VETO_AUTH_ORIGIN = "https://veto-decision-command.vercel.app";

export function buildVetoAuthRedirectUrl(
  intent: "confirm" | "recovery",
  configuredOrigin = "",
  runtimeOrigin = "",
  isDevelopment = false,
) {
  const canonical = `${VETO_AUTH_ORIGIN}/auth?intent=${intent}`;
  const candidate = configuredOrigin.trim() || (isDevelopment ? runtimeOrigin.trim() : VETO_AUTH_ORIGIN);
  try {
    const url = new URL(candidate);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (url.username || url.password || (url.protocol !== "https:" && !(isDevelopment && loopback)) || (!isDevelopment && loopback)) {
      return canonical;
    }
    return `${url.origin}/auth?intent=${intent}`;
  } catch {
    return canonical;
  }
}
