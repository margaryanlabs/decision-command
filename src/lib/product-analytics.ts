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

type ProductEventProperties = Record<string, string | number | boolean | null | undefined>;

type ProductEvent = {
  name: ProductEventName;
  properties: ProductEventProperties;
  path: string;
  referrer: string | null;
  timestamp: string;
  sessionId: string;
};

const SESSION_KEY = "veto:analytics-session:v1";
const DEBUG_KEY = "veto:analytics-debug:v1";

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
  return String(import.meta.env?.VITE_PRODUCT_ANALYTICS_ENDPOINT ?? "").trim();
}

export function trackProductEvent(name: ProductEventName, properties: ProductEventProperties = {}) {
  if (typeof window === "undefined") return;
  const event: ProductEvent = {
    name,
    properties,
    path: window.location.pathname,
    referrer: document.referrer || null,
    timestamp: new Date().toISOString(),
    sessionId: sessionId(),
  };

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
