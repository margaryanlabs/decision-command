import { useEffect, useState } from "react";

export type ShadowReviewPack={
  shadow_version:string;generated_at:string;status:string;recommendation:"HOLD_REVIEW"|"EXTEND_REVIEW"|"RETIRE_REVIEW"|"PROMOTION_REVIEW";observations:number;
  mean_oos_edge_bps:number|null;hit_rate:number|null;wilson_low:number|null;walk_forward_edge_bps:number|null;walk_forward_hit_rate:number|null;
  median_mfe_bps:number|null;median_mae_bps:number|null;decay_status:string|null;stable_regimes:number;reasons:string[];
};
const SUPABASE_URL=import.meta.env.VITE_SUPABASE_URL||"https://xvtmgzzaomolnvkcgosk.supabase.co";
const SUPABASE_KEY=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||"sb_publishable_PJggkmH7ZUWWST20c514cg_YoDFrllv";
async function fetchRows(signal:AbortSignal):Promise<ShadowReviewPack[]>{const r=await fetch(`${SUPABASE_URL}/rest/v1/veto_shadow_review_packs_latest?select=*&order=generated_at.desc`,{signal,headers:{apikey:SUPABASE_KEY,Authorization:`Bearer ${SUPABASE_KEY}`}});if(!r.ok)throw new Error(`Shadow review packs ${r.status}`);return await r.json() as ShadowReviewPack[]}
export function useShadowReviewPacks(){const[rows,setRows]=useState<ShadowReviewPack[]>([]),[status,setStatus]=useState<"CONNECTING"|"LIVE"|"EMPTY"|"DEGRADED">("CONNECTING"),[error,setError]=useState<string>();useEffect(()=>{let alive=true,timer:number|undefined;const refresh=()=>{const c=new AbortController();fetchRows(c.signal).then(v=>{if(!alive)return;setRows(v);setStatus(v.length?"LIVE":"EMPTY");setError(undefined)}).catch(e=>{if(!alive)return;setStatus("DEGRADED");setError(e instanceof Error?e.message:String(e))});timer=window.setTimeout(refresh,15000);return c};const c=refresh();return()=>{alive=false;c.abort();if(timer)window.clearTimeout(timer)}},[]);return{rows,status,error}}
