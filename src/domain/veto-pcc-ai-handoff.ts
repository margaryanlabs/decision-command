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

/** Preserve only an admitted public pilot asset on an authentication return.
 * Do not copy location.search, conversation IDs, or an arbitrary redirect.
 */
export function dialogueAuthReturnPath(asset:unknown,locale:"en"|"ru"):string{
 const symbol=asset==="BTCUSDT"?"BTC":asset==="ETHUSDT"?"ETH":asset==="SOLUSDT"?"SOL":null;
 return decisionAiAssetHref(symbol,locale)??"/veto-ai";
}

/** Chart navigation can offer an explicit unsupported-asset screen without
 * copying the unknown market identifier, venue, replay or private context. */
export function chartAiAssetHref(symbol:unknown,locale:"en"|"ru"):string|null{
 if(locale!=="en"&&locale!=="ru")return null;
 return decisionAiAssetHref(symbol,locale)??("/veto-ai?symbol=unsupported"+(locale==="ru"?"&lang=ru":""));
}
