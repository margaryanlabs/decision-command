import { createContext, useContext } from "react";
import { trackProductEvent } from "@/lib/product-analytics";
import { chartLinkForHistoricalCandle } from "@/domain/veto-charts-v74-market-links";

export const track = (target: string) =>
  trackProductEvent("cta_click", { surface: "genesis_iii", target });
export const Context = createContext({ ru: false, signed: false });
export function useG() {
  const { ru, signed } = useContext(Context);
  const t = (en: string, russian: string) => (ru ? russian : en);
  const url = (to: string) => {
    if (!to.startsWith("/") || !ru) return to;
    const u = new URL(to, "https://vetointelligence.com");
    u.searchParams.set("lang", "ru");
    return u.pathname + u.search + u.hash;
  };
  const loginOnly =
    import.meta.env["VITE_VETO_CHARTS_EXISTING_USER_ONLY"] === "true" ||
    import.meta.env["VITE_VETO_CHARTS_EXISTING_USER_QA"] === "true";
  const join = (destination = "/account") =>
    signed
      ? destination
      : (loginOnly ? "/login" : "/register") + "?returnTo=" + encodeURIComponent(destination);
  return { ru, signed, t, url, join, loginOnly };
}
export const historical = (at: number, daily = false) =>
  chartLinkForHistoricalCandle("BTC", daily ? "1d" : "4h", at) ?? "/veto-charts";
export const ai = "/veto-ai?symbol=BTC&interval=4h";
export const source =
  "https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint#candle-snapshot";
export const clock = (time: number) =>
  new Date(time + 1).toISOString().slice(0, 16).replace("T", " ") + " UTC";
export const price = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
export const pct = (n: number) => (n > 0 ? "+" : "") + n.toFixed(2) + "%";
