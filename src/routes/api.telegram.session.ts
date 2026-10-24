import { createFileRoute } from "@tanstack/react-router";
import { verifyTelegramInitData } from "@/lib/telegram-init-data.server";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
/**
 * Telegram identity proof endpoint. It intentionally issues no login token,
 * persists no user record, and cannot grant a VETO entitlement.
 */
export const Route = createFileRoute("/api/telegram/session")({
  server: { handlers: {
    POST: async ({ request }) => {
      if (!process.env.VETO_TELEGRAM_BOT_TOKEN) {
        return Response.json({ verified: false, reason: "BOT_NOT_CONFIGURED" }, { status: 503, headers });
      }
      if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json") ||
          Number(request.headers.get("content-length") || 0) > 10_000) {
        return Response.json({ verified: false, reason: "INVALID_REQUEST" }, { status: 400, headers });
      }
      try {
        const raw = await request.text();
        if (raw.length > 10_000) throw new Error("TOO_LARGE");
        const payload: unknown = JSON.parse(raw);
        const initData = payload && typeof payload === "object" && !Array.isArray(payload) && "initData" in payload
          ? payload.initData : null;
        const identity = verifyTelegramInitData(initData, process.env.VETO_TELEGRAM_BOT_TOKEN);
        if (!identity) return Response.json({ verified: false, reason: "INVALID_OR_EXPIRED" }, { status: 401, headers });
        return Response.json({ verified: true, authDate: identity.authDate }, { headers });
      } catch {
        return Response.json({ verified: false, reason: "INVALID_REQUEST" }, { status: 400, headers });
      }
    },
  }},
});
