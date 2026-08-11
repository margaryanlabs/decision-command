import { useEffect, useMemo, useState } from "react";
import { useRuntimeHealth } from "@/data/intelligence/use-runtime-health";

export type MarketDecisionState="NO_DATA"|"VETO"|"WAIT"|"OBSERVE"|"READY";
export type MarketStateSnapshot={symbol:string;event_ts:string;market_state:MarketDecisionState;safety_score:number;safety_verdict:"CLEAN"|"CAUTION"|"HIGH_RISK"|"VETO";confidence:number;data_quality_score:number;data_quality_status:"GOOD"|"DEGRADED"|"INVALID";feed_integrity_score:number;time_integrity_score:number;venue_health_score:number;reasons:string[];reevaluate_when:string[]};

const SUPABASE_URL=import.meta.env.VITE_SUPABASE_URL||"https://xvtmgzzaomolnvkcgosk.supabase.co";
const SUPABASE_KEY=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||"sb_publishable_PJggkmH7ZUWWST20c514cg_YoDFrllv";
const MAX_AGE_MS=15_000;

async function fetchRows(signal:AbortSignal):Promise<MarketStateSnapshot[]>{
 const response=await fetch(`${SUPABASE_URL}/rest/v1/veto_market_state_latest?select=*&order=symbol.asc`,{signal,headers:{apikey:SUPABASE_KEY,Authorization:`Bearer ${SUPABASE_KEY}`}});
 if(!response.ok)throw new Error(`Market State ${response.status}`);
 return await response.json() as MarketStateSnapshot[];
}

export function useMarketState(){
 const runtime=useRuntimeHealth();
 const [rows,setRows]=useState<MarketStateSnapshot[]>([]),[error,setError]=useState<string>();
 useEffect(()=>{let alive=true;let timer:number|undefined;const refresh=()=>{const controller=new AbortController();fetchRows(controller.signal).then(data=>{if(!alive)return;setRows(data);setError(undefined)}).catch(e=>{if(!alive)return;setError(e instanceof Error?e.message:String(e))}).finally(()=>{if(alive)timer=window.setTimeout(refresh,3000)});return controller};const controller=refresh();return()=>{alive=false;controller.abort();if(timer)window.clearTimeout(timer)}},[]);
 const updatedAt=rows.length?Math.max(...rows.map(r=>new Date(r.event_ts).getTime())):0;
 const ageMs=updatedAt?Math.max(0,Date.now()-updatedAt):Number.POSITIVE_INFINITY;
 const trusted=runtime.effective==="LIVE"&&ageMs<=MAX_AGE_MS;
 const effectiveRows=useMemo(()=>rows.map(row=>trusted?row:{...row,market_state:"NO_DATA" as const,reasons:[runtime.effective!=="LIVE"?`Intelligence runtime is ${runtime.effective}.`:`Market-state snapshot is stale (${Math.round(ageMs/1000)}s).`,...row.reasons]}),[rows,trusted,runtime.effective,ageMs]);
 const bySymbol=useMemo(()=>Object.fromEntries(effectiveRows.map(r=>[r.symbol,r])),[effectiveRows]);
 return{rows:effectiveRows,rawRows:rows,bySymbol,updatedAt,ageMs,trusted,error,runtime:runtime.effective};
}
