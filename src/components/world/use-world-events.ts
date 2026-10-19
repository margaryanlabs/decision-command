import { useCallback, useEffect, useState } from "react";
import { getPublicWorldObservations } from "./world-feed.functions";
import {
  WORLD_NASA_URL,WORLD_USGS_URL,normalizeNasaEvents,normalizeUsgsEvents,
  type WorldEventCategory,type WorldEventsSnapshot,type WorldFeedStatus,
} from "@/domain/world-event-sources";
export {WORLD_NASA_URL,WORLD_USGS_URL,normalizeNasaEvents,normalizeUsgsEvents} from "@/domain/world-event-sources";
export type {WorldEvent,WorldEventCategory,WorldEventSource,WorldFeedState,WorldFeedStatus,WorldEventsSnapshot} from "@/domain/world-event-sources";
const POLL_MS=5*60*1000;
const REQUEST_TIMEOUT_MS=12_000;

function emptyFeeds(): WorldFeedStatus[] {
  return [
    {source:"NASA EONET",state:"loading",fetchedAt:null,count:0},
    {source:"USGS",state:"loading",fetchedAt:null,count:0},
  ];
}
async function getJson(url:string,root:"events"|"features",signal:AbortSignal):Promise<unknown> {
  const response=await fetch(url,{signal,cache:"no-store",headers:{Accept:"application/json"}});
  if(!response.ok)throw Error("HTTP "+response.status);
  const payload:unknown=await response.json();
  if(!payload||typeof payload!=="object"||Array.isArray(payload)||
    !Array.isArray((payload as Record<string,unknown>)[root]))throw Error("Invalid official feed schema");
  return payload;
}
export type WorldEventsClientState = WorldEventsSnapshot & {
  refreshing:boolean;
  refresh:()=>void;
};
export function useWorldEvents(): WorldEventsClientState {
  const [snapshot,setSnapshot]=useState<WorldEventsSnapshot>({events:[],feeds:emptyFeeds()});
  const [refreshing,setRefreshing]=useState(true);
  const [revision,setRevision]=useState(0);
  const refresh=useCallback(()=>setRevision(x=>x+1),[]);
  useEffect(()=>{
    let alive=true;
    const c=new AbortController();
    const poll=async()=>{
      // Keep the last verified observations visible *during* a refresh.
      // If both fresh reads fail, clear the evidence (never fake live status).
      if(alive)setRefreshing(true);
      let deadline:ReturnType<typeof setTimeout>|null=null;
      try {
        let server:WorldEventsSnapshot|null=null;
        try {
          server=await Promise.race([
            getPublicWorldObservations().catch(()=>null),
            new Promise<null>(resolve=>{
              deadline=setTimeout(()=>resolve(null),11_000);
            }),
          ]);
        } finally {if(deadline!==null)clearTimeout(deadline);}
        if(!alive)return;
        if(server && server.feeds.some(f=>f.state==="ready")){
          // First-party ingestion avoids mobile browser CORS failures.
          setSnapshot(server);
          return;
        }
        // A failed server read is not proof that NASA/USGS are offline:
        // try the two official browser endpoints independently once.
        const timeout=window.setTimeout(()=>c.abort(),REQUEST_TIMEOUT_MS);
        try {
          const now=Date.now();
          const jobs=await Promise.allSettled([
            getJson(WORLD_NASA_URL,"events",c.signal),
            getJson(WORLD_USGS_URL,"features",c.signal),
          ]);
          if(!alive)return;
          const nasa=jobs[0]?.status==="fulfilled"?normalizeNasaEvents(jobs[0].value,now):[];
          const usgs=jobs[1]?.status==="fulfilled"?normalizeUsgsEvents(jobs[1].value,now):[];
          const browserFeeds:WorldFeedStatus[]=[
            {source:"NASA EONET",state:jobs[0]?.status==="fulfilled"?"ready":"error",fetchedAt:jobs[0]?.status==="fulfilled"?Date.now():null,count:nasa.length},
            {source:"USGS",state:jobs[1]?.status==="fulfilled"?"ready":"error",fetchedAt:jobs[1]?.status==="fulfilled"?Date.now():null,count:usgs.length},
          ];
          // If both routes failed, preserve neither old dates nor stale pins.
          setSnapshot({
            events:[...nasa,...usgs].sort((x,y)=>y.observedAt-x.observedAt),
            feeds:browserFeeds,
          });
        } finally {window.clearTimeout(timeout);}
      } catch {
        if(alive)setSnapshot({
          events:[],
          feeds:[
            {source:"NASA EONET",state:"error",fetchedAt:null,count:0},
            {source:"USGS",state:"error",fetchedAt:null,count:0},
          ],
        });
      } finally {
        if(alive)setRefreshing(false);
      }
    };
    void poll();
    const interval=window.setInterval(()=>{void poll();},POLL_MS);
    return()=>{
      alive=false;c.abort();if(deadline!==null)clearTimeout(deadline);
      window.clearInterval(interval);
    };
  },[revision]);
  return {...snapshot,refreshing,refresh};
}

/** Topic lens / causal hypothesis, never a measured price correlation. */
export function eventMarketResearchLens(category:WorldEventCategory,ru:boolean):string {
  const map:Record<WorldEventCategory,[string,string]>={
    earthquake:["Infrastructure and supply-chain exposure to investigate","Проверить потенциальные риски для инфраструктуры и логистики"],
    storm:["Ports, shipping and energy supply to investigate","Проверить порты, судоходство и энергоснабжение"],
    wildfire:["Agriculture, utilities and insurance exposure to investigate","Проверить сельское хозяйство, энергосети и страхование"],
    volcano:["Air freight, aviation and regional logistics to investigate","Проверить авиаперевозки и региональную логистику"],
    flood:["Transport, crops and supply-chain exposure to investigate","Проверить транспорт, урожай и цепочки поставок"],
    other:["Review local exposure before attributing market impact","Оценить региональную экспозицию, прежде чем приписывать влияние рынкам"],
  };
  return map[category][ru?1:0];
}
