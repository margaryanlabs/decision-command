import { createFileRoute } from "@tanstack/react-router";
import { getActiveEntitlements } from "@/lib/commerce.server";
import { verifySupabaseUser } from "@/lib/supabase-auth.server";

export const Route = createFileRoute("/api/entitlements")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const user = await verifySupabaseUser(request);
        if (!user) return Response.json({ ok: false, code: "AUTH_REQUIRED" }, { status: 401 });
        try {
          const entitlements = await getActiveEntitlements(user.id);
          return Response.json({ ok: true, entitlements, pro: entitlements.some((row) => row.plan_id === "pro_monthly") });
        } catch {
          return Response.json({ ok: false, code: "ENTITLEMENT_LOOKUP_FAILED" }, { status: 503 });
        }
      },
    },
  },
});
