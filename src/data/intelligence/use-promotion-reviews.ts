import { useEffect, useState } from "react";

export type PromotionReview={
  id:string;shadow_version:string;status:"OPEN"|"APPROVED_FOR_CHALLENGER_COMPARISON"|"REJECTED";opened_by:string;opened_at:string;decided_by:string|null;decided_at:string|null;decision_note:string|null;
  observations:number|null;mean_oos_edge_bps:number|null;hit_rate:number|null;wilson_low:number|null;walk_forward_edge_bps:number|null;stable_regimes:number|null;
};
const SUPABASE_URL=import.meta.env.VITE_SUPABASE_URL||"https://xvtmgzzaomolnvkcgosk.supabase.co";
const SUPABASE_KEY=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||"sb_publishable_PJggkmH7ZUWWST20c514cg_YoDFrllv";
async function fetchRows(signal:AbortSignal):Promise<PromotionReview[]>{const r=await fetch(`${SUPABASE_URL}/rest/v1/veto_promotion_reviews_latest?select=*&order=opened_at.desc`,{signal,headers:{apikey:SUPABASE_KEY,Authorization:`Bearer ${SUPABASE_KEY}`}});if(!r.ok)throw new Error(`Promotion reviews ${r.status}`);return await r.json() as PromotionReview[]}
export function usePromotionReviews(){const[rows,setRows]=useState<PromotionReview[]>([]),[status,setStatus]=useState<"CONNECTING"|"LIVE"|"EMPTY"|"DEGRADED">("CONNECTING"),[error,setError]=useState<string>();useEffect(()=>{let alive=true,timer:number|undefined;const refresh=()=>{const c=new AbortController();fetchRows(c.signal).then(v=>{if(!alive)return;setRows(v);setStatus(v.length?"LIVE":"EMPTY");setError(undefined)}).catch(e=>{if(!alive)return;setStatus("DEGRADED");setError(e instanceof Error?e.message:String(e))});timer=window.setTimeout(refresh,15000);return c};const c=refresh();return()=>{alive=false;c.abort();if(timer)window.clearTimeout(timer)}},[]);return{rows,status,error}}
