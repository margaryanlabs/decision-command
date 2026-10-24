import { createHash } from "node:crypto";
import { VETO_ONE_PUBLICATION_TOKEN } from "../domain/veto-one-publications.ts";
import { parseVetoOneCommunityAction, sanitizeCommunityDirectory,
  assembleVetoCommunityFeed, VETO_ONE_CHANNEL_ID, VETO_ONE_RECEIPT_ID
} from "../domain/veto-one-community.ts";
import { verifyTelegramInitData } from "./telegram-init-data.server.ts";
import { telegramUserAdminOfChannel } from "./veto-one-receipts.server.ts";

type Row=Record<string,unknown>;
const CONFIG_ERROR="COMMUNITY_STORAGE_UNAVAILABLE";
export const VETO_ONE_COMMUNITY_HEADERS={
  "Cache-Control":"no-store", "X-Content-Type-Options":"nosniff",
};
function config(){
  const raw=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL;
  const key=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!raw || !key || key.length<20)return null;
  try{
    const url=new URL(raw);
    if(url.protocol!=="https:"||url.username||url.password||url.pathname!=="/"||url.search||url.hash)return null;
    return {root:url.origin+"/rest/v1",key};
  }catch{return null;}
}
function dbHeaders(key:string,extras:Record<string,string>={}){
  return {"apikey":key,"Authorization":"Bearer "+key,"Content-Type":"application/json",...extras};
}
async function dbGet(cfg:NonNullable<ReturnType<typeof config>>,table:string,query:URLSearchParams,maxRecords=25):Promise<Row[]>{
  const res=await fetch(cfg.root+"/"+table+"?"+query,{
    headers:dbHeaders(cfg.key),cache:"no-store",signal:AbortSignal.timeout(7500),
  });
  if(!res.ok)throw Error("COMMUNITY_DB_READ");
  const raw=await res.text();
  if(raw.length>40000)throw Error("COMMUNITY_DB_SIZE");
  const rows:unknown=JSON.parse(raw);
  if(!Array.isArray(rows)||rows.length>maxRecords||rows.some(x=>!x||typeof x!=="object"||Array.isArray(x)))
    throw Error("COMMUNITY_DB_FORMAT");
  return rows as Row[];
}

async function telegramChannelTitle(token:string,channelId:string):Promise<string|null>{
  try{
    const response=await fetch("https://api.telegram.org/bot"+token+"/getChat",{
      method:"POST",cache:"no-store",signal:AbortSignal.timeout(5500),
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({chat_id:channelId}),
    });
    if(!response.ok)return null;
    const payload:unknown=await response.json();
    if(!payload||typeof payload!=="object"||Array.isArray(payload))return null;
    const result=(payload as Row).result;
    if(!result||typeof result!=="object"||Array.isArray(result))return null;
    const row=result as Row;
    if(row.type!=="channel" || String(row.id)!==channelId ||
        typeof row.title!=="string"||row.title.trim().length<1||
        row.title.trim().length>120||/[<>\u0000-\u001f]/.test(row.title))return null;
    return row.title.trim();
  }catch{return null;}
}

/**
 * Explicitly opt in/out. A signed Telegram session + bot AND user channel-admin
 * verification are required on every write. Never accept user-supplied title.
 */
export async function setVetoOneCommunityVisibility(body:unknown,botToken:string|undefined){
  if(!body||typeof body!=="object"||Array.isArray(body))return {status:400 as const,code:"INVALID_REQUEST"};
  const data=body as Row;
  if(Object.keys(data).some(key=>key!=="initData"&&key!=="action"))return {status:400 as const,code:"INVALID_REQUEST"};
  const user=verifyTelegramInitData(data.initData,botToken);
  if(!user)return {status:401 as const,code:"INVALID_TELEGRAM_IDENTITY"};
  const action=parseVetoOneCommunityAction(data.action);
  if(!action||!Number.isSafeInteger(Number(action.channelId)))
    return {status:400 as const,code:"INVALID_CHANNEL_ID"};
  if(!botToken)return {status:503 as const,code:"BOT_NOT_CONFIGURED"};
  const cfg=config();
  if(!cfg)return {status:503 as const,code:CONFIG_ERROR};
  if(!await telegramUserAdminOfChannel(botToken,action.channelId,user.id))
    return {status:403 as const,code:"CHANNEL_ADMIN_NOT_VERIFIED"};
  const title=await telegramChannelTitle(botToken,action.channelId);
  if(!title)return {status:403 as const,code:"CHANNEL_TITLE_NOT_VERIFIED"};
  try{
    const q=new URLSearchParams({on_conflict:"channel_id",select:"channel_id,title,listed,registered_at"});
    const reply=await fetch(cfg.root+"/veto_one_community_channels?"+q,{
      method:"POST",
      headers:dbHeaders(cfg.key,{Prefer:"resolution=merge-duplicates,return=representation"}),
      body:JSON.stringify({channel_id:action.channelId,title,registered_by:user.id,listed:action.action==="join"}),
      cache:"no-store",signal:AbortSignal.timeout(7500),
    });
    if(!reply.ok)return {status:503 as const,code:"COMMUNITY_WRITE_UNAVAILABLE"};
    const records:unknown=await reply.json();
    if(!Array.isArray(records)||records.length!==1)return {status:503 as const,code:"COMMUNITY_WRITE_UNAVAILABLE"};
    return {status:200 as const,channel:{
      channelId:action.channelId,title,listed:action.action==="join",
    }};
  }catch{return {status:503 as const,code:"COMMUNITY_WRITE_UNAVAILABLE"};}
}

export async function getVetoOneCommunityList(){
  const cfg=config();
  if(!cfg)return {status:503 as const,code:CONFIG_ERROR};
  try{
    const rows=await dbGet(cfg,"veto_one_community_channels",new URLSearchParams({
      select:"channel_id,title,registered_at",listed:"eq.true",order:"registered_at.desc",limit:"20",
    }));
    return {status:200 as const,channels:sanitizeCommunityDirectory(rows),
      note:"Добровольный каталог каналов. Наличие в списке не доказывает доходность или качество сигналов."};
  }catch{return {status:503 as const,code:CONFIG_ERROR};}
}

/**
 * Do not display mismatched rows even if a privileged data writer damaged the
 * publication/receipt pair. This checks persisted content integrity, not profit.
 */
export function verifyVetoOneCommunityEvidence(post:unknown,receipt:unknown){
  if(!post || !receipt || typeof post!=="object" || typeof receipt!=="object" ||
     Array.isArray(post) || Array.isArray(receipt))return false;
  const p=post as Row,r=receipt as Row;
  if(typeof p.receipt_id!=="string"||typeof r.id!=="string"||
     p.receipt_id.toLowerCase()!==r.id.toLowerCase()||
     String(p.channel_id)!==String(r.channel_id)||
     typeof r.risk_summary!=="string"||typeof r.summary_sha256!=="string"||
     typeof p.message_sha256!=="string")return false;
  const digest=(text:string)=>createHash("sha256").update(text,"utf8").digest("hex");
  const summary=r.risk_summary;
  return digest(summary)===r.summary_sha256 &&
    digest(summary+VETO_ONE_PUBLICATION_TOKEN+r.id.toLowerCase())===p.message_sha256;
}
export async function getVetoOneCommunityChannel(channelId:string){
  if(!VETO_ONE_CHANNEL_ID.test(channelId)||!Number.isSafeInteger(Number(channelId)))
    return {status:400 as const,code:"INVALID_CHANNEL_ID"};
  const cfg=config();
  if(!cfg)return {status:503 as const,code:CONFIG_ERROR};
  try{
    // Only publicly opted-in channel data may be exposed through the feed.
    const allowed=await dbGet(cfg,"veto_one_community_channels",new URLSearchParams({
      select:"channel_id,title,registered_at",listed:"eq.true",
      channel_id:"eq."+channelId,limit:"1",
    }));
    const channel=sanitizeCommunityDirectory(allowed)[0];
    if(!channel)return {status:404 as const,code:"CHANNEL_NOT_LISTED"};
    const publications=await dbGet(cfg,"veto_one_publications",new URLSearchParams({
      select:"receipt_id,channel_id,message_id,telegram_posted_at,message_sha256",
      channel_id:"eq."+channelId,order:"telegram_posted_at.desc",limit:"21",
    }));
    const ids=publications.map(row=>row.receipt_id).filter(
      (id):id is string=>typeof id==="string"&&VETO_ONE_RECEIPT_ID.test(id)
    );
    if(!ids.length)return {status:200 as const,channel,publicationWindow:[],hasMore:false,
      countWindow:0,limit:20,notPerformance:true};
    const receipts=await dbGet(cfg,"veto_one_receipts",new URLSearchParams({
      select:"id,channel_id,title,risk_summary,summary_sha256,issued_at",
      channel_id:"eq."+channelId,
      id:"in.("+ids.join(",")+")",
      limit:"21",
    }));
    const byId=new Map(receipts.filter(r=>typeof r.id==="string").map(r=>[String(r.id).toLowerCase(),r]));
    const verified=publications.slice(0,20).filter(row=>
      typeof row.receipt_id==="string" &&
      verifyVetoOneCommunityEvidence(row,byId.get(row.receipt_id.toLowerCase()))
    );
    const publicationWindow=assembleVetoCommunityFeed(channelId,verified,receipts);
    return {status:200 as const,channel,publicationWindow,countWindow:publicationWindow.length,
      hasMore:publications.length>20,limit:20,notPerformance:true,
      note:"Показываются только исходные сообщения, наблюдавшиеся ботом. Результаты сделок, исправления и удаления пока не проверяются."};
  }catch{return {status:503 as const,code:CONFIG_ERROR};}
}
