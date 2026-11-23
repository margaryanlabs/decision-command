import { createFileRoute } from "@tanstack/react-router";
import { scalpVenue } from "@/domain/veto-scalp-catalogue";
import { readScalpCatalogue } from "@/lib/veto-scalp-catalogue.server";
import { BinanceSpotCatalogueRateLimit } from "@/lib/veto-helix-market-universe.server";

export const Route = createFileRoute("/api/charts-scalp-catalogue")({
  server: { handlers: { GET: async ({ request }) => {
    const query = new URL(request.url).searchParams;
    const venue = scalpVenue(query.get("venue"));
    const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
    if (query.size !== 1 || !venue) {
      return Response.json({ ok: false, code: "INVALID_SCALP_VENUE" }, { status: 400, headers });
    }
    try {
      const catalogue = await readScalpCatalogue(venue);
      return Response.json({ ok: true, venue, ...catalogue, authorizesTrade: false }, { headers });
    } catch (error) {
      const retryAfter = error instanceof BinanceSpotCatalogueRateLimit ? error.retryAfterSeconds : 15;
      const rateLimited = error instanceof BinanceSpotCatalogueRateLimit ||
        (error instanceof Error && error.message === "VENUE_RATE_LIMIT");
      return Response.json({
        ok: false, code: rateLimited ? "SCALP_CATALOGUE_RATE_LIMIT" : "SCALP_CATALOGUE_UNAVAILABLE",
      }, { status: rateLimited ? 429 : 503, headers: { ...headers, "Retry-After": String(retryAfter) } });
    }
  } } },
});
