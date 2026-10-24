import { createHash, timingSafeEqual } from "node:crypto";
import { matchesVetoOneReceipt, type ObservedChannelPost } from "../domain/veto-one-publications.ts";

function config() {
  const input=process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key=process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!input||!key||key.length<20) return null;
  try {
    const url=new URL(input);
    if(url.protocol!=="https:"||url.username||url.password||url.search||url.hash)return null;
    return {root:url.origin+"/rest/v1",key};
  }catch{return null;}
}
function headers(key:string,add:Record<string,string>={}) {
  return {apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",...add};
}
type ReceiptEvidence={id:string,channel_id:string|number,risk_summary:string,issued_at:string};
type PublicationRow={receipt_id:string,channel_id:string|number,message_id:number,telegram_posted_at:string,observed_at:string,message_sha256:string};

/** Header proof for Telegram setWebhook secret_token. No raw bot token ever exposed. */
export function verifyVetoTelegramWebhookSecret(submitted:string|null,configured:string|undefined) {
  if (!configured||configured.length<20||configured.length>256||
      !/^[A-Za-z0-9_-]+$/.test(configured)||!submitted)return false;
  const provided=Buffer.from(submitted,"utf8"),required=Buffer.from(configured,"utf8");
  return provided.length===required.length && timingSafeEqual(provided,required);
}
/**
 * Receipt must already exist; the Telegram channel_id, exact Russian summary,
 * timestamp and UUID marker must all match the original bot-observed post.
 */
export async function persistVetoChannelPost(post:ObservedChannelPost) {
  const cfg=config();
  if(!cfg)return {status:503 as const,reason:"STORAGE_NOT_CONFIGURED"};
  try{
    const q=new URLSearchParams({select:"id,channel_id,risk_summary,issued_at",id:"eq."+post.receiptId,limit:"1"});
    const source=await fetch(cfg.root+"/veto_one_receipts?"+q,{
      headers:headers(cfg.key),signal:AbortSignal.timeout(6000),cache:"no-store",
    });
    if(!source.ok)return {status:503 as const,reason:"RECEIPT_LOOKUP_FAILED"};
    const arr:unknown=await source.json();
    if(!Array.isArray(arr)||arr.length!==1)return {status:404 as const,reason:"RECEIPT_NOT_FOUND"};
    const receipt=arr[0] as ReceiptEvidence;
    if(!matchesVetoOneReceipt(post,receipt))return {status:422 as const,reason:"PUBLICATION_DOES_NOT_MATCH"};
    const fingerprint=createHash("sha256").update(post.messageText,"utf8").digest("hex");
    const data={receipt_id:post.receiptId,channel_id:post.channelId,message_id:post.messageId,
      telegram_posted_at:post.telegramTimestamp,message_sha256:fingerprint};
    const response=await fetch(cfg.root+"/veto_one_publications",{
      method:"POST",headers:headers(cfg.key,{Prefer:"return=representation"}),
      body:JSON.stringify(data),signal:AbortSignal.timeout(6000),cache:"no-store",
    });
    if(response.ok)return {status:201 as const,reason:"CHANNEL_POST_OBSERVED"};
    if(response.status!==409)return {status:503 as const,reason:"PUBLICATION_SAVE_FAILED"};
    // The Telegram Bot API retries updates; duplicated exact messages are safe.
    const existing=await readVetoChannelPublication(post.receiptId);
    if(existing.status===200 && existing.publication?.messageId===post.messageId &&
        existing.publication?.channelId===post.channelId &&
        existing.publication?.messageHash===fingerprint)
      return {status:200 as const,reason:"ALREADY_OBSERVED"};
    return {status:409 as const,reason:"PUBLICATION_CONFLICT"};
  }catch{return {status:503 as const,reason:"PUBLICATION_STORAGE_UNAVAILABLE"};}
}

export async function readVetoChannelPublication(receiptId:string):Promise<
 {status:200;publication:{channelId:string;messageId:number;postedAt:string;observedAt:string;messageHash:string}} |
 {status:404|503;publication:null}
> {
  const cfg=config();
  if(!cfg)return {status:503,publication:null};
  try{
    const q=new URLSearchParams({
      select:"channel_id,message_id,telegram_posted_at,observed_at,message_sha256",
      receipt_id:"eq."+receiptId,limit:"1",
    });
    const result=await fetch(cfg.root+"/veto_one_publications?"+q,{
      headers:headers(cfg.key),cache:"no-store",signal:AbortSignal.timeout(6000),
    });
    if(!result.ok)return {status:503,publication:null};
    const arr:unknown=await result.json();
    if(!Array.isArray(arr)||arr.length>1)return {status:503,publication:null};
    if(arr.length===0)return {status:404,publication:null};
    const row=arr[0] as PublicationRow;
    if(!Number.isSafeInteger(Number(row.message_id)) || typeof row.telegram_posted_at!=="string") return {status:503,publication:null};
    return {status:200,publication:{
      channelId:String(row.channel_id),messageId:Number(row.message_id),
      postedAt:row.telegram_posted_at,observedAt:row.observed_at,messageHash:row.message_sha256,
    }};
  }catch{return {status:503,publication:null};}
}
