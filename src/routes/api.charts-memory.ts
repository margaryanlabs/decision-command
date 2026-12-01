import {mobileOrigin,mobilePreflight} from "@/lib/veto-mobile-preview-origin.server";
import { createFileRoute } from "@tanstack/react-router";
import { verifyVetoChartsUser } from "@/lib/veto-charts-auth.server";
import { reviewProspectiveDecisionMemory } from "@/domain/veto-decision-memory-review";
import {publicMemoryFailureCode} from "@/domain/veto-charts-v123-memory-readiness";
import {listV176OwnerMemory,v176MemoryReadEnabled} from "@/lib/veto-charts-v176-memory.server";
import {checkChartsPaidCapability} from "@/lib/veto-charts-tier-access.server";
import {
  issueProspectiveChartReceipt,
  listProspectiveChartReceipts,
  prospectiveMemoryWritesEnabled,
} from "@/lib/chart-prospective-memory.server";

const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "Vary": "Authorization",
  "X-Content-Type-Options": "nosniff",
};
const reply = (payload: object, status = 200) =>
  Response.json(payload, { status, headers });
const symbols = new Set(["BTC", "ETH", "SOL"]);
const intervals = new Set(["5m", "15m", "1h", "4h", "1d"]);

/** Prevent unbounded body buffering; the only accepted fields are symbol/interval. */
async function readSmallJSON(request: Request) {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))
    return null;
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > 128) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const part of chunks) {
    bytes.set(part, offset);
    offset += part.byteLength;
  }
  try {
    const obj: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
    const data = obj as Record<string, unknown>;
    if (
      Object.keys(data).length !== 2 ||
      typeof data["symbol"] !== "string" ||
      typeof data["interval"] !== "string" ||
      !symbols.has(data["symbol"]) ||
      !intervals.has(data["interval"])
    ) return null;
    return {
      symbol: data["symbol"] as "BTC" | "ETH" | "SOL",
      interval: data["interval"] as "5m" | "15m" | "1h" | "4h" | "1d",
    };
  } catch {
    return null;
  }
}

export const Route = createFileRoute("/api/charts-memory")({
  server: {
    handlers: {
      OPTIONS:({request})=>mobilePreflight(request,"memory"),
      GET: ({request})=>mobileOrigin(request,"memory",async(request)=>{
        let user;
        try { user = await verifyVetoChartsUser(request); }
        catch { return reply({ ok: false, code: "AUTH_UNAVAILABLE" }, 503); }
        if (!user) return reply({ ok: false, code: "AUTH_REQUIRED" }, 401);
        try {
          const result = await listProspectiveChartReceipts(user.id);
          if (result.status !== "OK")
            return reply({ok:false,code:
              result.status==="RECEIPT_INTEGRITY_FAILED"?
              "RECEIPT_INTEGRITY_FAILED":publicMemoryFailureCode(result.status)},503);
          const review=reviewProspectiveDecisionMemory(result.receipts);
          if(review.state==="WITHHELD")
            return reply({ok:false,code:"MEMORY_REVIEW_INTEGRITY_FAILED",reason:review.reason},503);
          // Existing V120 prospective-memory payload remains unchanged.
          // V176 is an OPTIONAL owner-scoped research extension, never
          // a replacement or a backfill of older chart hypotheses.
          const v176Enabled=v176MemoryReadEnabled();
          // Older V120 owner receipts must remain readable on Free.
          // Only the OPTIONAL V176 deep research view requires active Pro.
          const v176Access=v176Enabled
            ?await checkChartsPaidCapability(user.id,"RESEARCH_MEMORY"):null;
          const v176Allowed=v176Access?.status==="GRANTED";
          const v176Research=v176Allowed
            ?await listV176OwnerMemory(user.id):null;
          return reply({
            ok: true,
            receipts: result.receipts,
            review,
            scope: "PROSPECTIVE_RECEIPTS_ONLY",
            calibration: null,
            writeEnabled: prospectiveMemoryWritesEnabled(user.id),
            v176Research:v176Research,
            v176State:!v176Enabled?"DISABLED":
              v176Access?.status==="UNAVAILABLE"?"UNAVAILABLE":
              v176Access?.status!=="GRANTED"?"PLAN_REQUIRED":
              v176Research?"READY":"UNAVAILABLE",
          });
        } catch {
          return reply({ ok: false, code: "STORE_UNAVAILABLE" }, 503);
        }
      }),
      POST:({request})=>mobileOrigin(request,"memory",async(request)=>{
        let user;
        try { user = await verifyVetoChartsUser(request); }
        catch { return reply({ ok: false, code: "AUTH_UNAVAILABLE" }, 503); }
        if (!user) return reply({ ok: false, code: "AUTH_REQUIRED" }, 401);
        const input = await readSmallJSON(request);
        if (!input) return reply({ ok: false, code: "INVALID_REQUEST" }, 400);
        try {
          const result = await issueProspectiveChartReceipt({
            ownerId: user.id, symbol: input.symbol, interval: input.interval,
          });
          const status = result.status === "RECORDED" ? 201 :
            result.status === "ALREADY_RECORDED" ? 409 :
            result.status === "TOO_SOON" ? 429 :
            result.status === "NO_CAPTUREABLE_SCENARIO" ? 422 : 503;
          return reply({
            ok: result.status === "RECORDED",
            ...result,
            note: "Server-recorded research hypothesis; NOT a trade signal or verified return.",
          }, status);
        } catch {
          return reply({ ok: false, code: "SOURCE_OR_STORE_UNAVAILABLE" }, 503);
        }
      }),
    },
  },
});
