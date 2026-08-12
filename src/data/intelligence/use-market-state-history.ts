import { useEffect, useMemo, useState } from "react";
import type { MarketDecisionState } from "@/data/intelligence/use-market-state";

export type MarketStateTransition={id:number;symbol:string;entered_at:string;market_state:MarketDecisionState;previous_state:MarketDecisionState|null;safety_score:number;confidence:number;data_quality_score:number;feed_integrity_score:number;reasons:string[]};
const SUPABASE_URL=import.meta.env.VITE_SUPABASE_URL||"https://xvtmgzzaomolnvkcgosk.supabase.co";
const SUPABASE_KEY=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||"sb_publishable_PJggkmH7ZUWWST20c514cg_YoDFrllv";

async function fetchHistory(signal:AbortSignal):Promise<MarketStateTransition[]>{
 const since=new Date(Date.now()-24*60*60*1000).toISOString();
 const q=new URLSearchParams({select:"*",entered_at:`gte.${since}`,order:"entered_at.desc",limit:"250"});
 const response=await fetch(`${SUPABASE_URL}/rest/v1/veto_market_state_history?${q.toString()}`,{signal,headers:{apikey:SUPABASE_KEY,Authorization:`Bearer ${SUPABASE_KEY}`}});
 if(!response.ok)throw new Error(`Market State History ${response.status}`);
 return await response.json() as MarketStateTransition[];
}

export function useMarketStateHistory(){
 const [rows,setRows]=useState<MarketStateTransition[]>([]),[status,setStatus]=useState<"CONNECTING"|"LIVE"|"EMPTY"|"DEGRADED">("CONNECTING"),[error,setError]=useState<string>();
 useEffect(()=>{let alive=true;let timer:number|undefined;const refresh=()=>{const controller=new AbortController();fetchHistory(controller.signal).then(data=>{if(!alive)return;setRows(data);setStatus(data.length?"LIVE":"EMPTY");setError(undefined)}).catch(e=>{if(!alive)return;setStatus("DEGRADED");setError(e instanceof Error?e.message:String(e))});timer=window.setTimeout(refresh,10_000);return controller};const controller=refresh();return()=>{alive=false;controller.abort();if(timer)window.clearTimeout(timer)}},[]);
 const durations=useMemo(()=>{
  const totals:Record<MarketDecisionState,number>={NO_DATA:0,VETO:0,WAIT:0,OBSERVE:0,READY:0};
  const bySymbol=new Map<string,MarketStateTransition[]>();
  for(const row of rows){const list=bySymbol.get(row.symbol)||[];list.push(row);bySymbol.set(row.symbol,list)}
  const now=Date.now(),start=now-24*60*60*1000;
  for(const list of bySymbol.values()){
   const asc=[...list].sort((a,b)=>new Date(a.entered_at).getTime()-new Date(b.entered_at).getTime());
   for(let i=0;i<asc.length;i++){
    const current=asc[i];
    if(!current)continue;
    const next=asc[i+1];
    const from=Math.max(start,new Date(current.entered_at).getTime());
    const to=next?Math.min(now,new Date(next.entered_at).getTime()):now;
    if(to>from)totals[current.market_state]+=to-from;
   }
  }
  const total=Object.values(totals).reduce((a,b)=>a+b,0);
  return {ms:totals,pct:Object.fromEntries(Object.entries(totals).map(([k,v])=>[k,total?v/total*100:0])) as Record<MarketDecisionState,number>,total};
 },[rows]);
 return{rows,status,error,durations};
}
