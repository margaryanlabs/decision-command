import { createServerFn } from "@tanstack/react-start";
import {
  WORLD_NASA_URL,WORLD_USGS_URL,normalizeNasaEvents,normalizeUsgsEvents,
  type WorldEventsSnapshot,type WorldFeedState,
} from "@/domain/world-event-sources";

/** Public, server-side first-party proxy for NASA EONET and USGS.
 * No client URLs, secrets, session or private VETO access. Every point goes
 * through the same coordinates, age and official-link validation.
 */
const TIMEOUT_MS=8000;
const MAX_JSON_BYTES=3_100_000;
const FRESH_MS=3*60*1000;
let cached:{expires:number;value:WorldEventsSnapshot}|null=null;
let inFlight:Promise<WorldEventsSnapshot>|null=null;

async function getOfficialJson(url:string,root:"events"|"features"):Promise<unknown>{
  const response=await fetch(url,{
    signal:AbortSignal.timeout(TIMEOUT_MS),cache:"no-store",
    headers:{Accept:"application/json"},
  });
  if(!response.ok)throw Error("Upstream "+response.status);
  const length=response.headers.get("content-length");
  if(length&&Number(length)>MAX_JSON_BYTES)throw Error("Official feed exceeds size limit");
  const body=await response.text();
  if(body.length>MAX_JSON_BYTES)throw Error("Official feed exceeds size limit");
  const raw:unknown=JSON.parse(body);
  if(!raw||typeof raw!=="object"||Array.isArray(raw)||
    !Array.isArray((raw as Record<string,unknown>)[root])) {
    throw Error("Invalid official feed schema");
  }
  return raw;
}
async function load():Promise<WorldEventsSnapshot>{
  const now=Date.now();
  if(cached&&cached.expires>now)return cached.value;
  if(inFlight)return inFlight;
  const job=(async()=>{
    const results=await Promise.allSettled([
      getOfficialJson(WORLD_NASA_URL,"events"),
      getOfficialJson(WORLD_USGS_URL,"features"),
    ]);
    const when=Date.now();
    const nasa=results[0]?.status==="fulfilled"?normalizeNasaEvents(results[0].value,when):[];
    const usgs=results[1]?.status==="fulfilled"?normalizeUsgsEvents(results[1].value,when):[];
    const state=(index:number):WorldFeedState=>results[index]?.status==="fulfilled"?"ready":"error";
    const snapshot:WorldEventsSnapshot={
      events:[...nasa,...usgs].sort((a,b)=>b.observedAt-a.observedAt),
      feeds:[
        {source:"NASA EONET",state:state(0),fetchedAt:state(0)==="ready"?when:null,count:nasa.length},
        {source:"USGS",state:state(1),fetchedAt:state(1)==="ready"?when:null,count:usgs.length},
      ],
    };
    // Distinguish feed failure from valid but empty results.
    // Never cache an all-failed read as a healthy source state.
    // Record only fresh server collections, never cache hits or client fallback.
    // A rejected capture does not change the public observation response.
    try {
      const {eyeEventCaptureBuffer}=await import("@/domain/eye-event-capture.server");
      // Failed or rejected collections interrupt adjacent-snapshot comparisons.
      // They are not stored as successful archive snapshots.
      if(!eyeEventCaptureBuffer.record(snapshot,when))eyeEventCaptureBuffer.noteRejectedCapture(when);
    } catch {
      // Archive is best-effort until durable storage is approved.
    }
    cached={
      value:snapshot,
      expires:when+(snapshot.feeds.every(f=>f.state==="error")?30_000:FRESH_MS),
    };
    return snapshot;
  })();
  inFlight=job;
  try{return await job;}
  finally{if(inFlight===job)inFlight=null;}
}
export const getPublicWorldObservations=createServerFn({method:"GET"}).handler(
  async():Promise<WorldEventsSnapshot>=>load()
);

/** Read only the bounded public-official snapshot buffer. Never trigger fresh
 * upstream calls or accept a client-supplied observation. */
export const getPublicWorldReplay=createServerFn({method:"GET"})
  .inputValidator((raw:{asOf:number})=>({asOf:typeof raw?.asOf==="number"&&Number.isSafeInteger(raw.asOf)&&raw.asOf>0?raw.asOf:0}))
  .handler(async({data})=>{
    if(!data.asOf||data.asOf>Date.now())return null;
    const {eyeEventCaptureBuffer}=await import("@/domain/eye-event-capture.server");
    return eyeEventCaptureBuffer.replay(data.asOf);
  });

// Read existing in-process collectors only. Do not refresh upstream or merge
// source identities. Separate failure handling preserves partial evidence.
export const getPublicEyeWarningCenter=createServerFn({method:"GET"}).handler(async()=>{
  const asOf=Date.now();
  const {buildEyeWarningCenter}=await import("@/domain/eye-warning-center");
  const world=async()=>{try{const {eyeEventCaptureBuffer}=await import("@/domain/eye-event-capture.server");return eyeEventCaptureBuffer.warning(asOf);}catch{return null;}};
  const news=async()=>{try{const m=await import("@/lib/eye-lite-context.server");return {n:m.readEyeNarrativeEvolution(asOf),d:m.readEyeInformationDivergence(asOf)};}catch{return {n:null,d:null};}};
  const [w,x]=await Promise.all([world(),news()]);
  return buildEyeWarningCenter(asOf,w,x.n,x.d);
});
