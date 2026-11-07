/**
 * Durable, idempotent market journal / Telegram outbox.
 * Server-only Supabase service key. NEVER import from browser code.
 */
const LIMIT=48_000;
const asObj=(x)=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const EVENT_ID=/^[a-f0-9]{64}$/;
export function createSentinelStore({
  url,key,fetchImpl=globalThis.fetch,now=()=>Date.now(),
}){
  const parsed=new URL(url||"");
  if(parsed.protocol!=="https:" || !/^[a-z0-9-]+\.supabase\.co$/.test(parsed.hostname)||
    parsed.username||parsed.password||parsed.port||parsed.pathname!=="/"||
    typeof key!=="string"||key.length<24)
    throw Error("SENTINEL_PERSISTENCE_NOT_CONFIGURED");
  const base=parsed.origin+"/rest/v1/";
  const headers={
    apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",
    Accept:"application/json",
  };
  async function send(table,method,params="",body=null,extraPrefer=""){
    const response=await fetchImpl(base+table+params,{
      method,headers:{...headers,...(extraPrefer?{Prefer:extraPrefer}:{})},
      signal:AbortSignal.timeout(6_000),
      ...(body!==null?{body:JSON.stringify(body)}:{}),
    });
    if(!response.ok)throw Error("SENTINEL_DB_HTTP_"+response.status);
    const type=response.headers?.get("content-type")??"";
    const raw=await response.text();
    if(raw.length>LIMIT)throw Error("SENTINEL_DB_OVERSIZED");
    if(!raw)return [];
    if(!type.includes("application/json"))throw Error("SENTINEL_DB_NON_JSON");
    const parsed=JSON.parse(raw);
    if(!Array.isArray(parsed))throw Error("SENTINEL_DB_SCHEMA");
    return parsed;
  }
  return {
    /** Only a previously unseen real exchange event may enter the outbox. */
    async append(event,{notify=false}={}){
      if(!asObj(event)||!EVENT_ID.test(event.event_id)||!["BTC","ETH","SOL"].includes(event.symbol)||
        !["LARGE_PRINT","SUSTAINED_BOOK_IMBALANCE"].includes(event.kind))
        throw Error("SENTINEL_EVENT_REJECTED");
      const result=await send("veto_sentinel_events","POST","?on_conflict=event_id",
        {...event,delivery_state:notify?"PENDING":"DISABLED",delivery_attempts:0},
        "resolution=ignore-duplicates,return=representation");
      return result.length===1&&result[0]?.event_id===event.event_id;
    },
    async heartbeat(symbol,sourceTime,state="OBSERVING"){
      if(!["BTC","ETH","SOL"].includes(symbol)||!["OBSERVING","DEGRADED","STARTING"].includes(state))
        throw Error("SENTINEL_HEARTBEAT_INVALID");
      const last=Number.isSafeInteger(sourceTime)&&sourceTime>0?
        new Date(sourceTime).toISOString():null;
      await send("veto_sentinel_status","POST","?on_conflict=symbol",{
        symbol,venue:"Hyperliquid",source_channel:"L2_BOOK",
        state,last_message_at:last,checked_at:new Date(now()).toISOString(),
        source_rule:"FRESH_EXCHANGE_L2_TIME_ONLY",trading_authorized:false,
      },"resolution=merge-duplicates,return=minimal");
    },
    async pending(){
      const rows=await send("veto_sentinel_events","GET",
        "?select=event_id,symbol,kind,side,price,quote_notional,source_time,observed_at,delivery_attempts&delivery_state=eq.PENDING&order=observed_at.asc&limit=30");
      return rows.filter(x=>asObj(x)&&EVENT_ID.test(x.event_id));
    },
    async delivery(id,state,attempts){
      if(!EVENT_ID.test(id)||!["SENT","FAILED","EXPIRED","PENDING"].includes(state)||
        !Number.isInteger(attempts)||attempts<0||attempts>3)
        throw Error("SENTINEL_DELIVERY_INVALID");
      return send("veto_sentinel_events","PATCH",
        "?event_id=eq."+id+"&delivery_state=eq.PENDING",
        {delivery_state:state,delivery_attempts:attempts},
        "return=representation");
    },
    async prune(){
      // No user data; retain <=30 days of public, source-dated market records.
      const cutoff=encodeURIComponent(new Date(now()-30*86_400_000).toISOString());
      return send("veto_sentinel_events","DELETE",
        "?observed_at=lt."+cutoff,null,"return=minimal");
    },
  };
}
