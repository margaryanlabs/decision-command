/** PCC-05A: public asset navigation, not permission to disclose private memory.
 * Exact allowlist accepted by both public and current private AI route lineage.
 * No owner, receipt, timeframe, price, hypothesis or credential enters the URL.
 */
export function decisionAiAssetHref(symbol: unknown): string | null {
  if (symbol !== "BTC" && symbol !== "ETH" && symbol !== "SOL") return null;
  return "/veto-ai?symbol=" + symbol;
}
