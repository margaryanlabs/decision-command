import { createFileRoute } from "@tanstack/react-router";
import { readMarketDataGateway } from "@/lib/veto-market-data-gateway.server";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Access-Control-Allow-Origin": "same-origin",
};

/**
 * Read-only process-local market-data gateway pilot.
 * Never accepts upstream URLs or account credentials from the client.
 * Public exposure is disabled without explicit provider-display approval.
 */
export const Route = createFileRoute("/api/charts-market-gateway")({
  server: {
    handlers: {
      GET: async ({request}) => {
        const url = new URL(request.url);
        if (url.searchParams.size !== 2 ||
          url.searchParams.getAll("venue").length !== 1 ||
          url.searchParams.getAll("symbol").length !== 1) {
          return Response.json({
            ok: false, code: "INVALID_GATEWAY_QUERY", authorizesTrade: false,
          }, {status: 400, headers});
        }
        const venue = url.searchParams.get("venue") ?? "";
        const symbol = url.searchParams.get("symbol") ?? "";
        const result = readMarketDataGateway(venue, symbol);
        if (!result.ok) {
          const status = result.code === "UNSUPPORTED_VENUE_INSTRUMENT" ? 400 :
            result.code === "GATEWAY_CAPACITY_EXCEEDED" ? 429 : 503;
          return Response.json({
            ok: false, code: result.code, authorizesTrade: false,
          }, {status, headers: {...headers, "Retry-After": "5"}});
        }
        return Response.json({
          ok: true, ...result.data,
        }, {status: result.data.status === "CONNECTING" ? 202 : 200, headers});
      },
    },
  },
});
