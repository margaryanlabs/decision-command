/** Telegram channel community: verified opt-in only, no investment rankings. */
export const VETO_ONE_CHANNEL_ID = /^-100[1-9][0-9]{5,13}$/;
export const VETO_ONE_RECEIPT_ID = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

export type CommunityAction = "join" | "leave";
export function parseVetoOneCommunityAction(value: unknown): {action: CommunityAction; channelId: string} | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row=value as Record<string, unknown>;
  if (Object.keys(row).some(key=>!["action","channelId"].includes(key))) return null;
  if ((row.action!=="join" && row.action!=="leave") ||
      typeof row.channelId!=="string" || !VETO_ONE_CHANNEL_ID.test(row.channelId)) return null;
  return {action:row.action,channelId:row.channelId};
}

const cleanTitle=(value:unknown) => typeof value==="string" &&
  value.length>0 && value.length<=120 && !/[<>\u0000-\u001f]/.test(value) ? value : null;
export type PublicVetoCommunityChannel = {
  channelId:string;title:string;listedAt:string;
};
export type PublicVetoCommunityPublication = {
  receiptId:string;title:string;issuedAt:string;publishedAt:string;
  messageId:number;summary:string;
};
export function sanitizeCommunityDirectory(value:unknown):PublicVetoCommunityChannel[] {
  if(!Array.isArray(value)||value.length>25)return [];
  const seen=new Set<string>();
  return value.flatMap((v:unknown)=>{
    if (!v || typeof v!=="object" || Array.isArray(v))return [];
    const row=v as Record<string,unknown>,id=String(row.channel_id ?? "");
    const title=cleanTitle(row.title);
    if(!VETO_ONE_CHANNEL_ID.test(id) || seen.has(id) || !title ||
        typeof row.registered_at!=="string" || !Number.isFinite(Date.parse(row.registered_at)))return [];
    seen.add(id);
    return [{channelId:id,title,listedAt:row.registered_at}];
  }).slice(0,20);
}

export function assembleVetoCommunityFeed(channelId:string,publicationRows:unknown,receiptRows:unknown) {
  if(!VETO_ONE_CHANNEL_ID.test(channelId))return [];
  if(!Array.isArray(publicationRows)||publicationRows.length>25 ||
      !Array.isArray(receiptRows)||receiptRows.length>25)return [];
  const receipts=new Map<string,Record<string,unknown>>();
  for(const item of receiptRows){
    if(!item || typeof item!=="object" || Array.isArray(item))continue;
    const row=item as Record<string,unknown>;
    if(typeof row.id!=="string" || !VETO_ONE_RECEIPT_ID.test(row.id) ||
       String(row.channel_id)!==channelId)continue;
    receipts.set(row.id.toLowerCase(),row);
  }
  const results:PublicVetoCommunityPublication[]=[];
  const seen=new Set<string>();
  for(const item of publicationRows){
    if(!item || typeof item!=="object" || Array.isArray(item))continue;
    const row=item as Record<string,unknown>;
    const id=typeof row.receipt_id==="string"?row.receipt_id.toLowerCase():"";
    if(!VETO_ONE_RECEIPT_ID.test(id)||String(row.channel_id)!==channelId||seen.has(id))continue;
    const source=receipts.get(id);
    const title=cleanTitle(source?.title),summary=source?.risk_summary;
    const issuedAt=source?.issued_at,postedAt=row.telegram_posted_at;
    const messageId=Number(row.message_id);
    if(!source||!title||typeof summary!=="string"||summary.length>750||
       !summary.startsWith("VETO ONE / ПРОВЕРКА РИСКА\n") ||
       typeof issuedAt!=="string"||typeof postedAt!=="string"||
       !Number.isFinite(Date.parse(issuedAt))||!Number.isFinite(Date.parse(postedAt))||
       !Number.isSafeInteger(messageId)||messageId<=0)continue;
    seen.add(id);
    results.push({receiptId:id,title,issuedAt,publishedAt:postedAt,messageId,summary});
  }
  return results.slice(0,20);
}
