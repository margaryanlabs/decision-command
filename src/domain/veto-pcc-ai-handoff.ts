/** PCC-05A: public asset navigation, not permission to disclose private memory.
 * Exact allowlist accepted by both public and current private AI route lineage.
 * No owner, receipt, timeframe, price, hypothesis or credential enters the URL.
 */
export function decisionAiAssetHref(symbol: unknown, locale: "en" | "ru" = "en"): string | null {
  if (symbol !== "BTC" && symbol !== "ETH" && symbol !== "SOL") return null;
  if (locale !== "en" && locale !== "ru") return null;
  return "/veto-ai?symbol=" + symbol + (locale === "ru" ? "&lang=ru" : "");
}

/** Standalone review has no AI route; navigation never grants dialogue access. */
export function decisionAiNavigationAvailable(productSite:boolean,reviewBuild:unknown):boolean {
  return productSite && reviewBuild !== "true";
}
