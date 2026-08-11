import { useEffect, useState } from "react";

export type ShadowEnrollment = {
  shadow_version: string;
  research_version: string;
  parent_version: string;
  approved_by: string;
  approved_at: string;
  status: "ENROLLED_SHADOW" | "PAUSED" | "RETIRED";
  source_features: string[];
  evidence_n: number | null;
  net_edge_bps: number | null;
  q_value: number | null;
  observation_budget: number;
  observations_used: number;
  expires_at: string;
  paused_reason: string | null;
};

const SUPABASE_URL=import.meta.env.VITE_SUPABASE_URL||"https://xvtmgzzaomolnvkcgosk.supabase.co";
const SUPABASE_KEY=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||"sb_publishable_PJggkmH7ZUWWST20c514cg_YoDFrllv";

async function fetchRows(signal:AbortSignal):Promise<ShadowEnrollment[]>{
  const r=await fetch(`${SUPABASE_URL}/rest/v1/veto_shadow_enrollments_latest?select=*&order=approved_at.desc`,{signal,headers:{apikey:SUPABASE_KEY,Authorization:`Bearer ${SUPABASE_KEY}`}});
  if(!r.ok)throw new Error(`Shadow enrollment registry ${r.status}`);
  return await r.json() as ShadowEnrollment[];
}

export function useShadowEnrollments(){
  const [rows,setRows]=useState<ShadowEnrollment[]>([]),[status,setStatus]=useState<"CONNECTING"|"LIVE"|"EMPTY"|"DEGRADED">("CONNECTING"),[error,setError]=useState<string>();
  useEffect(()=>{let alive=true,timer:number|undefined;const refresh=()=>{const c=new AbortController();fetchRows(c.signal).then(v=>{if(!alive)return;setRows(v);setStatus(v.length?"LIVE":"EMPTY");setError(undefined)}).catch(e=>{if(!alive)return;setStatus("DEGRADED");setError(e instanceof Error?e.message:String(e))});timer=window.setTimeout(refresh,15000);return c};const c=refresh();return()=>{alive=false;c.abort();if(timer)window.clearTimeout(timer)}},[]);
  return{rows,status,error};
}
