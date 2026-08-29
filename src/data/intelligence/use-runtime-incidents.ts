import { useEffect, useState } from "react";
import { fetchPublicReadModelRows, publicReadModelConfigured, type PublicReadModelTransport } from "@/lib/public-read-model";

export type RuntimeIncident={id:number;worker_id:string;occurred_at:string;severity:"INFO"|"WARN"|"CRITICAL";event_type:string;previous_status:string|null;current_status:string|null;detail:string|null};

async function fetchIncidents(signal:AbortSignal):Promise<RuntimeIncident[]>{return fetchPublicReadModelRows<RuntimeIncident>("/veto_runtime_incidents_latest?select=*&order=occurred_at.desc&limit=50",signal)}

export function useRuntimeIncidents(){
 const [incidents,setIncidents]=useState<RuntimeIncident[]>([]);
 const [status,setStatus]=useState<PublicReadModelTransport>(publicReadModelConfigured?"CONNECTING":"MISSING_ENV");
 const [error,setError]=useState<string>();
 useEffect(()=>{
  if(!publicReadModelConfigured){setStatus("MISSING_ENV");setError("SUPABASE_ENV_MISSING");return;}
  let alive=true,timer:number|undefined;
  const refresh=()=>{const controller=new AbortController();fetchIncidents(controller.signal).then(rows=>{if(!alive)return;setIncidents(rows);setStatus(rows.length?"LIVE":"EMPTY");setError(undefined)}).catch(cause=>{if(!alive)return;setStatus("DEGRADED");setError(cause instanceof Error?cause.message:String(cause))}).finally(()=>{if(alive)timer=window.setTimeout(refresh,10000)});return controller};
  const controller=refresh();return()=>{alive=false;controller.abort();if(timer)window.clearTimeout(timer)}
 },[]);
 const reasonCode=status==="MISSING_ENV"?"SUPABASE_ENV_MISSING":status==="DEGRADED"?"RUNTIME_INCIDENT_READ_MODEL_UNREACHABLE":status==="EMPTY"?"RUNTIME_INCIDENTS_EMPTY":status==="CONNECTING"?"RUNTIME_INCIDENTS_CONNECTING":"RUNTIME_INCIDENTS_LIVE";
 return{incidents,status,error,reasonCode};
}
