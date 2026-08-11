import { useEffect, useState } from "react";

export type ChampionChallengerSnapshot={
 pair_id:string;computed_at:string;champion_version:string;challenger_version:string;
 champion_status:string;challenger_status:string;comparison_status:string;review_required:boolean;
 champion_n:number;challenger_n:number;champion_oos_edge_bps:number|null;challenger_oos_edge_bps:number|null;
 edge_delta_bps:number|null;champion_hit_rate:number|null;challenger_hit_rate:number|null;
 champion_decay_ratio:number|null;challenger_decay_ratio:number|null;reasons:string[];
};
const URL=import.meta.env.VITE_SUPABASE_URL||"https://xvtmgzzaomolnvkcgosk.supabase.co";
const KEY=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||"sb_publishable_PJggkmH7ZUWWST20c514cg_YoDFrllv";

export function useChampionChallenger(){
 const [row,setRow]=useState<ChampionChallengerSnapshot|null>(null),[status,setStatus]=useState<"CONNECTING"|"LIVE"|"EMPTY"|"DEGRADED">("CONNECTING"),[error,setError]=useState<string>();
 useEffect(()=>{let alive=true;let timer:number|undefined;const refresh=async()=>{try{const r=await fetch(`${URL}/rest/v1/veto_champion_challenger_latest?select=*&pair_id=eq.tactical-primary`,{headers:{apikey:KEY,Authorization:`Bearer ${KEY}`}});if(!r.ok)throw new Error(`Champion/Challenger ${r.status}`);const rows=await r.json() as ChampionChallengerSnapshot[];if(!alive)return;setRow(rows[0]??null);setStatus(rows.length?"LIVE":"EMPTY");setError(undefined)}catch(e){if(!alive)return;setStatus("DEGRADED");setError(e instanceof Error?e.message:String(e))}finally{if(alive)timer=window.setTimeout(refresh,5000)}};refresh();return()=>{alive=false;if(timer)window.clearTimeout(timer)}},[]);
 return{row,status,error};
}
