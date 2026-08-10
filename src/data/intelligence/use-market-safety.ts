import { useEffect, useMemo, useState } from "react";

export type MarketSafetySnapshot={symbol:string;event_ts:string;safety_score:number;verdict:"CLEAN"|"CAUTION"|"HIGH_RISK"|"VETO";integrity_risk:number;liquidity_risk:number;crowding_risk:number;liquidation_risk:number;volatility_risk:number;flow_risk:number;venue_risk:number;reasons:string[];reevaluate_when:string[];model_version:string};

const SUPABASE_URL=import.meta.env.VITE_SUPABASE_URL||"https://xvtmgzzaomolnvkcgosk.supabase.co";
const SUPABASE_KEY=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||"sb_publishable_PJggkmH7ZUWWST20c514cg_YoDFrllv";

async function fetchSafety(signal:AbortSignal):Promise<MarketSafetySnapshot[]>{
 const response=await fetch(`${SUPABASE_URL}/rest/v1/veto_market_safety_latest?select=*&order=safety_score.asc`,{signal,headers:{apikey:SUPABASE_KEY,Authorization:`Bearer ${SUPABASE_KEY}`}});
 if(!response.ok)throw new Error(`Market Safety ${response.status}`);
 return await response.json() as MarketSafetySnapshot[];
}

export function useMarketSafety(){
 const [snapshots,setSnapshots]=useState<MarketSafetySnapshot[]>([]),[status,setStatus]=useState<"CONNECTING"|"LIVE"|"EMPTY"|"DEGRADED">("CONNECTING"),[error,setError]=useState<string>();
 useEffect(()=>{let alive=true;let timer:number|undefined;const refresh=()=>{const controller=new AbortController();fetchSafety(controller.signal).then(rows=>{if(!alive)return;setSnapshots(rows);setStatus(rows.length?"LIVE":"EMPTY");setError(undefined)}).catch(e=>{if(!alive)return;setStatus("DEGRADED");setError(e instanceof Error?e.message:String(e))});timer=window.setTimeout(refresh,3000);return controller};let controller=refresh();return()=>{alive=false;controller.abort();if(timer)window.clearTimeout(timer)}},[]);
 const bySymbol=useMemo(()=>Object.fromEntries(snapshots.map(s=>[s.symbol,s])),[snapshots]);
 return{snapshots,bySymbol,status,error,updatedAt:snapshots.length?Math.max(...snapshots.map(s=>new Date(s.event_ts).getTime())):0};
}
