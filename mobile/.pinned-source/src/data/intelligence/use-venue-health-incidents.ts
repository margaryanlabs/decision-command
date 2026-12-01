import { useEffect, useMemo, useState } from "react";
import { fetchPublicReadModelRows, publicReadModelConfigured, type PublicReadModelTransport } from "@/lib/public-read-model";

export type VenueHealthIncident={id:number;event_ts:string;venue:string;symbol:string;event_type:"QUARANTINED"|"RECOVERING"|"RECOVERED";from_status:string|null;to_status:string;score:number;reason:string};
async function fetchRows(signal:AbortSignal):Promise<VenueHealthIncident[]>{return fetchPublicReadModelRows<VenueHealthIncident>("/veto_venue_health_incidents?select=*&order=event_ts.desc&limit=40",signal)}
export function useVenueHealthIncidents(){
 const [rows,setRows]=useState<VenueHealthIncident[]>([]),[error,setError]=useState<string>();
 const [transport,setTransport]=useState<PublicReadModelTransport>(publicReadModelConfigured?"CONNECTING":"MISSING_ENV");
 useEffect(()=>{if(!publicReadModelConfigured){setTransport("MISSING_ENV");setError("SUPABASE_ENV_MISSING");return;}let alive=true;let timer:number|undefined;const refresh=()=>{const controller=new AbortController();fetchRows(controller.signal).then(data=>{if(!alive)return;setRows(data);setTransport(data.length?"LIVE":"EMPTY");setError(undefined)}).catch(e=>{if(!alive)return;setTransport("DEGRADED");setError(e instanceof Error?e.message:String(e))}).finally(()=>{if(alive)timer=window.setTimeout(refresh,5000)});return controller};const controller=refresh();return()=>{alive=false;controller.abort();if(timer)window.clearTimeout(timer)}},[]);
 const last24h=useMemo(()=>{const cutoff=Date.now()-24*60*60*1000;return rows.filter(r=>new Date(r.event_ts).getTime()>=cutoff)},[rows]);
 const activeRecovery=useMemo(()=>{const latest=new Map<string,VenueHealthIncident>();for(const row of rows){const key=`${row.venue}:${row.symbol}`;if(!latest.has(key))latest.set(key,row)}return [...latest.values()].filter(r=>r.event_type!=="RECOVERED")},[rows]);
 const reasonCode=transport==="MISSING_ENV"?"SUPABASE_ENV_MISSING":transport==="DEGRADED"?"VENUE_INCIDENTS_READ_MODEL_UNREACHABLE":transport==="EMPTY"?"VENUE_INCIDENTS_EMPTY":transport==="CONNECTING"?"VENUE_INCIDENTS_CONNECTING":"VENUE_INCIDENTS_LIVE";
 return{rows,last24h,activeRecovery,error,transport,reasonCode};
}
