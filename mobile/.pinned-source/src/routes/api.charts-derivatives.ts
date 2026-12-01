import { createFileRoute } from "@tanstack/react-router";
import {
  collectVetoDerivatives, type DerivativesEnvelope, type DerivativesSymbol,
} from "@/data/market/veto-derivatives-context";

// Public, read-only endpoint. No personal portfolio, trading decisions or
// exchange credentials. Binance/Bybit require explicit commercial-data approval.
const symbols = new Set(["BTC", "ETH", "SOL"]);
const cache = new Map<DerivativesSymbol, { expires: number; task: Promise<DerivativesEnvelope> }>();
const headers = {
  "Cache-Control": "public, max-age=0, s-maxage=15",
  "X-Content-Type-Options": "nosniff",
};

export const Route = createFileRoute("/api/charts-derivatives")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        if (url.searchParams.size !== 1 || url.searchParams.getAll("symbol").length !== 1 ||
            !symbols.has(url.searchParams.get("symbol") ?? "")) {
          return Response.json({ ok: false, code: "UNSUPPORTED_MARKET" }, { status: 400 });
        }
        const symbol = url.searchParams.get("symbol") as DerivativesSymbol;
        const now = Date.now();
        const prior = cache.get(symbol);
        if (prior && prior.expires > now) {
          return Response.json(await prior.task, { headers });
        }
        // Do not activate third-party redistribution without verifying licensing.
        const allowOtherVenues = process.env["VETO_CHART_DERIVATIVES_MULTIVENUE_ENABLED"] === "true";
        const task = collectVetoDerivatives(
          symbol, now, fetch,
          allowOtherVenues ? ["Hyperliquid", "Binance", "Bybit"] : ["Hyperliquid"],
        );
        cache.set(symbol, { expires: now + 15_000, task });
        try {
          return Response.json(await task, { headers });
        } catch {
          cache.delete(symbol);
          return Response.json({
            kind: "VETO_DERIVATIVES_V1", symbol, checkedAt: Date.now(),
            rows: [], unavailable: ["Hyperliquid", "Binance", "Bybit"],
            tradingAuthorized: false, replayEvidence: false,
          }, { headers, status: 503 });
        }
      },
    },
  },
});
