import { eyeTopic, type EyeHeadline, type EyePost, type EyeLiveContext, type EyeSentiment } from "@/domain/eye-lite-context";

/** Bounded server-side public-source adapter. No client keys, user accounts or X scraping. */
const FETCH_TIMEOUT=6500, CACHE_MS=4*60_000;
let cache:{until:number;data:EyeLiveContext}|null=null;
let inFlight:Promise<EyeLiveContext>|null=null;

async function externalJson(url:string):Promise<unknown>{
  const response=await fetch(url,{
    signal:AbortSignal.timeout(FETCH_TIMEOUT),cache:"no-store",
    headers:{"Accept":"application/json","User-Agent":"VETO-Eye-Lite/1.0 public-research"}
  });
  if(!response.ok)throw new Error("UPSTREAM_HTTP_"+response.status);
  const raw=await response.text();
  if(raw.length>900_000)throw new Error("UPSTREAM_TOO_LARGE");
  return JSON.parse(raw);
}
const record=(x:unknown):Record<string,unknown>=>x!==null&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,unknown>:{};
const text=(x:unknown,max=240)=>typeof x==="string"?x.replace(/[\u0000-\u001f]/g," ").trim().slice(0,max):"";
function safeHttps(raw:unknown):string|null{
  if(typeof raw!=="string")return null;
  try{const u=new URL(raw);if(u.protocol!=="https:"||u.username||u.password)return null;return u.toString();}catch{return null;}
}
function gdeltDate(value:unknown):number|null{
  const s=text(value,20);
  if(!/^\d{14}$/.test(s))return null;
  const at=Date.parse(s.slice(0,4)+"-"+s.slice(4,6)+"-"+s.slice(6,8)+"T"+s.slice(8,10)+":"+s.slice(10,12)+":"+s.slice(12,14)+"Z");
  return Number.isFinite(at)?at:null;
}
async function newsItems(now:number):Promise<EyeHeadline[]>{
  const q=new URL("https://api.gdeltproject.org/api/v2/doc/doc");
  q.searchParams.set("query","(\"Federal Reserve\" OR inflation OR bitcoin OR oil OR sanctions OR ECB OR markets) sourcelang:english");
  q.searchParams.set("mode","artlist");q.searchParams.set("format","json");
  q.searchParams.set("maxrecords","30");q.searchParams.set("timespan","2days");q.searchParams.set("sort","datedesc");
  const parsed=record(await externalJson(q.toString()));
  if(!Array.isArray(parsed["articles"]))throw Error("GDELT_SCHEMA");
  const output:EyeHeadline[]=[],seen=new Set<string>();
  for(const entry of parsed["articles"]){
    const obj=record(entry),url=safeHttps(obj["url"]),title=text(obj["title"],210),date=gdeltDate(obj["seendate"]);
    if(!url||!title||!date||date>now+300_000||now-date>2*86400000||seen.has(url))continue;
    seen.add(url);
    const {topic,assets}=eyeTopic(title);
    output.push({id:url,title,url,source:text(obj["domain"],70)||new URL(url).hostname,
      publishedAt:date,topic,assets,language:text(obj["language"],30)||"English"});
    if(output.length>=18)break;
  }
  return output.sort((a,b)=>b.publishedAt-a.publishedAt);
}
async function socialItems(now:number):Promise<EyePost[]>{
  // Public Bluesky AppView, NOT X/Twitter. No stored handles, bot score or sentiment inference.
  const q=new URL("https://api.bsky.app/xrpc/app.bsky.feed.searchPosts");
  q.searchParams.set("q","bitcoin");q.searchParams.set("sort","latest");q.searchParams.set("limit","24");
  const parsed=record(await externalJson(q.toString()));
  if(!Array.isArray(parsed["posts"]))throw Error("BLUESKY_SCHEMA");
  const output:EyePost[]=[],seen=new Set<string>();
  for(const item of parsed["posts"]){
    const p=record(item),author=record(p["author"]),post=record(p["record"]);
    const handle=text(author["handle"],80),uri=text(p["uri"],230),body=text(post["text"],370);
    const at=Date.parse(text(post["createdAt"],50));
    const match=uri.match(/^at:\/\/did:[a-z0-9:._%-]+\/app\.bsky\.feed\.post\/([a-zA-Z0-9_-]+)$/);
    if(!match||!handle||!body||!Number.isFinite(at)||at>now+300_000||now-at>2*86400000||seen.has(uri))continue;
    seen.add(uri);
    const safeHandle=encodeURIComponent(handle);
    output.push({id:uri,text:body,url:"https://bsky.app/profile/"+safeHandle+"/post/"+match[1],
      author:handle,publishedAt:at,likes:Math.max(0,Math.min(999999,Number(p["likeCount"])||0))});
    if(output.length>=10)break;
  }
  return output;
}
async function sentiment(now:number):Promise<EyeSentiment>{
  const parsed=record(await externalJson("https://api.alternative.me/fng/?limit=1&format=json"));
  const raw=Array.isArray(parsed["data"])?record(parsed["data"][0]):{};
  const value=Number(raw["value"]),publishedAt=Number(raw["timestamp"])*1000;
  if(!Number.isInteger(value)||value<0||value>100||!Number.isFinite(publishedAt)||publishedAt>now+300000||now-publishedAt>3*86400000)throw Error("SENTIMENT_STALE");
  return {value,label:text(raw["value"]_classification,60),publishedAt,sourceUrl:"https://alternative.me/crypto/fear-and-greed-index/"};
}
async function fetchFresh():Promise<EyeLiveContext>{
  const now=Date.now();
  const [n,s,f]=await Promise.allSettled([newsItems(now),socialItems(now),sentiment(now)]);
  const news=n.status==="fulfilled"?n.value:[];
  const social=s.status==="fulfilled"?s.value:[];
  const sentimentValue=f.status==="fulfilled"?f.value:null;
  return {asOf:now,news,social,sentiment:sentimentValue,
    sources:{
      news:n.status==="rejected"?"UNAVAILABLE":news.length?"READY":"EMPTY",
      social:s.status==="rejected"?"UNAVAILABLE":social.length?"READY":"EMPTY",
      sentiment:f.status==="rejected"?"UNAVAILABLE":sentimentValue?"READY":"EMPTY",
      x:"NOT_CONNECTED"
    }};
}
export async function readEyeLiteContext():Promise<EyeLiveContext>{
  const now=Date.now();
  if(cache&&cache.until>now)return cache.data;
  if(!inFlight)inFlight=fetchFresh().then(data=>{cache={until:Date.now()+CACHE_MS,data};return data;}).finally(()=>{inFlight=null;});
  return inFlight;
}
