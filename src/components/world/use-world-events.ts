import { useEffect, useState } from "react";
import { getPublicWorldFeeds } from "./world-source.functions.ts";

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
const REQUEST_TIMEOUT_MS = 17_000;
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
/** Each public visitor uses the same-origin VETO source transport.
 * Cached official payloads are normalized here using the exact same fail-closed
 * NASA/USGS timestamp, coordinate, URL and magnitude checks as before.
 * A failed source never contributes stale positions to the "live" globe.
 */
export function useWorldEvents(): WorldEventsSnapshot {
  const [snapshot,setSnapshot]=useState<WorldEventsSnapshot>({events:[],feeds:emptyFeeds()});
  const parsePayload=(raw:string|null):unknown=>{
    try{return raw?JSON.parse(raw):null;}
    catch{return null;}
  };
  useEffect(()=>{
    let alive=true;
    let generation=0;
    const poll=async()=>{
      const current=++generation;
      setSnapshot(previous=>({
        events:previous.events,
        feeds:previous.feeds.map(feed=>({...feed,state:"loading"})),
      }));
      const now=Date.now();
      let deadline:number|null=null;
      try {
        const result=await Promise.race([
          getPublicWorldFeeds(),
          new Promise<never>((_,reject)=>{
            deadline=window.setTimeout(()=>reject(Error("Official source timeout")),REQUEST_TIMEOUT_MS);
          }),
        ]);
        if(!alive||current!==generation)return;
        const nasaState=result.feeds.find(f=>f.source==="NASA EONET");
        const usgsState=result.feeds.find(f=>f.source==="USGS");
        const nasa=nasaState?.state==="ready"?normalizeNasaEvents(parsePayload(nasaState.payload),now):[];
        const usgs=usgsState?.state==="ready"?normalizeUsgsEvents(parsePayload(usgsState.payload),now):[];
        setSnapshot({
          events:[...nasa,...usgs].sort((a,b)=>b.observedAt-a.observedAt),
          feeds:[
            {source:"NASA EONET",state:nasaState?.state==="ready"?"ready":"error",
              fetchedAt:nasaState?.state==="ready"?nasaState.checkedAt:null,count:nasa.length},
            {source:"USGS",state:usgsState?.state==="ready"?"ready":"error",
              fetchedAt:usgsState?.state==="ready"?usgsState.checkedAt:null,count:usgs.length},
          ],
        });
      }catch{
        if(!alive||current!==generation)return;
        setSnapshot({
          events:[],
          feeds:[
            {source:"NASA EONET",state:"error",fetchedAt:null,count:0},
            {source:"USGS",state:"error",fetchedAt:null,count:0},
          ],
        });
      }finally{
        if(deadline!==null)window.clearTimeout(deadline);
      }
    };
    void poll();
    const interval=window.setInterval(()=>{void poll();},POLL_MS);
    return()=>{alive=false;generation++;window.clearInterval(interval);};
  },[]);
  return snapshot;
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
