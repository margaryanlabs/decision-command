import { useEffect, useMemo, useState } from "react";
import { useRuntimeHealth } from "@/data/intelligence/use-runtime-health";
import { fetchPublicReadModelRows, publicReadModelConfigured, type PublicReadModelTransport } from "@/lib/public-read-model";

export type TradeAdmissionAction = "ENTER_LONG" | "ENTER_SHORT" | "WAIT" | "VETO";
export type TradeAdmissionSnapshot = {symbol:string;direction:"long"|"short";event_ts:string;action:TradeAdmissionAction;candidate_action:TradeAdmissionAction;score:number;confidence:number;net_edge_bps:number|null;required_edge_bps:number;evidence_coverage:number;hard_vetoes:string[];review_reasons:string[];factors:Record<string,number>;reevaluate_when:string[];external_context:{coverage?:number;source_count?:number;missing?:string[];stale?:string[]};model_version:string;expires_at:string};
export type TradeAdmissionStatus = "MISSING_ENV"|"CONNECTING"|"LIVE"|"EMPTY"|"STALE"|"DEGRADED"|"OFFLINE";
const MAX_SNAPSHOT_AGE_MS=20_000;
const keyFor=(symbol:string,direction:string)=>`${symbol.toUpperCase()}:${direction.toUpperCase()}`;
async function fetchTradeAdmission(signal:AbortSignal):Promise<TradeAdmissionSnapshot[]>{return fetchPublicReadModelRows<TradeAdmissionSnapshot>("/veto_trade_admission_latest?select=*&order=event_ts.desc",signal)}

export function useTradeAdmission(){
 const runtime=useRuntimeHealth();
 const [rows,setRows]=useState<TradeAdmissionSnapshot[]>([]);
 const [transport,setTransport]=useState<PublicReadModelTransport>(publicReadModelConfigured?"CONNECTING":"MISSING_ENV");
 const [error,setError]=useState<string>();
 useEffect(()=>{
  if(!publicReadModelConfigured){setTransport("MISSING_ENV");setError("SUPABASE_ENV_MISSING");return;}
  let alive=true;let timer:number|undefined;let activeController:AbortController|undefined;
  const refresh=async()=>{activeController=new AbortController();try{const next=await fetchTradeAdmission(activeController.signal);if(!alive)return;setRows(next);setTransport(next.length?"LIVE":"EMPTY");setError(undefined)}catch(cause){if(!alive)return;setTransport("DEGRADED");setError(cause instanceof Error?cause.message:String(cause))}finally{if(alive)timer=window.setTimeout(refresh,3000)}};
  void refresh();return()=>{alive=false;activeController?.abort();if(timer)window.clearTimeout(timer)}
 },[]);
 const now=Date.now();
 const byKey=useMemo(()=>Object.fromEntries(rows.map(row=>[keyFor(row.symbol,row.direction),row])),[rows]);
 const trustedByKey=useMemo(()=>Object.fromEntries(rows.map(row=>{const ageMs=Math.max(0,now-new Date(row.event_ts).getTime());const expiresAt=new Date(row.expires_at).getTime();return[keyFor(row.symbol,row.direction),runtime.effective==="LIVE"&&transport==="LIVE"&&ageMs<=MAX_SNAPSHOT_AGE_MS&&expiresAt>now]})),[rows,transport,now,runtime.effective]);
 const updatedAt=rows.length?Math.max(...rows.map(row=>new Date(row.event_ts).getTime())):0;
 const ageMs=updatedAt?Math.max(0,now-updatedAt):Number.POSITIVE_INFINITY;
 const status:TradeAdmissionStatus=transport==="MISSING_ENV"?"MISSING_ENV":runtime.effective==="OFFLINE"?"OFFLINE":runtime.effective==="DEGRADED"?"DEGRADED":transport==="DEGRADED"?"DEGRADED":transport==="EMPTY"?"EMPTY":transport==="CONNECTING"?"CONNECTING":Object.values(trustedByKey).some(Boolean)?"LIVE":"STALE";
 const reasonCode=status==="MISSING_ENV"?"SUPABASE_ENV_MISSING":status==="OFFLINE"?runtime.reasonCode:status==="DEGRADED"?"TRADE_ADMISSION_DEPENDENCY_DEGRADED":status==="EMPTY"?"TRADE_ADMISSION_NOT_PUBLISHED":status==="STALE"?"TRADE_ADMISSION_STALE":status==="CONNECTING"?"TRADE_ADMISSION_CONNECTING":"TRADE_ADMISSION_FRESH";
 return{rows,byKey,trustedByKey,status,transport,error,updatedAt,ageMs,keyFor,reasonCode,runtime:runtime.effective};
}
