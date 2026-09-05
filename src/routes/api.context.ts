import { createFileRoute } from "@tanstack/react-router";
import { readProductContext } from "@/lib/product-context.server";

function contextReasonCode(error: unknown) {
  if (error instanceof SyntaxError) return "CONTEXT_INVALID_JSON";
  if (error instanceof Error) {
    if (error.message === "INVALID_CONTEXT_SOURCE") return "INVALID_CONTEXT_SOURCE";
    if (error.message === "CONTEXT_TOO_LARGE") return "CONTEXT_TOO_LARGE";
    if (error.message === "CONTEXT_UNAVAILABLE") return "CONTEXT_UPSTREAM_UNAVAILABLE";
    if (error.name === "TimeoutError" || error.name === "AbortError") return "CONTEXT_TIMEOUT";
  }
  return "CONTEXT_UPSTREAM_UNAVAILABLE";
}

export const Route = createFileRoute("/api/context")({
  server: {
    handlers: {
      GET: async () => {
        try {
          return Response.json(await readProductContext(), {
            headers: { "Cache-Control": "no-store" },
          });
        } catch (error) {
          return Response.json(
            {
              status: "DEGRADED",
              context: null,
              reason_code: contextReasonCode(error),
            },
            { status: 503, headers: { "Cache-Control": "no-store" } },
          );
        }
      },
    },
  },
});
