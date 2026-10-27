/**
 * VETO COMMAND / product surface boundary.
 * Client rendering only. Nothing here authenticates a Telegram user, activates
 * trading, or authorizes server-side entitlements.
 */
export type CommandSurface = "TELEGRAM" | "WEB";
export type CommandTab = "now" | "live" | "signals" | "chart" | "eye" | "ai" | "agent" | "me";
export type CommandFeature = "PUBLIC_EYE" | "SOURCE_AI" | "PUBLIC_CHART" | "CRYPTO_DECISIONS" | "TRADE_PLAN" | "PAPER_AGENT" | "LIVE_ORDERS";

/** Only the Telegram Mini App exposes Pocket Live; original mobile Web remains untouched. */
export const TELEGRAM_NAV_TABS: readonly CommandTab[] = ["now","live","chart","eye","ai","agent"];
export const WEB_NAV_TABS: readonly CommandTab[] = ["now","signals","eye","ai","agent","me"];
export const COMMAND_TABS: readonly CommandTab[] = ["now","live","signals","chart","eye","ai","agent","me"];

export function commandFeatureEnabled(surface: CommandSurface, feature: CommandFeature): boolean {
  if (feature === "PUBLIC_EYE" || feature === "SOURCE_AI" || feature === "PUBLIC_CHART") return true;
  if (feature === "LIVE_ORDERS" || feature === "TRADE_PLAN") return false;
  return surface === "WEB" && feature === "CRYPTO_DECISIONS";
}

/** A browser display MUST NOT promote cached, missing, or stale inputs to LIVE. */
export function presentCommandDecision(
  state: string,
  current: boolean,
): "ENTER_LONG" | "ENTER_SHORT" | "WAIT" | "VETO" | "UNAVAILABLE" {
  if (!current) return "UNAVAILABLE";
  if (state === "ENTER_LONG" || state === "ENTER_SHORT" || state === "WAIT" || state === "VETO") return state;
  return "UNAVAILABLE";
}

/** Source-specific clocks, not browser wall-time alone, determine freshness. */
export function isSourceCurrent(observedAt: number | null, maxAgeMs: number, now: number): boolean {
  return observedAt !== null &&
    Number.isFinite(observedAt) &&
    Number.isFinite(now) &&
    Number.isFinite(maxAgeMs) &&
    maxAgeMs > 0 &&
    observedAt <= now &&
    now - observedAt <= maxAgeMs;
}
