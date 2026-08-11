import { useEffect, useState } from "react";

export type LockedComparisonResult={
  horizon:string;
  matched_pairs:number;
  champion_mean_edge_bps:number|null;
  challenger_mean_edge_bps:number|null;
  paired_advantage_bps:number|null;
  challenger_pair_win_rate:number|null;
  status:string;
  reasons:string[];
};

export type LockedComparisonSession={
  id:string;
  champion_version:string;
  challenger_version:string;
  opened_by:string;
  opened_at:string;
  starts_at:string;
  ends_at:string;
  minimum_pairs:number;
  locked_horizons:string[];
  status:string;
  cancellation_reason:string|null;
  results:LockedComparisonResult[];
};

const SUPABASE_URL=import.meta.env.VITE_SUPABASE_URL||"https://xvtmgzzaomolnvkcgosk.supabase.co";
const SUPABASE_KEY=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||"sb_publishable_PJggkmH7ZUWWST20c514cg_YoDFrllv";

async function fetchRows(signal:AbortSignal):Promise<LockedComparisonSession[]>{
  const r=await fetch(`${SUPABASE_URL}/rest/v1/veto_comparison_sessions_latest?select=*&order=opened_at.desc&limit=20`,{signal,headers:{apikey:SUPABASE_KEY,Authorization:`Bearer ${SUPABASE_KEY}`}});
  if(!r.ok)throw new Error(`Locked comparison registry ${r.status}`);
  return await r.json() as LockedComparisonSession[];
}

export function useLockedComparisons(){
  const [rows,setRows]=useState<LockedComparisonSession[]>([]),[status,setStatus]=useState<"CONNECTING"|"LIVE"|"EMPTY"|"DEGRADED">("CONNECTING"),[error,setError]=useState<string>();
  useEffect(()=>{let alive=true,timer:number|undefined;const refresh=()=>{const c=new AbortController();fetchRows(c.signal).then(v=>{if(!alive)return;setRows(v);setStatus(v.length?"LIVE":"EMPTY");setError(undefined)}).catch(e=>{if(!alive)return;setStatus("DEGRADED");setError(e instanceof Error?e.message:String(e))});timer=window.setTimeout(refresh,15000);return c};const c=refresh();return()=>{alive=false;c.abort();if(timer)window.clearTimeout(timer)}},[]);
  return{rows,status,error};
}
