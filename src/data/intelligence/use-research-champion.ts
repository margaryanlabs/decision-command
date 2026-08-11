import { useEffect, useState } from "react";

export type ResearchChampion={
  singleton:boolean;
  champion_version:string;
  previous_version:string|null;
  designated_by:string;
  designated_at:string;
  rollback_deadline:string|null;
  status:string;
};

const SUPABASE_URL=import.meta.env.VITE_SUPABASE_URL||"https://xvtmgzzaomolnvkcgosk.supabase.co";
const SUPABASE_KEY=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||"sb_publishable_PJggkmH7ZUWWST20c514cg_YoDFrllv";

async function fetchRow(signal:AbortSignal):Promise<ResearchChampion|null>{
  const r=await fetch(`${SUPABASE_URL}/rest/v1/veto_research_champion_latest?select=*&limit=1`,{signal,headers:{apikey:SUPABASE_KEY,Authorization:`Bearer ${SUPABASE_KEY}`}});
  if(!r.ok)throw new Error(`Research champion ${r.status}`);
  const rows=await r.json() as ResearchChampion[];
  return rows[0]??null;
}

export function useResearchChampion(){
  const [row,setRow]=useState<ResearchChampion|null>(null),[status,setStatus]=useState<"CONNECTING"|"LIVE"|"EMPTY"|"DEGRADED">("CONNECTING");
  useEffect(()=>{const c=new AbortController();fetchRow(c.signal).then(v=>{setRow(v);setStatus(v?"LIVE":"EMPTY")}).catch(()=>setStatus("DEGRADED"));return()=>c.abort()},[]);
  return{row,status};
}
