import { createFileRoute } from "@tanstack/react-router";
import { VETO_READOUT_SYMBOLS } from "@/domain/veto-public-readout";
import { fetchVetoPublicReadout } from "@/lib/veto-public-readout.server";

/**
 * Narrow public source projection for ChatGPT/browser consumers.
 * Reads the same guest-safe VETO views as /live; no session, service-role key,
 * arbitrary SQL/RPC/URL, private holdings or executable trading command.
 */
const HEADERS = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

export const Route = createFileRoute("/api/veto-public-readout")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const symbol = (new URL(request.url).searchParams.get("symbol") ?? "BTC").toUpperCase();
        if (!VETO_READOUT_SYMBOLS.includes(symbol)) {
          return Response.json({ kind: "VETO_PUBLIC_READOUT_V1", error: "INVALID_SYMBOL", authorizesTrade: false }, { status: 400, headers: HEADERS });
        }
        try {
          return Response.json(await fetchVetoPublicReadout(symbol), { headers: HEADERS });
        } catch {
          return Response.json({
            kind: "VETO_PUBLIC_READOUT_V1", requestedSymbol: symbol,
            checkedAt: new Date().toISOString(), sourceVerified: false,
            status: "UNAVAILABLE", reason: "PUBLIC_READ_MODEL_UNAVAILABLE",
            verifiedLiveTradeDecisionAvailable: false, authorizesTrade: false,
            liveExchangeQuoteVerified: false,
          }, { status: 503, headers: HEADERS });
        }
      },
    },
  },
});
