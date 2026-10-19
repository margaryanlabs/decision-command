import { createServerFn } from "@tanstack/react-start";
import { POLICY_FEEDS, normalizePolicyRss, measureBtcAfterPublication,
  type PolicySnapshot, type PolicyMarketReaction } from "@/domain/world-policy-evidence";

// Public, non-personalized official documents. Never read sessions or secrets.
let cached: {expiresAt:number;value:PolicySnapshot}|null=null;
const CACHE_MS=10*60*1000;
const UPSTREAM_TIMEOUT_MS=8000;
async function boundedText(url:string):Promise<string>{
  const response=await fetch(url,{
    signal:AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    headers:{Accept:"application/rss+xml, application/xml, text/xml"},
    cache:"no-store",
  });
  if(!response.ok)throw Error("SOURCE_HTTP_"+response.status);
  const raw=await response.text();
  if(raw.length>450000||!/<(?:rss|rdf:RDF)\b/i.test(raw))throw Error("SOURCE_SCHEMA_INVALID");
  return raw;
}
async function retrieve():Promise<PolicySnapshot>{
  const now=Date.now();
  if(cached&&cached.expiresAt>now)return cached.value;
  const results=await Promise.allSettled(POLICY_FEEDS.map(feed=>boundedText(feed.feedUrl)));
  const snapshot:PolicySnapshot={fetchedAt:now,publications:[],feeds:[]};
  POLICY_FEEDS.forEach((feed,index)=>{
    const result=results[index];
    const publications=result?.status==="fulfilled"?normalizePolicyRss(result.value,feed.source,now):[];
    snapshot.publications.push(...publications);
    snapshot.feeds.push({source:feed.source,state:result?.status==="fulfilled"?"READY":"ERROR",count:publications.length});
  });
  snapshot.publications.sort((a,b)=>b.publishedAt-a.publishedAt);
  // Failed sources remain failed; do not give old cached documents a live badge.
  cached={expiresAt:now+CACHE_MS,value:snapshot};
  return snapshot;
}
export const getPublicPolicyPublications=createServerFn({method:"GET"}).handler(async()=>{
  return retrieve();
});

const reactionCache=new Map<string,{expiresAt:number;reaction:PolicyMarketReaction}>();
export const getMeasuredPolicyReaction=createServerFn({method:"GET"})
  .inputValidator((data:{eventId:string})=>({
    eventId:typeof data?.eventId==="string"?data.eventId.slice(0,460):"",
  }))
  .handler(async({data}):Promise<PolicyMarketReaction>=>{
    const snapshot=await retrieve();
    const event=snapshot.publications.find(e=>e.id===data.eventId);
    if(!event)return {status:"NOT_MEASURED",reason:"Unknown or unverified source publication"};
    const now=Date.now();
    const stored=reactionCache.get(event.id);
    if(stored&&stored.expiresAt>now)return stored.reaction;
    if(event.publishedAt<now-30*86400000||now-event.publishedAt<65*60000){
      return {status:"NOT_MEASURED",reason:"No complete 60-minute price window available"};
    }
    const q=new URL("https://api.binance.com/api/v3/klines");
    q.searchParams.set("symbol","BTCUSDT");
    q.searchParams.set("interval","1m");
    q.searchParams.set("startTime",String(event.publishedAt));
    q.searchParams.set("endTime",String(event.publishedAt+65*60000));
    q.searchParams.set("limit","70");
    let reaction:PolicyMarketReaction={status:"NOT_MEASURED",reason:"Historical exchange candles unavailable"};
    try{
      const response=await fetch(q.toString(),{
        signal:AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),cache:"no-store",
        headers:{Accept:"application/json"},
      });
      if(response.ok){
        const candles:unknown=await response.json();
        reaction=measureBtcAfterPublication(event.publishedAt,candles,now);
      }
    }catch{/* fail closed, never substitute simulated prices */}
    reactionCache.set(event.id,{reaction,expiresAt:now+5*60000});
    return reaction;
  });
