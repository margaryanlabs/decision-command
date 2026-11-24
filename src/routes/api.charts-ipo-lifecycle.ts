import { createFileRoute } from "@tanstack/react-router";
import { filingIdentity } from "@/domain/veto-ipo-lifecycle";
import { offeringTimeline } from "@/lib/veto-ipo-lifecycle.server";

const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

export const Route = createFileRoute("/api/charts-ipo-lifecycle")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const params = new URL(request.url).searchParams;
        const identity = filingIdentity(params.get("cik"), params.get("accession"));
        if (params.size !== 2 || !identity)
          return Response.json({ ok: false, code: "INVALID_FILING_IDENTITY" }, { status: 400, headers });
        const result = await offeringTimeline(identity);
        const status = result.ok ? 200
          : result.code === "SEC_REGISTRATION_NOT_IN_RECENT" || result.code === "SEC_REGISTRATION_NUMBER_UNAVAILABLE"
            ? 404 : result.code === "SEC_OFFERING_BUSY" ? 429 : 503;
        return Response.json(result, { status, headers });
      },
    },
  },
});
