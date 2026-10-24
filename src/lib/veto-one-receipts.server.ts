import { verifyTelegramInitData } from "./telegram-init-data.server.ts";
import { parseVetoReceiptDraft, type VerifiedRiskReceiptDraft } from "../domain/veto-one-receipts.ts";
import { readVetoChannelPublication } from "./veto-one-publications.server.ts";

type TelegramResult = { ok: boolean; result?: unknown };
type ReceiptRow = {
  id: string; request_id: string; telegram_user_id: number; channel_id: string;
  title: string; risk_summary: string; summary_sha256: string;
  issued_at: string; proof_sha256: string;
};

const noStore = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

export function parseTelegramVerifiedSubmission(body: unknown, token: string | undefined) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const row = body as Record<string, unknown>;
  if (Object.keys(row).some(key => !["initData","draft"].includes(key))) return null;
  const user = verifyTelegramInitData(row.initData, token);
  const draft = parseVetoReceiptDraft(row.draft);
  if (!user || !draft) return null;
  return { userId: user.id, draft };
}

async function botApi(token: string, method: string, body: Record<string, string | number>): Promise<unknown> {
  const response = await fetch("https://api.telegram.org/bot" + token + "/" + method, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body), signal: AbortSignal.timeout(5000), cache: "no-store",
  });
  if (!response.ok) return null;
  const json: TelegramResult = await response.json();
  return json.ok ? json.result : null;
}
const isAdmin = (x: unknown) => !!x && typeof x === "object" && "status" in x &&
  (x.status === "administrator" || x.status === "creator");

export async function telegramUserAdminOfChannel(token: string, channelId: string, userId: number) {
  try {
    // A channel requires the bot to be an administrator to rely on membership
    // inspection. Check both the actual bot and the submitting user.
    const me = await botApi(token, "getMe", {});
    if (!me || typeof me !== "object" || !("id" in me) ||
        typeof me.id !== "number" || !Number.isSafeInteger(me.id)) return false;
    const chat = await botApi(token,"getChat",{chat_id:channelId});
    if (!chat || typeof chat !== "object" || !("type" in chat) || chat.type !== "channel")
      return false;
    const botMembership = await botApi(token,"getChatMember",{chat_id:channelId,user_id:me.id});
    if (!isAdmin(botMembership)) return false;
    const member = await botApi(token,"getChatMember",{chat_id:channelId,user_id:userId});
    return isAdmin(member);
  } catch { return false; }
}
function databaseConfig() {
  const root = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!root || !key || key.length < 20) return null;
  try {
    const url = new URL(root);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) return null;
    return { base: url.origin + "/rest/v1/veto_one_receipts", key };
  } catch { return null; }
}
function headers(key: string, more: Record<string, string> = {}) {
  return { "apikey": key, "Authorization": "Bearer " + key, "Content-Type": "application/json", ...more };
}
function publicReceipt(row: ReceiptRow) {
  return { id: row.id, title: row.title, issuedAt: row.issued_at,
    summary: row.risk_summary, summaryHash: row.summary_sha256,
    fingerprint: row.proof_sha256, proofType: "SERVER_TIMESTAMP_ONLY" };
}
function sameSubmission(row: ReceiptRow, userId: number, draft: VerifiedRiskReceiptDraft) {
  return Number(row.telegram_user_id) === userId && String(row.channel_id) === draft.channelId &&
    row.title === draft.title && row.summary_sha256 === draft.summaryHash;
}
export async function persistVetoReceipt(userId: number, draft: VerifiedRiskReceiptDraft) {
  const cfg = databaseConfig();
  if (!cfg) return { status: 503 as const, reason: "STORAGE_NOT_CONFIGURED" };
  const body = {
    telegram_user_id:userId,channel_id:draft.channelId,request_id:draft.requestId,
    title:draft.title,risk_summary:draft.riskSummary,summary_sha256:draft.summaryHash,
  };
  try {
    const reply = await fetch(cfg.base + "?select=id,request_id,telegram_user_id,channel_id,title,risk_summary,summary_sha256,issued_at,proof_sha256", {
      method: "POST", headers: headers(cfg.key, { Prefer:"return=representation" }),
      body:JSON.stringify(body),signal:AbortSignal.timeout(7000),cache:"no-store",
    });
    if (reply.ok) {
      const rows: unknown = await reply.json();
      if (!Array.isArray(rows) || rows.length !== 1) throw Error("INVALID_RECEIPT_WRITE");
      const row = rows[0] as ReceiptRow;
      if (!sameSubmission(row,userId,draft)) throw Error("RECEIPT_MISMATCH");
      return {status:201 as const,receipt:publicReceipt(row)};
    }
    if (reply.status !== 409) return {status:503 as const,reason:"RECEIPT_SAVE_FAILED"};
    // Exact same idempotency key may be retried. Reject changed payloads.
    const query = new URLSearchParams({
      select:"id,request_id,telegram_user_id,channel_id,title,risk_summary,summary_sha256,issued_at,proof_sha256",
      request_id:"eq." + draft.requestId,telegram_user_id:"eq." + userId,limit:"1",
    });
    const existing = await fetch(cfg.base + "?" + query, {
      headers:headers(cfg.key),signal:AbortSignal.timeout(7000),cache:"no-store",
    });
    if (!existing.ok) return {status:503 as const,reason:"RECEIPT_LOOKUP_FAILED"};
    const rows: unknown = await existing.json();
    if (!Array.isArray(rows) || rows.length !== 1) return {status:409 as const,reason:"RECEIPT_CONFLICT"};
    const row = rows[0] as ReceiptRow;
    if (!sameSubmission(row,userId,draft)) return {status:409 as const,reason:"RECEIPT_CONFLICT"};
    return {status:200 as const,receipt:publicReceipt(row)};
  } catch {return {status:503 as const,reason:"RECEIPT_STORAGE_UNAVAILABLE"};}
}
export async function findPublicVetoReceipt(id: string) {
  const cfg = databaseConfig();
  if (!cfg) return {status:503 as const,reason:"STORAGE_NOT_CONFIGURED"};
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(id))
    return {status:400 as const,reason:"INVALID_RECEIPT_ID"};
  try {
    const query = new URLSearchParams({
      select:"id,title,risk_summary,summary_sha256,issued_at,proof_sha256",
      id:"eq."+id,limit:"1",
    });
    const response = await fetch(cfg.base+"?"+query, {
      headers:headers(cfg.key),signal:AbortSignal.timeout(6000),cache:"no-store",
    });
    if (!response.ok) throw Error("READ_UNAVAILABLE");
    const rows: unknown = await response.json();
    if (!Array.isArray(rows) || rows.length !== 1) return {status:404 as const,reason:"NOT_FOUND"};
    const row = rows[0] as ReceiptRow;
    const publication=await readVetoChannelPublication(id);
    return {
      status:200 as const,
      receipt:{
        ...publicReceipt(row),
        publicationStatus:publication.status===200 ? "CHANNEL_POST_OBSERVED" :
          publication.status===404 ? "NOT_OBSERVED" : "STATUS_UNAVAILABLE",
        publication:publication.status===200 ? publication.publication : null,
      },
    };
  } catch {return {status:503 as const,reason:"RECEIPT_STORAGE_UNAVAILABLE"};}
}
export {noStore};
