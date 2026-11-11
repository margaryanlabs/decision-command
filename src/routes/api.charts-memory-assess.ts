import { createFileRoute } from "@tanstack/react-router";
import { verifyVetoChartsUser } from "@/lib/veto-charts-auth.server";
import { assessRecordedChartHypotheses } from "@/lib/chart-prospective-memory.server";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
};
const reply = (data: object, status: number) => Response.json(data, {status, headers});

export const Route = createFileRoute("/api/charts-memory-assess")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let user;
        try { user = await verifyVetoChartsUser(request); }
        catch { return reply({ok:false, code:"AUTH_UNAVAILABLE"}, 503); }
        if (!user) return reply({ok:false, code:"AUTH_REQUIRED"}, 401);
        if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))
          return reply({ok:false, code:"JSON_REQUIRED"}, 415);
        if (Number(request.headers.get("content-length")) > 128)
          return reply({ok:false, code:"INVALID_REQUEST"}, 400);
        // Hard cap even if Content-Length is absent.
        const reader = request.body?.getReader();
        if (!reader) return reply({ok:false, code:"INVALID_REQUEST"}, 400);
        let received = 0;
        const pieces: Uint8Array[] = [];
        while (true) {
          const {done, value} = await reader.read();
          if (done) break;
          received += value.byteLength;
          if (received > 128) {
            await reader.cancel();
            return reply({ok:false, code:"INVALID_REQUEST"}, 400);
          }
          pieces.push(value);
        }
        let input: unknown;
        try {
          const bytes = new Uint8Array(received);
          let index = 0;
          for (const part of pieces) { bytes.set(part,index); index += part.byteLength; }
          input = JSON.parse(new TextDecoder().decode(bytes));
        } catch { return reply({ok:false, code:"INVALID_REQUEST"}, 400); }
        if (!input || typeof input !== "object" || Array.isArray(input) ||
            Object.keys(input).length !== 1)
          return reply({ok:false, code:"INVALID_REQUEST"}, 400);
        const receiptId = (input as {receiptId?: unknown}).receiptId;
        if (typeof receiptId !== "string" ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(receiptId))
          return reply({ok:false, code:"INVALID_REQUEST"}, 400);
        try {
          const result = await assessRecordedChartHypotheses(user.id, receiptId);
          const status = result.status === "ASSESSED" || result.status === "ALREADY_ASSESSED" ? 200 :
            result.status === "HORIZON_PENDING" ? 202 :
            result.status === "NOT_FOUND" ? 404 :
            result.status === "INVALID_RECEIPT" || result.status === "RECEIPT_INTEGRITY_FAILED" ? 422 : 503;
          return reply({ok: status === 200, ...result,
            note: "Observed close-bar checks only. Not a calibrated win rate, trading result or prediction probability.",
          }, status);
        } catch {
          return reply({ok:false, code:"SOURCE_OR_STORE_UNAVAILABLE"}, 503);
        }
      },
    },
  },
});
