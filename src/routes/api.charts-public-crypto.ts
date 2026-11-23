import { createFileRoute } from "@tanstack/react-router";
import { publicSpotResearch } from "@/lib/veto-public-venue-research.server";

const HEADERS = {
  "Cache-Control":"no-store",
  "X-Content-Type-Options":"nosniff",
  "Referrer-Policy":"no-referrer",
};
export const Route = createFileRoute("/api/charts-public-crypto")({
  server: { handlers: {
    GET: async ({ request }) => {
      const params = new URL(request.url).searchParams;
      if (params.size !== 3 || ["symbol","interval","venue"].some(key => params.getAll(key).length !== 1))
        return Response.json({ok:false,code:"INVALID_RESEARCH_REQUEST"},{status:400,headers:HEADERS});
      const result = await publicSpotResearch(
        params.get("symbol") ?? "", params.get("interval") ?? "", params.get("venue") ?? "",
      );
      const status = result.ok ? 200 :
        result.code === "UNSUPPORTED_PUBLIC_SPOT_PAIR" ? 400 :
        result.code === "VENUE_RATE_LIMIT" ? 429 : 503;
      return Response.json(result,{status,headers:HEADERS});
    },
  }},
});
