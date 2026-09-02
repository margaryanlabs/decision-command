import { createFileRoute } from "@tanstack/react-router";
import { readProductContext } from "@/lib/product-context.server";

export const Route = createFileRoute("/api/context")({
  server: {
    handlers: {
      GET: async () => {
        try {
          return Response.json(await readProductContext(), {
            headers: { "Cache-Control": "no-store" },
          });
        } catch {
          return Response.json(
            { status: "UNAVAILABLE", context: null },
            { status: 503, headers: { "Cache-Control": "no-store" } },
          );
        }
      },
    },
  },
});
