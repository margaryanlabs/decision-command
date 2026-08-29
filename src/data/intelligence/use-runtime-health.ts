import { useEffect, useMemo, useState } from "react";
import { fetchPublicReadModelRows, publicReadModelConfigured, readModelTransportReason, type PublicReadModelTransport } from "@/lib/public-read-model";

export type RuntimeHealth={worker_id:string;heartbeat_at:string;symbols:string[];research_champion_version:string|null;active_dynamic_shadows:number;last_market_event_at:string|null;last_signal_at:string|null;status:"STARTING"|"HEALTHY"|"DEGRADED"|"STOPPING";freshness_seconds:number|null;detail:string|null};

async function fetchRows(signal:AbortSignal):Promise<RuntimeHealth[]>{return fetchPublicReadModelRows<RuntimeHealth>("/veto_runtime_health_latest?select=*&order=heartbeat_at.desc&limit=5",signal)}

export function useRuntimeHealth(){
 const [rows,setRows]=useState<RuntimeHealth[]>([]),[transport,setTransport]=useState<PublicReadModelTransport>(publicReadModelConfigured?"CONNECTING":"MISSING_ENV"),[error,setError]=useState<string>();
 useEffect(()=>{
  if(!publicReadModelConfigured){setTransport("MISSING_ENV");setError("SUPABASE_ENV_MISSING");return;}
  let alive=true,timer:number|undefined;
  const refresh=()=>{const c=new AbortController();fetchRows(c.signal).then(v=>{if(!alive)return;setRows(v);setTransport(v.length?"LIVE":"EMPTY");setError(undefined)}).catch(e=>{if(!alive)return;setTransport("DEGRADED");setError(e instanceof Error?e.message:String(e))}).finally(()=>{if(alive)timer=window.setTimeout(refresh,10000)});return c};
  const c=refresh();return()=>{alive=false;c.abort();if(timer)window.clearTimeout(timer)}
 },[]);
 const current=rows[0]??null;
 const effective=useMemo(()=>{if(!current)return "OFFLINE" as const;const heartbeatAge=(Date.now()-new Date(current.heartbeat_at).getTime())/1000;if(heartbeatAge>45)return "OFFLINE" as const;if(current.status!=="HEALTHY")return "DEGRADED" as const;return "LIVE" as const},[current]);
 const reasonCode=!publicReadModelConfigured?"SUPABASE_ENV_MISSING":transport==="DEGRADED"?"RUNTIME_READ_MODEL_UNREACHABLE":transport==="EMPTY"?"WORKER_HEARTBEAT_MISSING":effective==="OFFLINE"?"WORKER_HEARTBEAT_STALE":effective==="DEGRADED"?"WORKER_REPORTED_DEGRADED":"RUNTIME_HEALTHY";
 return{current,effective,transport,error,reasonCode,transportReason:readModelTransportReason(transport)}
}
