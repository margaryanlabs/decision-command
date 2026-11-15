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
  if (request.origin===preview.origin &&
      (request.protocol==="http:"||request.protocol==="https:")) return "LOCAL";
  if (request.origin==="https://api.hyperliquid.xyz" &&
      request.pathname==="/info" && request.search==="" &&
      method==="POST") return "FIXTURE_ONLY";
  return "BLOCK";
}
