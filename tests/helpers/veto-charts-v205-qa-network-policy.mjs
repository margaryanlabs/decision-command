/**
 * V205 browser QA network firewall, intentionally test-only.
 * Only the compiled local Vite preview and the EXACT recorded public
 * Hyperliquid info endpoint may be accessed by a V204 React E2E run.
 * Other destinations, including payment/auth/exchange endpoints, fail closed.
 */
export function classifyV205QaRequest(requestUrl,method,previewOrigin) {
  let request, preview;
  try {
    request=new URL(requestUrl);
    preview=new URL(previewOrigin);
  } catch {
    return "BLOCK";
  }
  // The isolated preview is read-only. A POST to localhost must never be
  // mistaken for a market-source fixture or an authorized write.
  if (request.origin===preview.origin &&
      (request.protocol==="http:"||request.protocol==="https:") &&
      (method==="GET"||method==="HEAD")) return "LOCAL";
  if (request.origin==="https://api.hyperliquid.xyz" &&
      request.pathname==="/info" && request.search==="" &&
      method==="POST") return "FIXTURE_ONLY";
  // The real market strip subscribes to Hyperliquid's public trade/book
  // WebSocket as soon as a verified BTC market is selected. The isolated
  // browser suite must observe this attempt but never establish a live feed.
  // This exact socket is closed locally and reported as unavailable;
  // all other WebSocket URLs, hosts, paths and query strings remain BLOCK.
  if (method==="WEBSOCKET" && request.protocol==="wss:" &&
      request.origin==="wss://api.hyperliquid.xyz" &&
      request.pathname==="/ws" && request.search==="") return "FIXTURE_UNAVAILABLE";
  // The Charts workspace always discovers these two *optional* catalog
  // providers. Treat their exact read-only requests as a captured outage:
  // Playwright returns local HTTP 503, never contacts an exchange and never
  // misrepresents the optional catalogs as verified.
  if (method==="GET" && request.search==="" &&
      ((request.origin==="https://data-api.binance.vision" &&
        request.pathname==="/api/v3/exchangeInfo") ||
       (request.origin==="https://fapi.binance.com" &&
        request.pathname==="/fapi/v1/exchangeInfo"))) return "FIXTURE_UNAVAILABLE";
  return "BLOCK";
}
