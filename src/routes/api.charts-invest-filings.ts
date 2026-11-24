import { createFileRoute } from "@tanstack/react-router";
import { secAnnualResearch } from "@/lib/veto-invest-filings.server";

export const Route = createFileRoute("/api/charts-invest-filings")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const params = new URL(request.url).searchParams;
        const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
        if (params.size !== 1 || params.getAll("symbol").length !== 1) {
          return Response.json({ ok: false, code: "INVALID_INVEST_REQUEST" }, { status: 400, headers });
        }
        const result = await secAnnualResearch(params.get("symbol") ?? "");
        const status = result.ok ? 200 : result.code === "INVEST_ISSUER_UNSUPPORTED" ? 404 : 503;
        return Response.json(result, { status, headers: !result.ok && result.code === "SEC_SOURCE_BUSY"
          ? {...headers, "Retry-After": "2"} : headers });
      },
    },
  },
});
