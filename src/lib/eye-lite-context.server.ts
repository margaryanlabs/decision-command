import {buildEyeInformationDivergence} from "@/domain/eye-information-divergence";
import {buildEyeNarrativeEvolution} from "@/domain/eye-narrative-evolution";
import {createEyeNarrativeTracker} from "@/domain/eye-narrative-tracker";
import { eyeTopic, captureEyeSource, type EyeSourceReceipt, type EyeHeadline, type EyePost, type EyeLiveContext, type EyeSentiment } from "@/domain/eye-lite-context";
import {OFFICIAL_EYE_SOURCES,v3RightsAdmission} from "@/domain/veto-ai-v3-data-rights";
import {normalizeEyeRss,type EyeRssSource} from "@/domain/eye-lite-rss";

/** Bounded server-side public-source adapter. No client keys, user accounts or X scraping. */
const FETCH_TIMEOUT=6500, CACHE_MS=4*60_000;
let cache:{until:number;data:EyeLiveContext}|null=null;
let inFlight:Promise<EyeLiveContext>|null=null;
const narrativeTracker=createEyeNarrativeTracker();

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
  return Number.isFinite(at)&&new Date(at).toISOString().slice(0,19).replace(/[-T:]/g,"")===s?at:null;
}
async function gdeltNews(now:number):Promise<EyeHeadline[]>{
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
      publishedAt:date,timestampBasis:"INDEX_FIRST_SEEN",topic,assets,language:text(obj["language"],30)||"English"});
    if(output.length>=18)break;
  }
  return output.sort((a,b)=>b.publishedAt-a.publishedAt);
}
const rssFeeds:ReadonlyArray<{source:EyeRssSource;url:string}>=[
  {source:"COINDESK",url:"https://www.coindesk.com/arc/outboundfeeds/rss/?outputType=xml"},
  {source:"BBC_BUSINESS",url:"https://feeds.bbci.co.uk/news/business/rss.xml"},
  {source:"FEDERAL_RESERVE",url:"https://www.federalreserve.gov/feeds/press_all.xml"},
  {source:"BLS_CPI",url:"https://www.bls.gov/feed/cpi.rss"},
  {source:"BLS_EMPLOYMENT",url:"https://www.bls.gov/feed/empsit.rss"},
  {source:"BLS_PPI",url:"https://www.bls.gov/feed/ppi.rss"},
  {source:"FORKLOG",url:"https://forklog.com/feed/"},
  {source:"CBR_PRESS",url:"https://www.cbr.ru/rss/RssPress"},
  {source:"VEDOMOSTI_GLOBAL",url:"https://www.vedomosti.ru/rss/rubric/economics/global"},
  {source:"VEDOMOSTI_MARKETS",url:"https://www.vedomosti.ru/rss/rubric/finance/markets"},
];
async function rssFeed(url:string,source:EyeRssSource,now:number):Promise<EyeHeadline[]>{
  const response=await fetch(url,{signal:AbortSignal.timeout(FETCH_TIMEOUT),cache:"no-store",
    headers:{"Accept":"application/rss+xml, text/xml, application/xml","User-Agent":"VETO-Eye-Lite/1.0 RSS reader"}});
  if(!response.ok)throw Error("RSS_HTTP_"+response.status);
  const xml=await response.text();
  if(xml.length>600_000||!/<(?:rss|rdf:RDF|feed)\b/i.test(xml))throw Error("RSS_SCHEMA");
  return normalizeEyeRss(xml,source,now);
}
/** Independent adapter receipts preserve partial failures instead of hiding them in NEWS READY. */
async function newsItems(now:number,officialOnly=false):Promise<{news:EyeHeadline[];samples:EyeHeadline[];receipts:EyeSourceReceipt[];available:boolean}>{
  const results=await Promise.all([
    ...(officialOnly?[]:[captureEyeSource("GDELT",()=>gdeltNews(now),items=>items.length)]),
    ...rssFeeds.filter(feed=>!officialOnly||OFFICIAL_EYE_SOURCES.some(id=>id===feed.source)).map(feed=>captureEyeSource(feed.source,()=>rssFeed(feed.url,feed.source,now),items=>items.length))
  ]);
  const receipts=results.map(result=>result.receipt);
  const available=receipts.some(receipt=>receipt.status!=="UNAVAILABLE");
  const items=results.flatMap(result=>(result.value??[]).map(item=>({...item,ingestedAt:result.receipt.checkedAt,sourceAdapterId:result.receipt.id})))
    .sort((a,b)=>b.publishedAt-a.publishedAt);
  // Prefer the publisher's dated RSS record over GDELT's index-first-seen
  // time for the *same URL*, regardless of which happens to sort first.
  const byUrl=new Map<string,EyeHeadline>();
  for(const item of items){
    const canonical=new URL(item.url);canonical.hash="";
    const key=canonical.href;
    const prior=byUrl.get(key);
    if(!prior||item.timestampBasis==="PUBLISHER_PUBLISHED"&&
      prior.timestampBasis!=="PUBLISHER_PUBLISHED")byUrl.set(key,item);
  }
  const unique=[...byUrl.values()].sort((a,b)=>b.publishedAt-a.publishedAt);
  const russian=unique.filter(item=>item.language==="Russian").slice(0,9);
  const ruUrls=new Set(russian.map(x=>x.url));
  return {news:[...russian,...unique.filter(item=>!ruUrls.has(item.url)).slice(0,24-russian.length)]
    .sort((a,b)=>b.publishedAt-a.publishedAt),samples:items,receipts,available};
}
const blockedSocial=/\b(?:onlyfans|camgirls?|porn|xxx|memes?|stickers?|sex\s+party|nsfw|pussy|fucky|femdom|findom|fetish|escorts?|nudes?|casino|airdrop|giveaway|free\s+signals?|join\s+(my|our)\s+telegram|buy\s+followers|adult\s+content)\b/i;
async function socialItems(now:number):Promise<EyePost[]>{
  // Public Bluesky AppView, NOT X/Twitter. No stored handles, bot score or sentiment inference.
  const q=new URL("https://api.bsky.app/xrpc/app.bsky.feed.searchPosts");
  q.searchParams.set("q","bitcoin");q.searchParams.set("sort","latest");q.searchParams.set("limit","24");
  const parsed=record(await externalJson(q.toString()));
  if(!Array.isArray(parsed["posts"]))throw Error("BLUESKY_SCHEMA");
  const output:EyePost[]=[],seen=new Set<string>(),authors=new Map<string,number>();
  for(const item of parsed["posts"]){
    const p=record(item),author=record(p["author"]),post=record(p["record"]);
    const handle=text(author["handle"],80),uri=text(p["uri"],230),body=text(post["text"],370);
    const at=Date.parse(text(post["createdAt"],50));
    const match=uri.match(/^at:\/\/did:[a-z0-9:._%-]+\/app\.bsky\.feed\.post\/([a-zA-Z0-9_-]+)$/);
    if(!match||!handle||body.length<55||blockedSocial.test(body)||!Number.isFinite(at)||
      at>now+300_000||now-at>2*86400000||seen.has(uri)||((authors.get(handle)??0)>=2))continue;
    seen.add(uri);authors.set(handle,(authors.get(handle)??0)+1);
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
  return {value,label:text(raw["value_classification"],60),publishedAt,sourceUrl:"https://alternative.me/crypto/fear-and-greed-index/"};
}
async function fetchFresh():Promise<EyeLiveContext>{
  const now=Date.now();
  const [n,s,f]=await Promise.all([
    newsItems(now),
    captureEyeSource("BLUESKY",()=>socialItems(now),items=>items.length),
    captureEyeSource("ALTERNATIVE_ME",()=>sentiment(now),value=>value?1:0)
  ]);
  const news=n.news,social=s.value??[],sentimentValue=f.value;
  const asOf=Date.now();
  // Best effort: aggregate original normalized adapter samples, never UI-selected news.
  try{narrativeTracker.record(n.samples,n.receipts,asOf);}catch{/* Preserve existing live context. */}
  return {asOf,collectionStartedAt:now,sourceReceipts:[...n.receipts,s.receipt,f.receipt],news,social,sentiment:sentimentValue,
    sources:{
      news:!n.available?"UNAVAILABLE":news.length?"READY":"EMPTY",
      social:s.receipt.status,
      sentiment:f.receipt.status,
      x:"NOT_CONNECTED"
    }};
}
export async function readEyeLiteContext():Promise<EyeLiveContext>{
  const now=Date.now();
  if(cache&&cache.until>now)return cache.data;
  if(!inFlight)inFlight=fetchFresh().then(data=>{cache={until:Date.now()+CACHE_MS,data};return data;}).finally(()=>{inFlight=null;});
  return inFlight;
}

// Internal aggregate reader only; no public archive endpoint or new collector.
export function readEyeNarrativeHistory(asOf:number){return narrativeTracker.read(asOf);}

export function readEyeNarrativeEvolution(asOf:number){return buildEyeNarrativeEvolution(narrativeTracker.read(asOf),asOf);}

export function readEyeInformationDivergence(asOf:number){return buildEyeInformationDivergence(narrativeTracker.read(asOf),asOf);}

// Separate narrowly scoped read, same RSS adapters and normalization. No social,
// third-party publishers, sentiment, GDELT or narrative-history side effects.
let officialCache:{until:number;reviewId:string;data:EyeLiveContext}|null=null;
let officialFlight:{reviewId:string;promise:Promise<EyeLiveContext>}|null=null;
export async function readEyeOfficialV3Context():Promise<EyeLiveContext|null>{
 const now=Date.now(),rights=v3RightsAdmission("EYE_OFFICIAL_METADATA",process.env,now);
 if(!rights.allowed||!rights.reviewId||!rights.expiresMs)return null;
 const id=rights.reviewId;
 if(officialCache?.reviewId===id&&officialCache.until>now)return officialCache.data;
 if(officialFlight&&officialFlight.reviewId!==id)return null;
 if(!officialFlight){
  const promise=newsItems(now,true).then(n=>{
   const asOf=Date.now(),data:EyeLiveContext={asOf,collectionStartedAt:now,sourceReceipts:n.receipts,news:n.news,social:[],sentiment:null,
    sources:{news:!n.available?"UNAVAILABLE":n.news.length?"READY":"EMPTY",social:"UNAVAILABLE",sentiment:"UNAVAILABLE",x:"NOT_CONNECTED"}};
   officialCache={reviewId:id,until:asOf+CACHE_MS,data};return data;
  }).finally(()=>{officialFlight=null;});
  officialFlight={reviewId:id,promise};
 }
 const data=await officialFlight.promise;
 const current=v3RightsAdmission("EYE_OFFICIAL_METADATA",process.env,Date.now());
 return current.allowed&&current.reviewId===id?data:null;
}
