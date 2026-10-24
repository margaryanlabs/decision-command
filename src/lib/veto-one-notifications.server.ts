import { verifyTelegramInitData } from "./telegram-init-data.server.ts";
import { DEFAULT_VETO_NOTIFICATION_PREFERENCES,
  parseVetoNotificationRequest, VETO_NOTIFICATION_CONSENT_VERSION,
  type VetoNotificationPreferences } from "../domain/veto-one-notifications.ts";

type Row=Record<string,unknown>;
const NO_CACHE={ "Cache-Control":"private, no-store", "X-Content-Type-Options":"nosniff" };
export { NO_CACHE as VETO_NOTIFICATION_HEADERS };

function config() {
  const root=process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key=process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!root || !key || key.length<20) return null;
  try {
    const url=new URL(root);
    if(url.protocol!=="https:" || url.pathname!=="/" || url.search || url.hash ||
       url.username || url.password) return null;
    return {api:url.origin+"/rest/v1/veto_one_notification_preferences",key};
  }catch{return null;}
}
const headers=(key:string,more:Record<string,string>={})=>({
  apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",...more,
});
async function readPreferences(userId:number,cfg:NonNullable<ReturnType<typeof config>>) {
  const q=new URLSearchParams({
    select:"enabled,frequency,consented_at,updated_at",
    telegram_user_id:"eq."+userId,limit:"1",
  });
  const response=await fetch(cfg.api+"?"+q,{
    headers:headers(cfg.key),cache:"no-store",signal:AbortSignal.timeout(6500),
  });
  if(!response.ok)throw Error("PREFS_READ_FAILED");
  const raw=await response.text();
  if(raw.length>1500)throw Error("PREFS_TOO_LARGE");
  const rows:unknown=JSON.parse(raw);
  if(!Array.isArray(rows)||rows.length>1)throw Error("PREFS_INVALID_ROWS");
  if(!rows.length)return {
    ...DEFAULT_VETO_NOTIFICATION_PREFERENCES,consentedAt:null,updatedAt:null,
  };
  const row=rows[0];
  if(!row||typeof row!=="object"||Array.isArray(row))throw Error("PREFS_INVALID");
  const data=row as Row;
  if(typeof data.enabled!=="boolean"||
     (data.frequency!=="daily"&&data.frequency!=="limited"))throw Error("PREFS_INVALID");
  return {
    enabled:data.enabled,frequency:data.frequency,
    consentedAt:typeof data.consented_at==="string"?data.consented_at:null,
    updatedAt:typeof data.updated_at==="string"?data.updated_at:null,
  };
}

/**
 * Every write requires fresh signed Telegram Mini App initData.
 * No client-provided user ID, no entitlement, no implicit opt-in through favorites.
 * The service NEVER invokes Telegram sendMessage.
 */
export async function handleVetoNotificationPreferences(value:unknown,token:string|undefined) {
  const request=parseVetoNotificationRequest(value);
  if(!request)return {status:400 as const,code:"INVALID_NOTIFICATION_REQUEST"};
  const identity=verifyTelegramInitData(request.initData,token);
  if(!identity)return {status:401 as const,code:"TELEGRAM_SESSION_EXPIRED"};
  const cfg=config();
  if(!cfg)return {status:503 as const,code:"NOTIFICATION_STORAGE_UNAVAILABLE"};
  try{
    if(request.action==="read"){
      const preferences=await readPreferences(identity.id,cfg);
      return {status:200 as const,preferences,deliveryEnabled:false};
    }
    const preferences=request.preferences as VetoNotificationPreferences;
    // A revoked feature flag must NOT prevent a previously opted-in user
    // from revoking consent. Enabling requires explicit feature approval.
    if(preferences.enabled && process.env.VETO_ONE_NOTIFICATION_SETTINGS_ENABLED!=="true"){
      return {status:503 as const,code:"NOTIFICATIONS_NOT_READY"};
    }
    const q=new URLSearchParams({
      on_conflict:"telegram_user_id",
      select:"enabled,frequency,consented_at,updated_at",
    });
    const response=await fetch(cfg.api+"?"+q,{
      method:"POST",headers:headers(cfg.key,{
        Prefer:"resolution=merge-duplicates,return=representation",
      }),
      body:JSON.stringify({
        telegram_user_id:identity.id,
        enabled:preferences.enabled,
        frequency:preferences.frequency,
        consent_version:VETO_NOTIFICATION_CONSENT_VERSION,
      }),
      cache:"no-store",signal:AbortSignal.timeout(6500),
    });
    if(!response.ok)throw Error("PREFS_WRITE_FAILED");
    // Read the server-stamped consent after a successful update.
    const confirmed=await readPreferences(identity.id,cfg);
    if(confirmed.enabled!==preferences.enabled ||
       confirmed.frequency!==preferences.frequency)throw Error("PREFS_UNCONFIRMED");
    return {status:200 as const,preferences:confirmed,deliveryEnabled:false};
  }catch{
    return {status:503 as const,code:"NOTIFICATION_PREFERENCES_UNAVAILABLE"};
  }
}
