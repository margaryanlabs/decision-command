import { useEffect, useState } from "react";

export type ResearchCandidate={version:string;parent_version:string;thesis:string;source_features:string[];evidence_n:number;gross_edge_bps:number|null;net_edge_bps:number|null;q_value:number|null;status:string;reasons:string[];updated_at:string};
const SUPABASE_URL=import.meta.env.VITE_SUPABASE_URL||"https://xvtmgzzaomolnvkcgosk.supabase.co";
const SUPABASE_KEY=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||"sb_publishable_PJggkmH7ZUWWST20c514cg_YoDFrllv";

async function fetchRows(signal:AbortSignal):Promise<ResearchCandidate[]>{
 const r=await fetch(`${SUPABASE_URL}/rest/v1/veto_research_candidate_projection?select=*&order=net_edge_bps.desc.nullslast&limit=6`,{signal,headers:{apikey:SUPABASE_KEY,Authorization:`Bearer ${SUPABASE_KEY}`}});
 if(!r.ok)throw new Error(`Research candidates ${r.status}`);
 return await r.json() as ResearchCandidate[];
}

export function useResearchCandidates(){
 const [rows,setRows]=useState<ResearchCandidate[]>([]),[status,setStatus]=useState<"CONNECTING"|"LIVE"|"EMPTY"|"DEGRADED">("CONNECTING"),[error,setError]=useState<string>();
 useEffect(()=>{let alive=true,timer:number|undefined;const refresh=()=>{const c=new AbortController();fetchRows(c.signal).then(v=>{if(!alive)return;setRows(v);setStatus(v.length?"LIVE":"EMPTY");setError(undefined)}).catch(e=>{if(!alive)return;setStatus("DEGRADED");setError(e instanceof Error?e.message:String(e))});timer=window.setTimeout(refresh,30000);return c};const c=refresh();return()=>{alive=false;c.abort();if(timer)window.clearTimeout(timer)}},[]);
 return{rows,status,error};
}
