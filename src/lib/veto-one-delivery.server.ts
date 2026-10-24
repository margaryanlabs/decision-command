import { timingSafeEqual } from "node:crypto";

type Job={jobId:number;userId:number;receiptId:string;text:string};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const validInt=(x:unknown):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>0;
function config(){
  const raw=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL;
  const secret=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bot=process.env.VETO_TELEGRAM_BOT_TOKEN;
  if(!raw||!secret||secret.length<20||!bot||bot.length<15)return null;
  try{
    const url=new URL(raw);
    if(url.protocol!=="https:"||url.pathname!=="/"||url.username||url.password||url.search||url.hash)return null;
    return {rpc:url.origin+"/rest/v1/rpc",secret,bot};
  }catch{return null;}
}
export function verifyVetoDispatchSecret(submitted:string|null,configured:string|undefined):boolean{
  if(!configured||!submitted||configured.length<32||configured.length>256||
    !/^[A-Za-z0-9_-]+$/.test(configured))return false;
  const a=Buffer.from(submitted,"utf8"),b=Buffer.from(configured,"utf8");
  return a.length===b.length&&timingSafeEqual(a,b);
}
export function parseVetoClaimedJob(value:unknown):Job|null{
  if(!Array.isArray(value)||value.length!==1)return null;
  const row=value[0];
  if(!row||typeof row!=="object"||Array.isArray(row))return null;
  const v=row as Record<string,unknown>;
  if(!validInt(v.job_id)||!validInt(v.telegram_user_id)||typeof v.receipt_id!=="string"||
    !uuid.test(v.receipt_id)||typeof v.message_text!=="string"||
    v.message_text.length<30||v.message_text.length>3500||
    !v.message_text.startsWith("VETO ONE · Проверенная публикация\n")||
    !v.message_text.includes("Не торговый сигнал"))return null;
  return {jobId:v.job_id,userId:v.telegram_user_id,receiptId:v.receipt_id,text:v.message_text};
}
async function rpc(cfg:NonNullable<ReturnType<typeof config>>,method:string,body:Record<string,unknown>) {
  const response=await fetch(cfg.rpc+"/"+method,{
    method:"POST",cache:"no-store",signal:AbortSignal.timeout(7000),
    headers:{
      apikey:cfg.secret,Authorization:"Bearer "+cfg.secret,
      "Content-Type":"application/json",
    },
    body:JSON.stringify(body),
  });
  if(!response.ok)throw Error("RPC_UNAVAILABLE");
  const raw=await response.text();
  if(raw.length>5000)throw Error("RPC_RESPONSE_TOO_LARGE");
  return JSON.parse(raw) as unknown;
}
const result=(code:string)=>({code,dispatched:false});
/**
 * One at-most-once dispatch attempt per invocation, not a repeating scheduler.
 * No reachable branch can send if the 3 independently configured gates are off:
 * server flag, DB kill switch/claim function, fresh delivery consent.
 */
export async function attemptVetoOneDelivery(){
  if(process.env.VETO_ONE_DELIVERY_ENABLED!=="true" ||
     process.env.VETO_ONE_PRIVATE_BOT_EVENTS_ENABLED!=="true")
    return result("DELIVERY_DISABLED");
  const cfg=config();
  if(!cfg)return result("DELIVERY_NOT_CONFIGURED");
  let job:Job|null=null;
  try{
    const claimed=await rpc(cfg,"veto_one_claim_delivery_job",{});
    if(Array.isArray(claimed)&&claimed.length===0)return result("NO_ELIGIBLE_JOBS");
    job=parseVetoClaimedJob(claimed);
    if(!job)return result("INVALID_CLAIM");
    const allowed=await rpc(cfg,"veto_one_delivery_still_allowed",{p_job_id:job.jobId});
    if(allowed!==true){
      await rpc(cfg,"veto_one_complete_delivery_job",{p_job_id:job.jobId,p_sent:false});
      return result("CONSENT_REVOKED");
    }
    // Exactly one network attempt. No automatic retry on timeouts/unknown outcome:
    // Telegram can accept a message even if the HTTP acknowledgement is lost.
    let sent=false,messageId:number|null=null,blocked=false;
    try{
      const response=await fetch("https://api.telegram.org/bot"+cfg.bot+"/sendMessage",{
        method:"POST",cache:"no-store",signal:AbortSignal.timeout(6500),
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({chat_id:job.userId,text:job.text,
          disable_notification:true,link_preview_options:{is_disabled:true}}),
      });
      blocked=response.status===403;
      if(response.ok){
        const body:unknown=await response.json();
        if(body&&typeof body==="object"&&!Array.isArray(body)){
          const b=body as Record<string,unknown>;
          const msg=b.result;
          if(b.ok===true&&msg&&typeof msg==="object"&&!Array.isArray(msg)){
            const id=(msg as Record<string,unknown>).message_id;
            if(validInt(id)){sent=true;messageId=id;}
          }
        }
      }
    }catch{ /* Ambiguous outcome => terminal failure, never auto retry. */ }
    if(blocked){
      try{await rpc(cfg,"veto_one_revoke_delivery_after_denial",{p_user_id:job.userId});}
      catch{ /* Do not send again on failure. */ }
    }
    await rpc(cfg,"veto_one_complete_delivery_job",{
      p_job_id:job.jobId,p_sent:sent,p_message_id:messageId,
    });
    return {code:sent?"DELIVERED":"DELIVERY_FAILED_NO_RETRY",dispatched:sent};
  }catch{
    // If claim was made but finish failed, its state stays "claimed" forever.
    // This is deliberate at-most-once behavior.
    return result("DELIVERY_UNAVAILABLE");
  }
}
