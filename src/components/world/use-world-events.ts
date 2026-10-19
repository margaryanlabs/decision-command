import { useCallback, useEffect, useState } from "react";
import { getPublicWorldObservations } from "./world-feed.functions";

/** Official, georeferenced observations only. No extrapolation from headlines. */
export type WorldEventCategory = "earthquake" | "storm" | "wildfire" | "volcano" | "flood" | "other";
export type WorldEventSource = "USGS" | "NASA EONET";
export type WorldEvent = {
  id: string;
  title: string;
  category: WorldEventCategory;
  longitude: number;
  latitude: number;
  observedAt: number;
  source: WorldEventSource;
  sourceUrl: string;
  magnitude: number | null;
};
export type WorldFeedState = "loading" | "ready" | "error";
export type WorldFeedStatus = { source: WorldEventSource; state: WorldFeedState; fetchedAt: number | null; count: number };
export type WorldEventsSnapshot = { events: WorldEvent[]; feeds: WorldFeedStatus[] };

export const WORLD_USGS_URL = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson";
export const WORLD_NASA_URL = "https://eonet.gsfc.nasa.gov/api/v3/events?status=all&days=7&limit=90";
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const FUTURE_TOLERANCE_MS = 10 * 60 * 1000;
const POLL_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 12_000;
const MAX_PER_SOURCE = 70;

function obj(x: unknown): Record<string,unknown> | null {
  return x !== null && typeof x === "object" && !Array.isArray(x) ? x as Record<string,unknown> : null;
}
function array(x: unknown): readonly unknown[] { return Array.isArray(x) ? x : []; }
function text(x: unknown, max = 200): string {
  return typeof x === "string" ? x.trim().slice(0,max) : "";
}
function number(x: unknown): number | null {
  return typeof x === "number" && Number.isFinite(x) ? x : null;
}
function point(x: unknown): { longitude: number; latitude: number } | null {
  const coords = array(x);
  const longitude = number(coords[0]), latitude = number(coords[1]);
  if (longitude === null || latitude === null || Math.abs(longitude) > 180 || Math.abs(latitude) > 90) return null;
  return {longitude, latitude};
}
function timestamp(x: unknown): number | null {
  const parsed = typeof x === "string" ? Date.parse(x) : number(x);
  return parsed !== null && Number.isFinite(parsed) ? parsed : null;
}
function recent(ms: number | null, now: number): ms is number {
  return ms !== null && ms > now - MAX_AGE_MS && ms <= now + FUTURE_TOLERANCE_MS;
}
function officialLink(link: unknown, host: string): string | null {
  if(typeof link !== "string") return null;
  try {
    const u = new URL(link);
    return u.protocol === "https:" && u.hostname === host ? u.toString() : null;
  } catch {return null;}
}
function eonetCategory(v: unknown): WorldEventCategory {
  const id = text(obj(array(v)[0])?.["id"],60).toLowerCase();
  if (id === "severestorms") return "storm";
  if (id === "wildfires") return "wildfire";
  if (id === "volcanoes") return "volcano";
  if (id === "floods") return "flood";
  return "other";
}

/** Normalizers are pure, fail-closed, timestamp- and coordinate-bounded.
 * EONET polygon events are excluded until an actual point is reported:
 * inferring a point from a large region would fabricate precision. */
export function normalizeNasaEvents(raw: unknown, now: number): WorldEvent[] {
  const result: WorldEvent[] = [];
  for (const item of array(obj(raw)?.["events"])) {
    const e = obj(item);
    if(!e)continue;
    const id=text(e["id"],90),title=text(e["title"],190);
    const url=officialLink(e["link"],"eonet.gsfc.nasa.gov");
    if(!id || !title || !url)continue;
    const observations = array(e["geometry"]).map(obj).filter((x):x is Record<string,unknown>=>x!==null)
      .filter(g=>g["type"]==="Point").map(g=>({ms:timestamp(g["date"]),loc:point(obj(g)?.["coordinates"])}))
      .filter((g):g is {ms:number;loc:{latitude:number;longitude:number}}=>recent(g.ms,now) && g.loc!==null)
      .sort((a,b)=>b.ms-a.ms);
    const observation=observations[0];
    if(!observation)continue;
    result.push({
      id:"nasa:"+id,title,category:eonetCategory(e["categories"]),source:"NASA EONET",
      observedAt:observation.ms,latitude:observation.loc.latitude,longitude:observation.loc.longitude,
      sourceUrl:url,magnitude:null,
    });
  }
  return result.sort((a,b)=>b.observedAt-a.observedAt).slice(0,MAX_PER_SOURCE);
}

export function normalizeUsgsEvents(raw: unknown, now: number): WorldEvent[] {
  const result: WorldEvent[] = [];
  for(const item of array(obj(raw)?.["features"])) {
    const f=obj(item);if(!f)continue;
    const props=obj(f["properties"]),geometry=obj(f["geometry"]);
    if(!props || !geometry || geometry["type"]!=="Point")continue;
    const id=text(f["id"],90),title=text(props["title"],190);
    const observedAt=timestamp(props["time"]),loc=point(geometry["coordinates"]);
    const magnitude=number(props["mag"]);
    const url=officialLink(props["url"],"earthquake.usgs.gov");
    if(!id || !title || !recent(observedAt,now) || !loc || !url || magnitude===null || magnitude < 4.5)continue;
    result.push({
      id:"usgs:"+id,title,category:"earthquake",source:"USGS",
      observedAt,latitude:loc.latitude,longitude:loc.longitude,
      sourceUrl:url,magnitude,
    });
  }
  return result.sort((a,b)=>b.observedAt-a.observedAt).slice(0,MAX_PER_SOURCE);
}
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
  if(!Array.isArray(obj(payload)?.[root]))throw Error("Invalid official feed schema");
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
