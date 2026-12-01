import { useEffect, useMemo, useState } from "react";
import { fetchPublicReadModelRows, publicReadModelConfigured, type PublicReadModelTransport } from "@/lib/public-read-model";

export type VenueHealthRollup={venue:string;symbol:string;bucket_ts:string;status:"HEALTHY"|"QUARANTINED";score:number;bad_streak:number;good_streak:number};
export type VenueReliabilitySummary={venue:string;symbol:string;observations:number;averageScore:number;minScore:number;quarantinedMinutes:number;latestScore:number;latestStatus:"HEALTHY"|"QUARANTINED"};

async function fetchRows(signal:AbortSignal):Promise<VenueHealthRollup[]>{const cutoff=new Date(Date.now()-24*60*60*1000).toISOString();return fetchPublicReadModelRows<VenueHealthRollup>(`/veto_venue_health_rollups?select=*&bucket_ts=gte.${encodeURIComponent(cutoff)}&order=bucket_ts.desc&limit=5000`,signal)}

export function useVenueHealthRollups(){
 const [rows,setRows]=useState<VenueHealthRollup[]>([]),[error,setError]=useState<string>();
 const [transport,setTransport]=useState<PublicReadModelTransport>(publicReadModelConfigured?"CONNECTING":"MISSING_ENV");
 useEffect(()=>{if(!publicReadModelConfigured){setTransport("MISSING_ENV");setError("SUPABASE_ENV_MISSING");return;}let alive=true;let timer:number|undefined;const refresh=()=>{const controller=new AbortController();fetchRows(controller.signal).then(data=>{if(!alive)return;setRows(data);setTransport(data.length?"LIVE":"EMPTY");setError(undefined)}).catch(e=>{if(!alive)return;setTransport("DEGRADED");setError(e instanceof Error?e.message:String(e))}).finally(()=>{if(alive)timer=window.setTimeout(refresh,15000)});return controller};const controller=refresh();return()=>{alive=false;controller.abort();if(timer)window.clearTimeout(timer)}},[]);
 const summaries=useMemo<VenueReliabilitySummary[]>(()=>{const groups=new Map<string,VenueHealthRollup[]>();for(const row of rows){const key=`${row.venue}:${row.symbol}`;const current=groups.get(key)??[];current.push(row);groups.set(key,current)}return [...groups.values()].map(group=>{const ordered=[...group].sort((a,b)=>new Date(b.bucket_ts).getTime()-new Date(a.bucket_ts).getTime());const latest=ordered[0]!;return{venue:latest.venue,symbol:latest.symbol,observations:group.length,averageScore:group.reduce((s,r)=>s+r.score,0)/group.length,minScore:Math.min(...group.map(r=>r.score)),quarantinedMinutes:group.filter(r=>r.status==="QUARANTINED").length,latestScore:latest.score,latestStatus:latest.status}}).sort((a,b)=>a.averageScore-b.averageScore||a.venue.localeCompare(b.venue)||a.symbol.localeCompare(b.symbol))},[rows]);
 const reasonCode=transport==="MISSING_ENV"?"SUPABASE_ENV_MISSING":transport==="DEGRADED"?"VENUE_HISTORY_READ_MODEL_UNREACHABLE":transport==="EMPTY"?"VENUE_HISTORY_EMPTY":transport==="CONNECTING"?"VENUE_HISTORY_CONNECTING":"VENUE_HISTORY_LIVE";
 return{rows,summaries,error,transport,reasonCode};
}
