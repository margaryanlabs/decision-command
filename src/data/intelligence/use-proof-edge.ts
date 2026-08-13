import { useEffect, useState } from "react";

export type ProofEdgeRow={
  model_version:string;generated_at:string;horizon:string;sample_size:number;verdict:"PROVEN"|"WATCH"|"DISQUALIFIED";
  pass_rate:number|null;stable_regimes:number;weak_regimes:string[];expectancy_bps:number|null;profit_factor:number|null;
  max_drawdown_bps:number|null;calibration_error:number|null;false_veto_rate:number|null;updated_at:string;
};

const SUPABASE_URL=import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_KEY=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

async function fetchRows(signal:AbortSignal):Promise<ProofEdgeRow[]>{
  if(!SUPABASE_URL||!SUPABASE_KEY)return [];
  const r=await fetch(`${SUPABASE_URL}/rest/v1/veto_proof_edge_latest?select=*&order=generated_at.desc`,{signal,headers:{apikey:SUPABASE_KEY,Authorization:`Bearer ${SUPABASE_KEY}`}});
  if(!r.ok)throw new Error(`Proof edge ${r.status}`);
  return await r.json() as ProofEdgeRow[];
}

export function useProofEdge(){
  const[rows,setRows]=useState<ProofEdgeRow[]>([]),[status,setStatus]=useState<"CONNECTING"|"LIVE"|"EMPTY"|"DEGRADED">("CONNECTING"),[error,setError]=useState<string>();
  useEffect(()=>{let alive=true,timer:number|undefined;const refresh=()=>{const c=new AbortController();fetchRows(c.signal).then(v=>{if(!alive)return;setRows(v);setStatus(v.length?"LIVE":"EMPTY");setError(undefined)}).catch(e=>{if(!alive)return;setStatus("DEGRADED");setError(e instanceof Error?e.message:String(e))});timer=window.setTimeout(refresh,15000);return c};const c=refresh();return()=>{alive=false;c.abort();if(timer)window.clearTimeout(timer)}},[]);
  return{rows,status,error};
}
