import { createFileRoute } from "@tanstack/react-router";
import {
  findPublicVetoReceipt, noStore, parseTelegramVerifiedSubmission,
  persistVetoReceipt, telegramUserAdminOfChannel,
} from "@/lib/veto-one-receipts.server";

const fail = (status: number, code: string) =>
  Response.json({ ok: false, code }, { status, headers: noStore });
/**
 * An immutable timestamp receipt only. Does not claim a Telegram channel
 * message was actually posted, nor that a position was successful.
 */
export const Route = createFileRoute("/api/telegram/receipt")({
  server: { handlers: {
    GET: async ({ request }) => {
      const id = new URL(request.url).searchParams.get("id") || "";
      const result = await findPublicVetoReceipt(id);
      if (!("receipt" in result)) return fail(result.status, result.reason);
      return Response.json({ ok:true, receipt:result.receipt }, {headers:noStore});
    },
    POST: async ({ request }) => {
      if (process.env.VETO_ONE_RECEIPTS_ENABLED !== "true")
        return fail(503,"RECEIPTS_DISABLED");
      const token = process.env.VETO_TELEGRAM_BOT_TOKEN;
      if (!token) return fail(503,"BOT_NOT_CONFIGURED");
      if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json") ||
          Number(request.headers.get("content-length") || 0) > 10_000)
        return fail(400,"INVALID_REQUEST");
      try {
        const raw = await request.text();
        if (raw.length > 10_000) return fail(413,"REQUEST_TOO_LARGE");
        const submission = parseTelegramVerifiedSubmission(JSON.parse(raw),token);
        if (!submission) return fail(401,"INVALID_OR_EXPIRED_TELEGRAM_IDENTITY");
        const isAdmin = await telegramUserAdminOfChannel(token,submission.draft.channelId,submission.userId);
        if (!isAdmin) return fail(403,"CHANNEL_ADMIN_NOT_VERIFIED");
        const saved = await persistVetoReceipt(submission.userId,submission.draft);
        if (!("receipt" in saved)) return fail(saved.status,saved.reason);
        return Response.json({ok:true,receipt:saved.receipt},{status:saved.status,headers:noStore});
      } catch {return fail(400,"INVALID_REQUEST");}
    },
  }},
});
