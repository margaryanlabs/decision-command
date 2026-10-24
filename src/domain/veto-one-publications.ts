import type { VetoOneCheck } from "./veto-one-miniapp.ts";
import { buildVetoOneShareText } from "./veto-one-miniapp.ts";

export type ObservedChannelPost = {
  receiptId: string;
  channelId: string;
  messageId: number;
  messageText: string;
  telegramTimestamp: string;
};
const ID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const TAG="\nКвитанция VETO: ";
export const VETO_ONE_PUBLICATION_TOKEN=TAG;

export function makeVetoOneChannelPost(check: VetoOneCheck, receiptId: string) {
  if (!ID.test(receiptId)) throw Error("INVALID_RECEIPT_ID");
  return buildVetoOneShareText(check) + TAG + receiptId.toLowerCase();
}
/** Only a bot-observed ORIGINAL channel_post is eligible; never edited_channel_post. */
export function parseVetoOneChannelPost(update: unknown, nowMs=Date.now()): ObservedChannelPost | null {
  if (!update || typeof update!=="object" || Array.isArray(update)) return null;
  const row=update as Record<string,unknown>;
  if (!Number.isSafeInteger(row.update_id)) return null;
  const post=row.channel_post;
  if (!post || typeof post!=="object" || Array.isArray(post)) return null;
  const message=post as Record<string,unknown>;
  const chat=message.chat;
  if (!chat || typeof chat!=="object" || Array.isArray(chat)) return null;
  const c=chat as Record<string,unknown>;
  if (c.type!=="channel" || !Number.isSafeInteger(c.id) || (c.id as number)>=-1000000000000) return null;
  if (!Number.isSafeInteger(message.message_id) || (message.message_id as number)<=0 ||
      !Number.isSafeInteger(message.date)) return null;
  const date=Number(message.date)*1000;
  if (!Number.isFinite(nowMs) || nowMs-date>7*86400000 || date-nowMs>120000) return null;
  if (typeof message.text!=="string" || message.text.length>2500) return null;
  const match=message.text.match(/\nКвитанция VETO: ([0-9a-f-]{36})$/i);
  if (!match || !ID.test(match[1] || "")) return null;
  const body=message.text.slice(0,-(TAG.length+36));
  if (!body.startsWith("VETO ONE / ПРОВЕРКА РИСКА\n") || body.length<30) return null;
  return {
    receiptId:match[1]!.toLowerCase(),
    channelId:String(c.id),
    messageId:Number(message.message_id),
    messageText:message.text,
    telegramTimestamp:new Date(date).toISOString(),
  };
}
/** Content and channel must match the existing immutable receipt exactly. */
export function matchesVetoOneReceipt(post: ObservedChannelPost, row: {
  id:string;channel_id:string|number;risk_summary:string;issued_at:string;
}): boolean {
  if (post.receiptId!==row.id.toLowerCase() || post.channelId!==String(row.channel_id)) return false;
  if (post.messageText!==row.risk_summary+TAG+row.id.toLowerCase()) return false;
  const created=Date.parse(row.issued_at),posted=Date.parse(post.telegramTimestamp);
  // Telegram dates have second precision. One minute tolerance for clock skew only.
  if (!Number.isFinite(created)||!Number.isFinite(posted)||posted<created-60000)return false;
  return true;
}
