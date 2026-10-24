import { createHash } from "node:crypto";
import { verifyTelegramInitData } from "./telegram-init-data.server.ts";
import { verifyVetoOneCommunityEvidence } from "./veto-one-community.server.ts";
import { VETO_ONE_CHANNEL_ID, VETO_ONE_RECEIPT_ID } from "../domain/veto-one-community.ts";

const NOWINDOW_MS=72*60*60*1000;
const MAX_CHANNELS=20;
export const PULSE_NO_STORE={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
type Row=Record<string,unknown>;
function config(){
  const raw=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL;
  const key=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!raw||!key||key.length<20)return null;
  try {
    const u=new URL(raw);
    if(u.protocol!=="https:"||u.username||u.password||u.pathname!=="/"||u.search||u.hash)return null;
    return {url:u.origin+"/rest/v1",key};
  }catch{return null;}
}
function headers(key:string,extra:Record<string,string>={}){
  return {apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",...extra};
}
async function getRows(cfg:NonNullable<ReturnType<typeof config>>,table:string,q:URLSearchParams,max=25):Promise<Row[]>{
  const r=await fetch(cfg.url+"/"+table+"?"+q,{
    headers:headers(cfg.key),cache:"no-store",signal:AbortSignal.timeout(6500),
  });
  if(!r.ok)throw Error("PULSE_READ_FAILED");
  const raw=await r.text();
  if(raw.length>35000)throw Error("PULSE_RESPONSE_TOO_LARGE");
  const value:unknown=JSON.parse(raw);
  if(!Array.isArray(value)||value.length>max||value.some(x=>!x||typeof x!=="object"||Array.isArray(x)))
    throw Error("PULSE_INVALID_ROWS");
  return value as Row[];
}
function ids(rows:Row[],key:string,pattern:RegExp){
  return rows.map(x=>x[key]).filter((x):x is string=>typeof x==="string"&&pattern.test(x));
}
export type VetoPulseEvent={
  receiptId:string;channelId:string;channelTitle:string;
  title:string;summary:string;observedAt:string;issuedAt:string;
  source:"TELEGRAM_CHANNEL_POST"; status:"Публикация подтверждена ботом";
};
/**
 * Aggregate only channels currently voluntarily listed, with a 72h observed
 * window. Confirm both stored fingerprints before an event appears.
 * NEVER synthesize market data or claim trading performance.
 */
export async function readVetoOnePulse(nowMs=Date.now()){
  const cfg=config();
  if(!cfg)return {status:503 as const,code:"PULSE_STORAGE_UNAVAILABLE"};
  try{
    const listed=await getRows(cfg,"veto_one_community_channels",new URLSearchParams({
      select:"channel_id,title",listed:"eq.true",order:"registered_at.desc",limit:String(MAX_CHANNELS),
    }),MAX_CHANNELS);
    const channels=new Map<string,string>();
    for(const row of listed){
      const channel=String(row.channel_id??"");
      if(VETO_ONE_CHANNEL_ID.test(channel)&&typeof row.title==="string"&&
        row.title.length>0&&row.title.length<=120&&!/[<>\u0000-\u001f]/.test(row.title)){
        channels.set(channel,row.title);
      }
    }
    if(!channels.size)return {status:200 as const,events:[] as VetoPulseEvent[],
      checkedAt:new Date(nowMs).toISOString(),windowHours:72,scope:"LAST_20_LISTED_CHANNELS"};
    const posts=await getRows(cfg,"veto_one_publications",new URLSearchParams({
      select:"receipt_id,channel_id,telegram_posted_at,message_sha256",
      channel_id:"in.("+[...channels.keys()].join(",")+")",
      telegram_posted_at:"gte."+new Date(nowMs-NOWINDOW_MS).toISOString(),
      order:"telegram_posted_at.desc",limit:"20",
    }));
    const receiptsIds=ids(posts,"receipt_id",VETO_ONE_RECEIPT_ID);
    if(!receiptsIds.length)return {status:200 as const,events:[] as VetoPulseEvent[],
      checkedAt:new Date(nowMs).toISOString(),windowHours:72,scope:"LAST_20_LISTED_CHANNELS"};
    const receipts=await getRows(cfg,"veto_one_receipts",new URLSearchParams({
      select:"id,channel_id,title,risk_summary,summary_sha256,issued_at",
      id:"in.("+receiptsIds.join(",")+")",limit:"20",
    }));
    const byId=new Map(receipts.filter(x=>typeof x.id==="string").map(x=>[String(x.id).toLowerCase(),x]));
    const events:VetoPulseEvent[]=[];
    for(const post of posts){
      const channelId=String(post.channel_id??""),id=String(post.receipt_id??"").toLowerCase();
      const receipt=byId.get(id),time=Date.parse(String(post.telegram_posted_at??""));
      if(!channels.has(channelId)||!receipt||!VETO_ONE_RECEIPT_ID.test(id)||
         !Number.isFinite(time)||time<nowMs-NOWINDOW_MS||time>nowMs+120000||
         !verifyVetoOneCommunityEvidence(post,receipt) ||
         typeof receipt.title!=="string"||typeof receipt.risk_summary!=="string"||
         typeof receipt.issued_at!=="string")continue;
      events.push({receiptId:id,channelId,channelTitle:channels.get(channelId)!,
        title:receipt.title,summary:receipt.risk_summary,
        observedAt:String(post.telegram_posted_at),issuedAt:receipt.issued_at,
        source:"TELEGRAM_CHANNEL_POST",status:"Публикация подтверждена ботом"});
    }
    return {status:200 as const,events,checkedAt:new Date(nowMs).toISOString(),
      windowHours:72,scope:"LAST_20_LISTED_CHANNELS"};
  }catch{return {status:503 as const,code:"PULSE_READ_FAILED"};}
}

function parseFollowRequest(value:unknown) {
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const obj=value as Row;
  if(Object.keys(obj).some(k=>k!=="initData"&&k!=="action"&&k!=="channelId"))return null;
  if(typeof obj.initData!=="string"||typeof obj.action!=="string")return null;
  const action=obj.action;
  if(action!=="list"&&action!=="follow"&&action!=="unfollow")return null;
  if(action==="list") {
    if(obj.channelId!==undefined)return null;
    return {initData:obj.initData,action,channelId:null};
  }
  if(typeof obj.channelId!=="string"||!VETO_ONE_CHANNEL_ID.test(obj.channelId)||
     !Number.isSafeInteger(Number(obj.channelId)))return null;
  return {initData:obj.initData,action,channelId:obj.channelId};
}
/** Telegram signature required on every operation; never accept client user IDs. */
export async function handleVetoPulseFollows(value:unknown,token:string|undefined) {
  const action=parseFollowRequest(value);
  if(!action)return {status:400 as const,code:"INVALID_FOLLOW_REQUEST"};
  const person=verifyTelegramInitData(action.initData,token);
  if(!person)return {status:401 as const,code:"TELEGRAM_SESSION_EXPIRED"};
  const cfg=config();
  if(!cfg)return {status:503 as const,code:"PULSE_STORAGE_UNAVAILABLE"};
  const user=String(person.id);
  try{
    if(action.action==="list"){
      const rows=await getRows(cfg,"veto_one_pulse_follows",new URLSearchParams({
        select:"channel_id",telegram_user_id:"eq."+user,limit:"20",
      }),MAX_CHANNELS);
      const result=rows.map(row=>String(row.channel_id??"")).filter(x=>VETO_ONE_CHANNEL_ID.test(x));
      return {status:200 as const,channels:result,notificationsEnabled:false};
    }
    const channelId=action.channelId!;
    if(action.action==="follow"){
      const visible=await getRows(cfg,"veto_one_community_channels",new URLSearchParams({
        select:"channel_id",channel_id:"eq."+channelId,listed:"eq.true",limit:"1",
      }),1);
      if(visible.length!==1)return {status:404 as const,code:"CHANNEL_NOT_LISTED"};
      const existing=await getRows(cfg,"veto_one_pulse_follows",new URLSearchParams({
        select:"channel_id",telegram_user_id:"eq."+user,limit:"20",
      }),MAX_CHANNELS);
      if(!existing.some(row=>String(row.channel_id)===channelId)&&existing.length>=10)
        return {status:409 as const,code:"PULSE_FOLLOW_LIMIT"};
      const q=new URLSearchParams({on_conflict:"telegram_user_id,channel_id"});
      const response=await fetch(cfg.url+"/veto_one_pulse_follows?"+q,{
        method:"POST",headers:headers(cfg.key,{Prefer:"resolution=ignore-duplicates,return=minimal"}),
        body:JSON.stringify({telegram_user_id:person.id,channel_id:channelId}),
        cache:"no-store",signal:AbortSignal.timeout(6500),
      });
      if(!response.ok)throw Error("FOLLOW_WRITE");
    }else{
      const q=new URLSearchParams({telegram_user_id:"eq."+user,channel_id:"eq."+channelId});
      const response=await fetch(cfg.url+"/veto_one_pulse_follows?"+q,{
        method:"DELETE",headers:headers(cfg.key),cache:"no-store",signal:AbortSignal.timeout(6500),
      });
      if(!response.ok)throw Error("FOLLOW_DELETE");
    }
    return {status:200 as const,action:action.action,channelId,notificationsEnabled:false};
  }catch{return {status:503 as const,code:"PULSE_FOLLOW_UNAVAILABLE"};}
}
