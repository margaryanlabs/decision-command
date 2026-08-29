import { useEffect, useMemo, useState } from "react";
import { useRuntimeHealth } from "@/data/intelligence/use-runtime-health";
import { useMarketState, type MarketDecisionState } from "@/data/intelligence/use-market-state";
import { fetchPublicReadModelRows, publicReadModelConfigured, type PublicReadModelTransport } from "@/lib/public-read-model";

export type MarketSafetySnapshot={symbol:string;event_ts:string;safety_score:number;verdict:"CLEAN"|"CAUTION"|"HIGH_RISK"|"VETO";integrity_risk:number;liquidity_risk:number;crowding_risk:number;liquidation_risk:number;volatility_risk:number;flow_risk:number;venue_risk:number;reasons:string[];reevaluate_when:string[];model_version:string};
export type EffectiveMarketSafetySnapshot=MarketSafetySnapshot&{observed_verdict?:MarketSafetySnapshot["verdict"];execution_gate_override?:"INTELLIGENCE_STALE"|"MARKET_STATE";market_state?:MarketDecisionState};
export type MarketSafetyStatus="MISSING_ENV"|"CONNECTING"|"LIVE"|"EMPTY"|"STALE"|"DEGRADED"|"OFFLINE";
const MAX_SNAPSHOT_AGE_MS=15_000;

async function fetchSafety(signal:AbortSignal):Promise<MarketSafetySnapshot[]>{return fetchPublicReadModelRows<MarketSafetySnapshot>("/veto_market_safety_latest?select=*&order=safety_score.asc",signal)}
const stateReason=(state:MarketDecisionState)=>state==="NO_DATA"?"Market State has no trusted evidence; paper approval is fail-closed.":state==="VETO"?"Market State is VETO; paper approval is blocked until conditions normalize.":state==="WAIT"?"Market State is WAIT; conditions have not recovered enough for approval.":state==="OBSERVE"?"Market State is OBSERVE; decision requires explicit review and should not be treated as execution-ready.":"Market State is READY; normal review-first gating applies.";

export function useMarketSafety(){
 const runtime=useRuntimeHealth();
 const marketState=useMarketState();
 const [snapshots,setSnapshots]=useState<MarketSafetySnapshot[]>([]),[transport,setTransport]=useState<PublicReadModelTransport>(publicReadModelConfigured?"CONNECTING":"MISSING_ENV"),[error,setError]=useState<string>();
 useEffect(()=>{
  if(!publicReadModelConfigured){setTransport("MISSING_ENV");setError("SUPABASE_ENV_MISSING");return;}
  let alive=true;let timer:number|undefined;
  const refresh=()=>{const controller=new AbortController();fetchSafety(controller.signal).then(rows=>{if(!alive)return;setSnapshots(rows);setTransport(rows.length?"LIVE":"EMPTY");setError(undefined)}).catch(e=>{if(!alive)return;setTransport("DEGRADED");setError(e instanceof Error?e.message:String(e))}).finally(()=>{if(alive)timer=window.setTimeout(refresh,3000)});return controller};
  const controller=refresh();return()=>{alive=false;controller.abort();if(timer)window.clearTimeout(timer)}
 },[]);
 const updatedAt=snapshots.length?Math.max(...snapshots.map(s=>new Date(s.event_ts).getTime())):0;
 const ageMs=updatedAt?Math.max(0,Date.now()-updatedAt):Number.POSITIVE_INFINITY;
 const status:MarketSafetyStatus=transport==="MISSING_ENV"?"MISSING_ENV":runtime.effective==="OFFLINE"?"OFFLINE":runtime.effective==="DEGRADED"?"DEGRADED":transport==="DEGRADED"?"DEGRADED":transport==="EMPTY"?"EMPTY":transport==="CONNECTING"?"CONNECTING":ageMs>MAX_SNAPSHOT_AGE_MS?"STALE":"LIVE";
 const reasonCode=status==="MISSING_ENV"?"SUPABASE_ENV_MISSING":status==="OFFLINE"?runtime.reasonCode:status==="DEGRADED"?"MARKET_SAFETY_DEPENDENCY_DEGRADED":status==="EMPTY"?"MARKET_SAFETY_NOT_PUBLISHED":status==="STALE"?"MARKET_SAFETY_STALE":status==="CONNECTING"?"MARKET_SAFETY_CONNECTING":"MARKET_SAFETY_FRESH";
 const trusted=status==="LIVE";
 const stateBySymbol=useMemo(()=>Object.fromEntries(marketState.rows.map(row=>[row.symbol,row])),[marketState.rows]);
 const bySymbol=useMemo(()=>Object.fromEntries(snapshots.map(s=>{
   if(!trusted){
    const reason=`${reasonCode}; execution safety gate is fail-closed.`;
    const effective:EffectiveMarketSafetySnapshot={...s,observed_verdict:s.verdict,verdict:"VETO",execution_gate_override:"INTELLIGENCE_STALE",reasons:[reason,...s.reasons],reevaluate_when:["Restore configured Supabase read models, a healthy worker heartbeat and a fresh Market Safety snapshot.",...s.reevaluate_when]};
    return[s.symbol,effective];
   }
   const stateRow=stateBySymbol[s.symbol];
   const state:MarketDecisionState=stateRow?.market_state??"NO_DATA";
   if(state==="READY")return[s.symbol,{...s,market_state:state} satisfies EffectiveMarketSafetySnapshot];
   const effectiveVerdict:MarketSafetySnapshot["verdict"]=(state==="OBSERVE"&&s.verdict!=="VETO"&&s.verdict!=="HIGH_RISK")?"CAUTION":"VETO";
   const effective:EffectiveMarketSafetySnapshot={...s,market_state:state,observed_verdict:s.verdict,verdict:effectiveVerdict,execution_gate_override:"MARKET_STATE",reasons:[stateReason(state),...s.reasons],reevaluate_when:[state==="OBSERVE"?"Wait for Market State to confirm READY before treating the environment as execution-ready.":"Wait for Market State to recover through its hysteresis gate before approval.",...s.reevaluate_when]};
   return[s.symbol,effective];
 })),[snapshots,trusted,reasonCode,stateBySymbol]);
 return{snapshots,bySymbol,status,transport,error,updatedAt,ageMs,trusted,reasonCode,runtime:runtime.effective,marketState:marketState.rows};
}
