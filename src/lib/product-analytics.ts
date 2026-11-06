export type ProductEventName =
  | "page_view"
  | "view_why_veto"
  | "view_pricing"
  | "view_faq"
  | "signup_start"
  | "signup_complete"
  | "signin_complete"
  | "policy_complete"
  | "first_decision_start"
  | "portfolio_connect_start"
  | "public_market_continue"
  | "cta_click";

export type ProductEventProperties = Record<string, string | number | boolean | null | undefined>;

export type ProductEvent = {
  name: ProductEventName;
  properties: ProductEventProperties;
  path: string;
  referrer: string | null;
  timestamp: string;
  sessionId: string;
};

const SESSION_KEY = "veto:analytics-session:v1";
const DEBUG_KEY = "veto:analytics-debug:v1";
const LOCAL_EVENTS_KEY = "veto:analytics-events:v1";
const OPTIONAL_ANALYTICS_CONSENT_KEY = "veto:optional-analytics-consent:v1";
const LOCAL_EVENT_LIMIT = 500;

export type OptionalAnalyticsConsent = "yes" | "no" | "unset";

/** Fail closed if storage is blocked. Silence is NOT consent. */
export function readOptionalAnalyticsConsent(): OptionalAnalyticsConsent {
  if (typeof window === "undefined") return "unset";
  try {
    const choice = window.localStorage.getItem(OPTIONAL_ANALYTICS_CONSENT_KEY);
    // Upgrade from older VETO builds that collected events before the
    // optional-analytics preference existed: erase legacy history if no
    // affirmative consent has been given. Do not silently retain it.
    if (choice !== "yes") clearOptionalAnalyticsHistory();
    return choice === "yes" || choice === "no" ? choice : "unset";
  } catch { return "unset"; }
}

export function clearOptionalAnalyticsHistory(): void {
  if (typeof window === "undefined") return;
  try { window.localStorage.removeItem(LOCAL_EVENTS_KEY); } catch { /* optional */ }
  try { window.sessionStorage.removeItem(SESSION_KEY); } catch { /* optional */ }
}

export function setOptionalAnalyticsConsent(choice: "yes" | "no"): void {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(OPTIONAL_ANALYTICS_CONSENT_KEY, choice); }
  catch { /* No persisted permission means no tracking. */ }
  if (choice === "no") clearOptionalAnalyticsHistory();
}

function sessionId() {
  if (typeof window === "undefined") return "server";
  const existing = window.sessionStorage.getItem(SESSION_KEY);
  if (existing) return existing;
  const value = globalThis.crypto?.randomUUID?.() ?? `veto-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  window.sessionStorage.setItem(SESSION_KEY, value);
  return value;
}

function endpoint() {
  if (typeof import.meta === "undefined") return "";
  return String(import.meta.env?.["VITE_PRODUCT_ANALYTICS_ENDPOINT"] ?? "").trim();
}

export function getProductAnalyticsEndpoint() {
  return endpoint();
}

function persistLocalEvent(event: ProductEvent) {
  try {
    const current = readLocalProductEvents();
    current.push(event);
    const trimmed = current.slice(-LOCAL_EVENT_LIMIT);
    window.localStorage.setItem(LOCAL_EVENTS_KEY, JSON.stringify(trimmed));
  } catch {
    // Analytics must never break the product flow.
  }
}

export function readLocalProductEvents(): ProductEvent[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_EVENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function clearLocalProductEvents() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(LOCAL_EVENTS_KEY);
}

export function productAnalyticsEndpointConfigured() {
  return Boolean(endpoint());
}

export function trackProductEvent(name: ProductEventName, properties: ProductEventProperties = {}) {
  if (typeof window === "undefined" || readOptionalAnalyticsConsent() !== "yes") return;
  const event: ProductEvent = {
    name,
    properties,
    path: window.location.pathname,
    referrer: document.referrer || null,
    timestamp: new Date().toISOString(),
    sessionId: sessionId(),
  };

  persistLocalEvent(event);
  window.dispatchEvent(new CustomEvent("veto:product-event", { detail: event }));

  const target = endpoint();
  if (target) {
    const body = JSON.stringify(event);
    if (navigator.sendBeacon) {
      navigator.sendBeacon(target, new Blob([body], { type: "application/json" }));
    } else {
      void fetch(target, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        keepalive: true,
      }).catch(() => undefined);
    }
  }

  if (window.localStorage.getItem(DEBUG_KEY) === "1") {
    console.info("[VETO analytics]", event);
  }
}

export function trackPublicPage(pathname: string) {
  if (pathname === "/pricing") trackProductEvent("view_pricing");
  else if (pathname === "/why-veto") trackProductEvent("view_why_veto");
  else if (pathname === "/faq") trackProductEvent("view_faq");
  else trackProductEvent("page_view", { pathname });
}