import { createServerFn } from "@tanstack/react-start";
import { normalizeNasaEvents,normalizeUsgsEvents,WORLD_NASA_URL,WORLD_USGS_URL,
  type WorldEvent } from "@/domain/world-event-sources";
import { measuredBtcReaction, type EyeMarketReaction } from "@/domain/eye-event-research";

/** Read-only, public measurement. The client's event id is NOT trusted:
 * re-check against bounded official upstream feeds before any price lookup.
 * The data show post-observation returns, never event-time market causality.
 */
const TIMEOUT_MS=6500;
const TTL_MS=4*60000;
const stored=new Map<string,{until:number;event:WorldEvent}>();
const reactionCache=new Map<string,{until:number;value:EyeMarketReaction}>();
const concurrent=new Map<string,Promise<EyeMarketReaction|null>>();

async function officialJson(url:string,root:"events"|"features"):Promise<unknown>{
  const response=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(TIMEOUT_MS),
    headers:{Accept:"application/json"}});
  if(!response.ok)throw Error("upstream unavailable");
  const length=response.headers.get("content-length");
  if(length && Number(length)>2_300_000)throw Error("upstream too large");
  const raw=await response.text();
  if(raw.length>2_300_000)throw Error("upstream too large");
  const payload:unknown=JSON.parse(raw);
  if(!payload || typeof payload!=="object" || Array.isArray(payload) ||
      !Array.isArray((payload as Record<string,unknown>)[root])){
    throw Error("invalid upstream");
  }
  return payload;
}
async function lookupOfficial(id:string):Promise<WorldEvent|null>{
  const now=Date.now();
  const valid=stored.get(id);
  if(valid && valid.until>now && now-valid.event.observedAt<=7*86400000)return valid.event;
  const usgs=id.startsWith("usgs:");
  const url=usgs?WORLD_USGS_URL:WORLD_NASA_URL;
  const key=usgs?"features":"events";
  let raw:unknown;
  try{raw=await officialJson(url,key);}catch{return null;}
  const events=usgs?normalizeUsgsEvents(raw,now):normalizeNasaEvents(raw,now);
  for(const item of events){stored.set(item.id,{until:now+TTL_MS,event:item});}
  return events.find(item=>item.id===id)??null;
}
async function measured(id:string):Promise<EyeMarketReaction|null>{
  const event=await lookupOfficial(id);
  if(!event)return null;
  const now=Date.now();
  const saved=reactionCache.get(id);
  if(saved && saved.until>now)return saved.value;
  // Exclude observations too recent for even 15-minute BTC reaction,
  // and never query older timestamps outside official 7d source window.
  if(now-event.observedAt<17*60000)return measuredBtcReaction(id,event.observedAt,{},now);
  const offsets=[0,15,60,1440] as const;
  const results=await Promise.allSettled(offsets.map(async minutes=>{
    const target=event.observedAt+minutes*60000;
    if(now<target+120000)return null;
    const q=new URL("https://api.binance.com/api/v3/klines");
    q.searchParams.set("symbol","BTCUSDT");
    q.searchParams.set("interval","1m");
    q.searchParams.set("startTime",String(target));
    q.searchParams.set("endTime",String(target+120000));
    q.searchParams.set("limit","4");
    const res=await fetch(q.toString(),{cache:"no-store",
      signal:AbortSignal.timeout(TIMEOUT_MS),headers:{Accept:"application/json"}});
    if(!res.ok)return null;
    const raw:unknown=await res.json();
    return Array.isArray(raw)&&raw.length<=4?raw:null;
  }));
  const candles:Record<string,unknown>={};
  offsets.forEach((offset,index)=>{
    const row=results[index];
    if(row?.status==="fulfilled")candles[String(offset)]=row.value;
  });
  const reaction=measuredBtcReaction(id,event.observedAt,candles,now);
  reactionCache.set(id,{until:now+TTL_MS,value:reaction});
  return reaction;
}
export const getMeasuredWorldReaction=createServerFn({method:"GET"})
  .inputValidator((raw:{eventId:string})=>({
    eventId:typeof raw?.eventId==="string"&&
      /^(?:usgs|nasa):[a-zA-Z0-9_.-]{1,90}$/.test(raw.eventId)?raw.eventId:"",
  }))
  .handler(async({data}):Promise<EyeMarketReaction|null>=>{
    if(!data.eventId)return null;
    const working=concurrent.get(data.eventId);
    if(working)return working;
    const job=measured(data.eventId).catch(()=>null);
    concurrent.set(data.eventId,job);
    try{return await job;}
    finally{concurrent.delete(data.eventId);}
  });
