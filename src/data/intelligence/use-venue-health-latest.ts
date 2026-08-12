import { useEffect, useMemo, useState } from "react";

export type VenueHealthLatest={
 venue:string;
 symbol:string;
 updated_at:string;
 status:"HEALTHY"|"QUARANTINED";
 score:number;
 bad_streak:number;
 good_streak:number;
 failures:number;
 quarantines:number;
 reason:string;
};

const SUPABASE_URL=import.meta.env.VITE_SUPABASE_URL||"https://xvtmgzzaomolnvkcgosk.supabase.co";
const SUPABASE_KEY=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||"sb_publishable_PJggkmH7ZUWWST20c514cg_YoDFrllv";

async function fetchRows(signal:AbortSignal):Promise<VenueHealthLatest[]>{
 const response=await fetch(`${SUPABASE_URL}/rest/v1/veto_venue_health_latest?select=*&order=score.asc,venue.asc,symbol.asc`,{signal,headers:{apikey:SUPABASE_KEY,Authorization:`Bearer ${SUPABASE_KEY}`}});
 if(!response.ok)throw new Error(`Venue health ${response.status}`);
 return await response.json() as VenueHealthLatest[];
}

export function useVenueHealthLatest(){
 const [rows,setRows]=useState<VenueHealthLatest[]>([]),[error,setError]=useState<string>();
 useEffect(()=>{let alive=true;let timer:number|undefined;const refresh=()=>{const controller=new AbortController();fetchRows(controller.signal).then(data=>{if(!alive)return;setRows(data);setError(undefined)}).catch(e=>{if(!alive)return;setError(e instanceof Error?e.message:String(e))}).finally(()=>{if(alive)timer=window.setTimeout(refresh,5000)});return controller};const controller=refresh();return()=>{alive=false;controller.abort();if(timer)window.clearTimeout(timer)}},[]);
 const quarantined=useMemo(()=>rows.filter(r=>r.status==="QUARANTINED"),[rows]);
 const averageScore=useMemo(()=>rows.length?rows.reduce((sum,row)=>sum+row.score,0)/rows.length:0,[rows]);
 return{rows,quarantined,averageScore,error};
}
