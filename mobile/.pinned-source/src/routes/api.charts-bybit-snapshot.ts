import { createFileRoute } from "@tanstack/react-router";
import { SCALP_BASE_SYMBOL } from "@/domain/veto-scalp-catalogue";
import { readBybitScalpSnapshot } from "@/lib/veto-bybit-scalp-snapshot.server";

const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

/** Read-only observations for the selected Bybit market. */
export const Route = createFileRoute("/api/charts-bybit-snapshot")({
  server: { handlers: { GET: async ({ request }) => {
    const query = new URL(request.url).searchParams;
    const venue = query.get("venue"), base = query.get("symbol");
    if (query.size !== 2 || (venue !== "bybit-spot" && venue !== "bybit-linear") ||
        base === null || !SCALP_BASE_SYMBOL.test(base))
      return Response.json({ ok: false, code: "INVALID_BYBIT_MARKET", authorizesTrade: false }, { status: 400, headers });
    const result = await readBybitScalpSnapshot(venue, base);
    if (result.ok) return Response.json({ ...result, transport: "REST_SNAPSHOT", authorizesTrade: false }, { headers });
    const status = result.code === "BYBIT_MARKET_NOT_LISTED" ? 404 : result.code === "BYBIT_RATE_LIMIT" ? 429 : 503;
    return Response.json({ ok: false, code: result.code, authorizesTrade: false },
      { status, headers: { ...headers, "Retry-After": String(result.retryAfter) } });
  } } },
});
