import { useMemo } from "react";
import { useRuntimeHealth } from "@/data/intelligence/use-runtime-health";
import { useRuntimeIncidents } from "@/data/intelligence/use-runtime-incidents";

export function useRuntimeSlo(){
 const health=useRuntimeHealth(); const feed=useRuntimeIncidents();
 const metrics=useMemo(()=>{
   const rows=[...feed.incidents].sort((a,b)=>new Date(a.occurred_at).getTime()-new Date(b.occurred_at).getTime());
   const degraded=rows.filter(x=>x.current_status==="DEGRADED"||x.event_type==="MARKET_DATA_STALE");
   const recoveries=rows.filter(x=>x.current_status==="HEALTHY"||x.event_type==="RUNTIME_RECOVERED");
   const durations:number[]=[];
   for(const incident of degraded){const start=new Date(incident.occurred_at).getTime();const recovery=recoveries.find(r=>r.worker_id===incident.worker_id&&new Date(r.occurred_at).getTime()>start);if(recovery)durations.push((new Date(recovery.occurred_at).getTime()-start)/1000)}
   const mttrSeconds=durations.length?durations.reduce((a,b)=>a+b,0)/durations.length:null;
   const latest=rows.at(-1); const unresolved=latest?.current_status==="DEGRADED"||health.effective!=="LIVE";
   const heartbeatAgeSeconds=health.current?Math.max(0,(Date.now()-new Date(health.current.heartbeat_at).getTime())/1000):null;
   return{incidentCount:rows.length,degradedCount:degraded.length,recoveryCount:recoveries.length,mttrSeconds,unresolved,heartbeatAgeSeconds,currentStatus:health.effective,champion:health.current?.research_champion_version??null,activeShadows:health.current?.active_dynamic_shadows??0,lastMarketEventAt:health.current?.last_market_event_at??null,lastSignalAt:health.current?.last_signal_at??null};
 },[feed.incidents,health.current,health.effective]);
 const reasonCode=health.reasonCode!=="RUNTIME_HEALTHY"?health.reasonCode:feed.status==="DEGRADED"||feed.status==="MISSING_ENV"?feed.reasonCode:"RUNTIME_HEALTHY";
 return{...metrics,incidents:feed.incidents,incidentTransport:feed.status,reasonCode,healthTransport:health.transport,healthError:health.error,incidentError:feed.error};
}
