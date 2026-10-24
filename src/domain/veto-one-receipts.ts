import { createHash } from "node:crypto";

export type VerifiedRiskReceiptRequest = {
  channelId: string;
  title: string;
  riskSummary: string;
  requestId: string;
};
export type VerifiedRiskReceiptDraft = VerifiedRiskReceiptRequest & { summaryHash: string };
const channelIdPattern = /^-100[1-9][0-9]{5,13}$/;
const requestIdPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

/**
 * Timestamp registration only, never a verification of Telegram publication
 * or trading performance. Keep the recorded content sanitized and bounded.
 */
export function parseVetoReceiptDraft(value: unknown): VerifiedRiskReceiptDraft | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (Object.keys(v).some(key => !["channelId","title","riskSummary","requestId"].includes(key))) return null;
  if (typeof v.channelId !== "string" || !channelIdPattern.test(v.channelId) ||
      typeof v.title !== "string" || typeof v.riskSummary !== "string" ||
      typeof v.requestId !== "string" || !requestIdPattern.test(v.requestId)) return null;
  const title = v.title.trim();
  const summary = v.riskSummary.trim();
  if (title.length < 5 || title.length > 100 || summary.length < 30 || summary.length > 750 ||
      /[<>\u0000-\u001f]/.test(title) || /[<>\u0000-\u0008\u000b-\u001f]/.test(summary) ||
      /(?:https?:\/\/|t\.me\/|tg:\/\/)/i.test(title + " " + summary)) return null;
  if (!summary.startsWith("VETO ONE / ПРОВЕРКА РИСКА\n") ||
      !summary.includes("Не торговый сигнал") || !summary.includes("Риск до стопа")) return null;
  return {
    channelId: v.channelId, title, riskSummary: summary,
    requestId: v.requestId.toLowerCase(),
    summaryHash: createHash("sha256").update(summary, "utf8").digest("hex"),
  };
}
export function publicVetoReceiptUrl(base: string, id: string) {
  if (!requestIdPattern.test(id)) throw new Error("INVALID_RECEIPT_ID");
  const url = new URL(base);
  if (url.protocol !== "https:" && !(url.hostname === "localhost" && url.protocol === "http:"))
    throw new Error("INVALID_RECEIPT_ORIGIN");
  return new URL("/telegram?receipt=" + encodeURIComponent(id), url).toString();
}
