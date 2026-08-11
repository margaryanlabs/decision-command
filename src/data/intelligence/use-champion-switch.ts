import { useEffect, useState } from "react";

export type ChampionSwitchCase={
  id:string;
  previous_champion_version:string;
  proposed_champion_version:string;
  status:string;
  opened_by:string;
  opened_at:string;
  canary_started_at:string|null;
  canary_ends_at:string|null;
  cooldown_until:string|null;
  decision_note:string|null;
};

const SUPABASE_URL=import.meta.env.VITE_SUPABASE_URL||"https://xvtmgzzaomolnvkcgosk.supabase.co";
const SUPABASE_KEY=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||"sb_publishable_PJggkmH7ZUWWST20c514cg_YoDFrllv";

async function fetchRows(signal:AbortSignal):Promise<ChampionSwitchCase[]>{
  const r=await fetch(`${SUPABASE_URL}/rest/v1/veto_champion_switch_latest?select=*&order=opened_at.desc&limit=10`,{signal,headers:{apikey:SUPABASE_KEY,Authorization:`Bearer ${SUPABASE_KEY}`}});
  if(!r.ok)throw new Error(`Champion switch registry ${r.status}`);
  return await r.json() as ChampionSwitchCase[];
}

export function useChampionSwitch(){
  const [rows,setRows]=useState<ChampionSwitchCase[]>([]),[status,setStatus]=useState<"CONNECTING"|"LIVE"|"EMPTY"|"DEGRADED">("CONNECTING"),[error,setError]=useState<string>();
  useEffect(()=>{let alive=true,timer:number|undefined;const refresh=()=>{const c=new AbortController();fetchRows(c.signal).then(v=>{if(!alive)return;setRows(v);setStatus(v.length?"LIVE":"EMPTY");setError(undefined)}).catch(e=>{if(!alive)return;setStatus("DEGRADED");setError(e instanceof Error?e.message:String(e))});timer=window.setTimeout(refresh,15000);return c};const c=refresh();return()=>{alive=false;c.abort();if(timer)window.clearTimeout(timer)}},[]);
  return{rows,status,error};
}
