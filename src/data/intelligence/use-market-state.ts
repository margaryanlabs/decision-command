import { useEffect, useMemo, useState } from "react";
import { useRuntimeHealth } from "@/data/intelligence/use-runtime-health";
import { fetchPublicReadModelRows, publicReadModelConfigured, type PublicReadModelTransport } from "@/lib/public-read-model";

export type MarketDecisionState="NO_DATA"|"VETO"|"WAIT"|"OBSERVE"|"READY";
export type MarketStateSnapshot={symbol:string;event_ts:string;market_state:MarketDecisionState;safety_score:number;safety_verdict:"CLEAN"|"CAUTION"|"HIGH_RISK"|"VETO";confidence:number;data_quality_score:number;data_quality_status:"GOOD"|"DEGRADED"|"INVALID";feed_integrity_score:number;time_integrity_score:number;venue_health_score:number;reasons:string[];reevaluate_when:string[]};
const MAX_AGE_MS=15_000;

async function fetchRows(signal:AbortSignal):Promise<MarketStateSnapshot[]>{return fetchPublicReadModelRows<MarketStateSnapshot>("/veto_market_state_latest?select=*&order=symbol.asc",signal)}

export function useMarketState(){
 const runtime=useRuntimeHealth();
 const [rows,setRows]=useState<MarketStateSnapshot[]>([]),[error,setError]=useState<string>();
 const [transport,setTransport]=useState<PublicReadModelTransport>(publicReadModelConfigured?"CONNECTING":"MISSING_ENV");
 useEffect(()=>{
  if(!publicReadModelConfigured){setTransport("MISSING_ENV");setError("SUPABASE_ENV_MISSING");return;}
  let alive=true;let timer:number|undefined;
  const refresh=()=>{const controller=new AbortController();fetchRows(controller.signal).then(data=>{if(!alive)return;setRows(data);setTransport(data.length?"LIVE":"EMPTY");setError(undefined)}).catch(e=>{if(!alive)return;setTransport("DEGRADED");setError(e instanceof Error?e.message:String(e))}).finally(()=>{if(alive)timer=window.setTimeout(refresh,3000)});return controller};
  const controller=refresh();return()=>{alive=false;controller.abort();if(timer)window.clearTimeout(timer)}
 },[]);
 const updatedAt=rows.length?Math.max(...rows.map(r=>new Date(r.event_ts).getTime())):0;
 const ageMs=updatedAt?Math.max(0,Date.now()-updatedAt):Number.POSITIVE_INFINITY;
 const trusted=runtime.effective==="LIVE"&&transport==="LIVE"&&ageMs<=MAX_AGE_MS;
 const reasonCode=transport==="MISSING_ENV"?"SUPABASE_ENV_MISSING":transport==="DEGRADED"?"MARKET_STATE_READ_MODEL_UNREACHABLE":transport==="EMPTY"?"MARKET_STATE_NOT_PUBLISHED":runtime.effective!=="LIVE"?runtime.reasonCode:ageMs>MAX_AGE_MS?"MARKET_STATE_STALE":"MARKET_STATE_FRESH";
 const effectiveRows=useMemo(()=>rows.map(row=>trusted?row:{...row,market_state:"NO_DATA" as const,reasons:[reasonCode,...row.reasons]}),[rows,trusted,reasonCode]);
 const bySymbol=useMemo(()=>Object.fromEntries(effectiveRows.map(r=>[r.symbol,r])),[effectiveRows]);
 return{rows:effectiveRows,rawRows:rows,bySymbol,updatedAt,ageMs,trusted,error,transport,reasonCode,runtime:runtime.effective};
}
