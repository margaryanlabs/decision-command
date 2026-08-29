import { useEffect, useMemo, useState } from "react";
import { fetchPublicReadModelRows, publicReadModelConfigured, type PublicReadModelTransport } from "@/lib/public-read-model";

export type VenueHealthLatest={venue:string;symbol:string;updated_at:string;status:"HEALTHY"|"QUARANTINED";score:number;bad_streak:number;good_streak:number;failures:number;quarantines:number;reason:string};
async function fetchRows(signal:AbortSignal):Promise<VenueHealthLatest[]>{return fetchPublicReadModelRows<VenueHealthLatest>("/veto_venue_health_latest?select=*&order=score.asc,venue.asc,symbol.asc",signal)}
export function useVenueHealthLatest(){
 const [rows,setRows]=useState<VenueHealthLatest[]>([]),[error,setError]=useState<string>();
 const [transport,setTransport]=useState<PublicReadModelTransport>(publicReadModelConfigured?"CONNECTING":"MISSING_ENV");
 useEffect(()=>{if(!publicReadModelConfigured){setTransport("MISSING_ENV");setError("SUPABASE_ENV_MISSING");return;}let alive=true;let timer:number|undefined;const refresh=()=>{const controller=new AbortController();fetchRows(controller.signal).then(data=>{if(!alive)return;setRows(data);setTransport(data.length?"LIVE":"EMPTY");setError(undefined)}).catch(e=>{if(!alive)return;setTransport("DEGRADED");setError(e instanceof Error?e.message:String(e))}).finally(()=>{if(alive)timer=window.setTimeout(refresh,5000)});return controller};const controller=refresh();return()=>{alive=false;controller.abort();if(timer)window.clearTimeout(timer)}},[]);
 const quarantined=useMemo(()=>rows.filter(r=>r.status==="QUARANTINED"),[rows]);
 const averageScore=useMemo(()=>rows.length?rows.reduce((sum,row)=>sum+row.score,0)/rows.length:0,[rows]);
 const reasonCode=transport==="MISSING_ENV"?"SUPABASE_ENV_MISSING":transport==="DEGRADED"?"VENUE_HEALTH_READ_MODEL_UNREACHABLE":transport==="EMPTY"?"VENUE_HEALTH_NOT_PUBLISHED":transport==="CONNECTING"?"VENUE_HEALTH_CONNECTING":"VENUE_HEALTH_LIVE";
 return{rows,quarantined,averageScore,error,transport,reasonCode};
}
