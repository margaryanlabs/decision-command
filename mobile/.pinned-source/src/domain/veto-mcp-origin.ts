/**
 * Streamable HTTP origin guard (MCP 2025-06-18 §Security Warning).
 *
 * No Origin is normal for server-to-server MCP clients. Browser Origin, when
 * supplied, must be an exact same-origin browser check or known ChatGPT host.
 * Never accept wildcard subdomains, "null", a lookalike host or partial match.
 */
const TRUSTED_CHATGPT_ORIGINS = new Set(["https://chatgpt.com", "https://chat.openai.com"]);

export function vetoMcpOriginAllowed(request: Request): boolean {
  const header = request.headers.get("origin");
  if (header === null) return true;
  if (header.length === 0 || header.length > 256 || header === "null") return false;
  try {
    const parsed = new URL(header);
    if (parsed.protocol !== "https:" || parsed.origin !== header ||
        parsed.username || parsed.password || parsed.pathname !== "/" ||
        parsed.search || parsed.hash) return false;
    return header === new URL(request.url).origin ||
      TRUSTED_CHATGPT_ORIGINS.has(header);
  } catch {
    return false;
  }
}

export function vetoMcpForbiddenOrigin(): Response {
  return Response.json({
    jsonrpc: "2.0", id: null,
    error: { code: -32000, message: "Forbidden origin" },
  }, {
    status: 403,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}
