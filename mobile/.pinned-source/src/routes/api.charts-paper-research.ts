import { createFileRoute } from "@tanstack/react-router";
import { readChartsPaperResearch } from "@/lib/charts-paper-research.server";

const headers = {"Cache-Control": "public, max-age=15", "X-Content-Type-Options": "nosniff"};

export const Route = createFileRoute("/api/charts-paper-research")({
  server: {handlers: {
    GET: async () => {
      try {
        const result = await readChartsPaperResearch();
        if (result) return Response.json(result, {headers});
      } catch {
        // Public clients never receive database errors or deployment configuration.
      }
      return Response.json({state: "UNAVAILABLE", authorizesTrade: false}, {status: 503, headers});
    },
  }},
});
