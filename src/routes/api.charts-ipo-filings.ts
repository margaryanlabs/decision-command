import { createFileRoute } from "@tanstack/react-router";
import { recentIpoRegistrations } from "@/lib/veto-ipo-filings.server";

export const Route = createFileRoute("/api/charts-ipo-filings")({
  server: {
    handlers: {
      GET: async () => {
        const result = await recentIpoRegistrations();
        return Response.json(result, {
          status: result.ok ? 200 : 503,
          headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
        });
      },
    },
  },
});
