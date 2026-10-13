import { createFileRoute } from "@tanstack/react-router";
import { PRODUCTION_DECISION_SYMBOLS } from "@/domain/instrument-identity";
import { hyperliquidMarketProvider } from "@/data/market/hyperliquid";

/**
 * Read-only same-origin relay for Hyperliquid public quotes.
 * Some mobile browsers / ISP networks refuse the direct cross-origin POST.
 *
 * NEVER returns trading authority or a market recommendation. Only observed
 * exchange context is returned. A failed exchange read remains UNAVAILABLE.
 */
const headers = {
  "Cache-Control": "public, s-maxage=5, stale-while-revalidate=3",
  "X-Robots-Tag": "noindex",
  "X-Content-Type-Options": "nosniff",
} as const;

export const Route = createFileRoute("/api/market-quotes")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const text = url.searchParams.get("symbols") ?? "";
        if (text.length > 160) {
          return Response.json({ ok: false, code: "SYMBOLS_INVALID" }, { status: 400, headers });
        }
        const requested = [...new Set(text.split(",").map(x => x.trim().toUpperCase()).filter(Boolean))];
        const allowed = new Set<string>(PRODUCTION_DECISION_SYMBOLS);
        if (!requested.length || requested.length > PRODUCTION_DECISION_SYMBOLS.length ||
          requested.some(x => !allowed.has(x))) {
          return Response.json({ ok: false, code: "SYMBOLS_INVALID" }, { status: 400, headers });
        }
        try {
          const markets = await hyperliquidMarketProvider.getSnapshot(requested);
          if (!markets.length) {
            return Response.json({ ok: false, code: "NO_SUPPORTED_MARKETS", markets: [] }, {
              status: 503, headers: { ...headers, "Cache-Control": "no-store" },
            });
          }
          return Response.json({
            ok: true,
            provider: "HYPERLIQUID",
            relay: "SAME_ORIGIN_READ_ONLY",
            markets,
            unavailableSymbols: requested.filter(x => !markets.some(m => m.symbol === x)),
          }, { headers });
        } catch {
          return Response.json({
            ok: false,
            code: "EXCHANGE_UNREACHABLE",
            markets: [],
          }, { status: 503, headers: { ...headers, "Cache-Control": "no-store" } });
        }
      },
    },
  },
});
