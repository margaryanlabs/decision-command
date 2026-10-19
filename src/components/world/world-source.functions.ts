import { createServerFn } from "@tanstack/react-start";

/** Anonymous read-only transport for NASA EONET and USGS.
 * Browsers sometimes block cross-origin API fetches through CORS, proxies
 * or content blockers. Pull only these pinned official endpoints on the
 * VETO server; source normalization and provenance gates remain unchanged.
 * No credentials, user session, proprietary feeds or event fabrication.
 */
type FeedName = "NASA EONET" | "USGS";
type FeedResult = {
  source: FeedName;
  state: "ready" | "error";
  payload: unknown | null;
  checkedAt: number;
  reason: "UPSTREAM_UNAVAILABLE" | "INVALID_SCHEMA" | null;
};
type PublicWorldFeeds = { checkedAt:number; feeds:[FeedResult,FeedResult] };
const OFFICIAL_FEEDS = [
  {
    source:"NASA EONET",
    url:"https://eonet.gsfc.nasa.gov/api/v3/events?status=all&days=7&limit=90",
    root:"events",
  },
  {
    source:"USGS",
    url:"https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson",
    root:"features",
  },
] as const;

const MAX_RESPONSE=2_300_000;
const SOURCE_TIMEOUT_MS=8500;
const SUCCESS_TTL_MS=4*60_000;
const FAILURE_TTL_MS=45_000;
let cached: {until:number; snapshot:PublicWorldFeeds}|null=null;
let inFlight:Promise<PublicWorldFeeds>|null=null;

async function getFeed(feed:typeof OFFICIAL_FEEDS[number],now:number):Promise<FeedResult>{
  try {
    const res=await fetch(feed.url,{
      signal:AbortSignal.timeout(SOURCE_TIMEOUT_MS),
      cache:"no-store",headers:{Accept:"application/json"},
    });
    if(!res.ok)throw Error("UPSTREAM_UNAVAILABLE");
    const reported=Number(res.headers.get("content-length")??0);
    if(reported>MAX_RESPONSE)throw Error("INVALID_SCHEMA");
    const raw=await res.text();
    if(raw.length>MAX_RESPONSE)throw Error("INVALID_SCHEMA");
    const json:unknown=JSON.parse(raw);
    if(!json||typeof json!=="object"||Array.isArray(json)||
      !Array.isArray((json as Record<string,unknown>)[feed.root]))throw Error("INVALID_SCHEMA");
    return {source:feed.source,state:"ready",payload:json,checkedAt:now,reason:null};
  }catch(error){
    const reason=error instanceof Error && error.message==="INVALID_SCHEMA"?
      "INVALID_SCHEMA":"UPSTREAM_UNAVAILABLE";
    return {source:feed.source,state:"error",payload:null,checkedAt:now,reason};
  }
}
async function retrieve():Promise<PublicWorldFeeds>{
  const now=Date.now();
  if(cached&&cached.until>now)return cached.snapshot;
  if(inFlight)return inFlight;
  const current=(async()=>{
    const feeds=await Promise.all(OFFICIAL_FEEDS.map(source=>getFeed(source,now)));
    const snapshot:PublicWorldFeeds={checkedAt:now,feeds:[feeds[0]!,feeds[1]!]};
    cached={
      snapshot,
      until:Date.now()+(feeds.every(f=>f.state==="ready")?SUCCESS_TTL_MS:FAILURE_TTL_MS),
    };
    return snapshot;
  })();
  inFlight=current;
  try{return await current;}
  finally{if(inFlight===current)inFlight=null;}
}
export const getPublicWorldFeeds=createServerFn({method:"GET"}).handler(async()=>retrieve());
