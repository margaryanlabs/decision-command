import { useEffect, useState } from "react";
import { fetchPublicReadModelRows, publicReadModelConfigured, type PublicReadModelTransport } from "@/lib/public-read-model";

export type ProofEdgeRow={model_version:string;generated_at:string;horizon:string;sample_size:number;verdict:"PROVEN"|"WATCH"|"DISQUALIFIED";pass_rate:number|null;stable_regimes:number;weak_regimes:string[];expectancy_bps:number|null;profit_factor:number|null;max_drawdown_bps:number|null;calibration_error:number|null;false_veto_rate:number|null;updated_at:string};
async function fetchRows(signal:AbortSignal):Promise<ProofEdgeRow[]>{return fetchPublicReadModelRows<ProofEdgeRow>("/veto_proof_edge_latest?select=*&order=generated_at.desc",signal)}
export function useProofEdge(){
 const[rows,setRows]=useState<ProofEdgeRow[]>([]),[status,setStatus]=useState<PublicReadModelTransport>(publicReadModelConfigured?"CONNECTING":"MISSING_ENV"),[error,setError]=useState<string>();
 useEffect(()=>{if(!publicReadModelConfigured){setStatus("MISSING_ENV");setError("SUPABASE_ENV_MISSING");return;}let alive=true,timer:number|undefined;const refresh=()=>{const c=new AbortController();fetchRows(c.signal).then(v=>{if(!alive)return;setRows(v);setStatus(v.length?"LIVE":"EMPTY");setError(undefined)}).catch(e=>{if(!alive)return;setStatus("DEGRADED");setError(e instanceof Error?e.message:String(e))}).finally(()=>{if(alive)timer=window.setTimeout(refresh,15000)});return c};const c=refresh();return()=>{alive=false;c.abort();if(timer)window.clearTimeout(timer)}},[]);
 const reasonCode=status==="MISSING_ENV"?"SUPABASE_ENV_MISSING":status==="DEGRADED"?"PROOF_EDGE_READ_MODEL_UNREACHABLE":status==="EMPTY"?"PROOF_EDGE_NOT_PUBLISHED":status==="CONNECTING"?"PROOF_EDGE_CONNECTING":"PROOF_EDGE_LIVE";
 return{rows,status,error,reasonCode};
}
