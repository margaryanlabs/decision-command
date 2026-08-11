import { useEffect, useMemo, useState } from "react";
import { useRuntimeHealth } from "@/data/intelligence/use-runtime-health";

export type MarketSafetySnapshot={symbol:string;event_ts:string;safety_score:number;verdict:"CLEAN"|"CAUTION"|"HIGH_RISK"|"VETO";integrity_risk:number;liquidity_risk:number;crowding_risk:number;liquidation_risk:number;volatility_risk:number;flow_risk:number;venue_risk:number;reasons:string[];reevaluate_when:string[];model_version:string};
export type EffectiveMarketSafetySnapshot=MarketSafetySnapshot&{observed_verdict?:MarketSafetySnapshot["verdict"];execution_gate_override?:"INTELLIGENCE_STALE"};
export type MarketSafetyStatus="CONNECTING"|"LIVE"|"EMPTY"|"STALE"|"DEGRADED"|"OFFLINE";

const SUPABASE_URL=import.meta.env.VITE_SUPABASE_URL||"https://xvtmgzzaomolnvkcgosk.supabase.co";
const SUPABASE_KEY=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||"sb_publishable_PJggkmH7ZUWWST20c514cg_YoDFrllv";
const MAX_SNAPSHOT_AGE_MS=15_000;

async function fetchSafety(signal:AbortSignal):Promise<MarketSafetySnapshot[]>{
 const response=await fetch(`${SUPABASE_URL}/rest/v1/veto_market_safety_latest?select=*&order=safety_score.asc`,{signal,headers:{apikey:SUPABASE_KEY,Authorization:`Bearer ${SUPABASE_KEY}`}});
 if(!response.ok)throw new Error(`Market Safety ${response.status}`);
 return await response.json() as MarketSafetySnapshot[];
}

export function useMarketSafety(){
 const runtime=useRuntimeHealth();
 const [snapshots,setSnapshots]=useState<MarketSafetySnapshot[]>([]),[transport,setTransport]=useState<"CONNECTING"|"LIVE"|"EMPTY"|"DEGRADED">("CONNECTING"),[error,setError]=useState<string>();
 useEffect(()=>{let alive=true;let timer:number|undefined;const refresh=()=>{const controller=new AbortController();fetchSafety(controller.signal).then(rows=>{if(!alive)return;setSnapshots(rows);setTransport(rows.length?"LIVE":"EMPTY");setError(undefined)}).catch(e=>{if(!alive)return;setTransport("DEGRADED");setError(e instanceof Error?e.message:String(e))});timer=window.setTimeout(refresh,3000);return controller};const controller=refresh();return()=>{alive=false;controller.abort();if(timer)window.clearTimeout(timer)}},[]);
 const updatedAt=snapshots.length?Math.max(...snapshots.map(s=>new Date(s.event_ts).getTime())):0;
 const ageMs=updatedAt?Math.max(0,Date.now()-updatedAt):Number.POSITIVE_INFINITY;
 const status:MarketSafetyStatus=runtime.effective==="OFFLINE"?"OFFLINE":runtime.effective==="DEGRADED"?"DEGRADED":transport==="DEGRADED"?"DEGRADED":transport==="EMPTY"?"EMPTY":transport==="CONNECTING"?"CONNECTING":ageMs>MAX_SNAPSHOT_AGE_MS?"STALE":"LIVE";
 const trusted=status==="LIVE";
 const bySymbol=useMemo(()=>Object.fromEntries(snapshots.map(s=>{
   if(trusted)return[s.symbol,s];
   const reason=status==="OFFLINE"?"Intelligence runtime offline; execution safety gate is fail-closed.":status==="DEGRADED"?"Intelligence runtime degraded; execution safety gate is fail-closed.":`Market Safety snapshot is stale (${Math.round(ageMs/1000)}s); execution safety gate is fail-closed.`;
   const effective:EffectiveMarketSafetySnapshot={...s,observed_verdict:s.verdict,verdict:"VETO",execution_gate_override:"INTELLIGENCE_STALE",reasons:[reason,...s.reasons],reevaluate_when:["Restore a healthy intelligence heartbeat and fresh Market Safety snapshot.",...s.reevaluate_when]};
   return[s.symbol,effective];
 })),[snapshots,trusted,status,ageMs]);
 return{snapshots,bySymbol,status,transport,error,updatedAt,ageMs,trusted,runtime:runtime.effective};
}
