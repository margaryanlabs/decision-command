import { useEffect, useState } from "react";

export type RuntimeIncident={id:number;worker_id:string;occurred_at:string;severity:"INFO"|"WARN"|"CRITICAL";event_type:string;previous_status:string|null;current_status:string|null;detail:string|null};
const SUPABASE_URL=import.meta.env.VITE_SUPABASE_URL||"https://xvtmgzzaomolnvkcgosk.supabase.co";
const SUPABASE_KEY=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||"sb_publishable_PJggkmH7ZUWWST20c514cg_YoDFrllv";

async function fetchIncidents(signal:AbortSignal):Promise<RuntimeIncident[]>{
 const response=await fetch(`${SUPABASE_URL}/rest/v1/veto_runtime_incidents_latest?select=*&order=occurred_at.desc&limit=50`,{signal,headers:{apikey:SUPABASE_KEY,Authorization:`Bearer ${SUPABASE_KEY}`}});
 if(!response.ok)throw new Error(`Runtime incidents ${response.status}`);
 return await response.json() as RuntimeIncident[];
}

export function useRuntimeIncidents(){
 const [incidents,setIncidents]=useState<RuntimeIncident[]>([]),[status,setStatus]=useState<"CONNECTING"|"LIVE"|"DEGRADED">("CONNECTING");
 useEffect(()=>{let alive=true,timer:number|undefined;const refresh=()=>{const controller=new AbortController();fetchIncidents(controller.signal).then(rows=>{if(!alive)return;setIncidents(rows);setStatus("LIVE")}).catch(()=>alive&&setStatus("DEGRADED"));timer=window.setTimeout(refresh,10000);return controller};const controller=refresh();return()=>{alive=false;controller.abort();if(timer)window.clearTimeout(timer)}},[]);
 return{incidents,status};
}
