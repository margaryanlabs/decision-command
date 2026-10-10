import { createFileRoute } from "@tanstack/react-router";
import { PublicResearchDataError, publicMarketSnapshot } from "@/lib/alpha-factory-market.server";

export const Route = createFileRoute("/api/alpha-factory/market-snapshot")({
  server: {
    handlers: {
      GET: async () => {
        try {
          return Response.json(await publicMarketSnapshot(), {
            status: 200,
            headers: {
              "Cache-Control": "no-store, max-age=0",
              "X-Content-Type-Options": "nosniff",
            },
          });
        } catch (err) {
          const code = err instanceof PublicResearchDataError
            ? err.message : "PUBLIC_MARKET_UNAVAILABLE";
          // Source failures are explicit: NEVER replace missing data with a demo.
          return Response.json({
            ok: false,
            authority: "RESEARCH_ONLY",
            source: "KRAKEN_PUBLIC_SPOT_XBTUSD_1H",
            code,
            candles: null,
          }, {
            status: 503,
            headers: { "Cache-Control": "no-store, max-age=0" },
          });
        }
      },
    },
  },
});
