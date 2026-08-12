import { useEffect, useMemo, useState } from "react";

export type VenueHealthIncident={
 id:number;
 event_ts:string;
 venue:string;
 symbol:string;
 event_type:"QUARANTINED"|"RECOVERING"|"RECOVERED";
 from_status:string|null;
 to_status:string;
 score:number;
 reason:string;
};

const SUPABASE_URL=import.meta.env.VITE_SUPABASE_URL||"https://xvtmgzzaomolnvkcgosk.supabase.co";
const SUPABASE_KEY=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||"sb_publishable_PJggkmH7ZUWWST20c514cg_YoDFrllv";

async function fetchRows(signal:AbortSignal):Promise<VenueHealthIncident[]>{
 const response=await fetch(`${SUPABASE_URL}/rest/v1/veto_venue_health_incidents?select=*&order=event_ts.desc&limit=40`,{signal,headers:{apikey:SUPABASE_KEY,Authorization:`Bearer ${SUPABASE_KEY}`}});
 if(!response.ok)throw new Error(`Venue incidents ${response.status}`);
 return await response.json() as VenueHealthIncident[];
}

export function useVenueHealthIncidents(){
 const [rows,setRows]=useState<VenueHealthIncident[]>([]),[error,setError]=useState<string>();
 useEffect(()=>{let alive=true;let timer:number|undefined;const refresh=()=>{const controller=new AbortController();fetchRows(controller.signal).then(data=>{if(!alive)return;setRows(data);setError(undefined)}).catch(e=>{if(!alive)return;setError(e instanceof Error?e.message:String(e))}).finally(()=>{if(alive)timer=window.setTimeout(refresh,5000)});return controller};const controller=refresh();return()=>{alive=false;controller.abort();if(timer)window.clearTimeout(timer)}},[]);
 const last24h=useMemo(()=>{const cutoff=Date.now()-24*60*60*1000;return rows.filter(r=>new Date(r.event_ts).getTime()>=cutoff)},[rows]);
 const activeRecovery=useMemo(()=>{const latest=new Map<string,VenueHealthIncident>();for(const row of rows){const key=`${row.venue}:${row.symbol}`;if(!latest.has(key))latest.set(key,row)}return [...latest.values()].filter(r=>r.event_type!=="RECOVERED")},[rows]);
 return{rows,last24h,activeRecovery,error};
}
