/** World Intelligence policy publications: official bulletin items, not conflict
 * incident coordinates or asserted market-moving events.
 * RSS host allowlists and publication age are mandatory, fail closed.
 */
export type PolicySource = "FED_MONETARY" | "EU_SANCTIONS_GUIDANCE";
export type PolicyCategory = "monetary_policy" | "sanctions_guidance";
export type PolicyPublication = {
  id: string;
  title: string;
  publishedAt: number;
  sourceUrl: string;
  source: PolicySource;
  category: PolicyCategory;
  publisherCity: string;
  publisherLat: number;
  publisherLon: number;
};
export type PolicyFeedStatus = {source:PolicySource;state:"READY"|"ERROR";count:number};
export type PolicySnapshot = { publications:PolicyPublication[];fetchedAt:number;feeds:PolicyFeedStatus[] };

export const POLICY_FEEDS = [
  {source:"FED_MONETARY",feedUrl:"https://www.federalreserve.gov/feeds/press_monetary.xml",
    publisherHost:"www.federalreserve.gov",category:"monetary_policy",
    city:"Washington, D.C.",lat:38.8951,lon:-77.0364},
  {source:"EU_SANCTIONS_GUIDANCE",feedUrl:"https://finance.ec.europa.eu/node/1296/rss_en",
    publisherHost:"finance.ec.europa.eu",category:"sanctions_guidance",
    city:"Brussels",lat:50.8503,lon:4.3517},
] as const;
const MAX_AGE=45*86400000;
const MAX_ENTRIES=28;
function readTag(xml:string,tag:string):string{
  const pattern = new RegExp("<"+tag+"(?:\\s[^>]*)?>([\\s\\S]*?)<\\/"+tag+">","i");
  const match=xml.match(pattern);
  return match?.[1]??"";
}
function decodeEntities(value:string):string{
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1")
    .replace(/&(?:amp|lt|gt|quot|apos|nbsp|#(\d+)|#x([0-9a-f]+));/gi,(token,dec:string|undefined,hex:string|undefined)=>{
      if(dec||hex){const cp=parseInt((dec??hex) as string,hex?16:10);return Number.isFinite(cp)&&cp>0&&cp<=0x10ffff?String.fromCodePoint(cp):"";}
      return ({"&amp;":"&","&lt;":"<","&gt;":">","&quot;":'"',"&apos;":"'","&nbsp;":" "})[token.toLowerCase()]??"";
    }).replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim();
}
export function normalizePolicyRss(xml:string,source:PolicySource,now:number):PolicyPublication[]{
  const cfg=POLICY_FEEDS.find(x=>x.source===source);
  if(!cfg||typeof xml!=="string"||xml.length>450000)return [];
  const items=[...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)].slice(0,100);
  const output:PolicyPublication[]=[];
  for(const match of items){
    const raw=match[1]??"";
    const title=decodeEntities(readTag(raw,"title")).slice(0,210);
    const link=decodeEntities(readTag(raw,"link")).trim();
    const date=readTag(raw,"pubDate")||readTag(raw,"dc:date");
    const publishedAt=Date.parse(decodeEntities(date));
    if(!title||!link||!Number.isFinite(publishedAt)||publishedAt>now+300000||now-publishedAt>MAX_AGE)continue;
    let safeUrl="";
    try {
      const u=new URL(link);
      if(u.protocol!=="https:"||u.hostname!==cfg.publisherHost)continue;
      safeUrl=u.toString();
    }catch{continue;}
    output.push({
      id:source+":"+encodeURIComponent(safeUrl).slice(0,400),
      title,publishedAt,sourceUrl:safeUrl,source,
      category:cfg.category,
      publisherCity:cfg.city,publisherLat:cfg.lat,publisherLon:cfg.lon,
    });
  }
  return output.sort((a,b)=>b.publishedAt-a.publishedAt).slice(0,MAX_ENTRIES);
}
export type PolicyMarketReaction =
  | {status:"OBSERVED";symbol:"BTCUSDT";windowMinutes:60;startPrice:number;endPrice:number;changePct:number;
      startObservedAt:number;endObservedAt:number;venue:"Binance spot";basis:"publishedAt"}
  | {status:"NOT_MEASURED";reason:string};

/** Two actual one-minute candle closes, 60 minutes apart. This is an
 * observed POST-PUBLICATION price movement, NOT an event causal effect.
 * Refuse missing, stale, nonfinite, incomplete or out-of-window quotes. */
export function measureBtcAfterPublication(
  publishedAt:number,rows:unknown,now:number,
):PolicyMarketReaction {
  if(!Number.isFinite(publishedAt)||publishedAt<now-30*86400000||now-publishedAt<65*60000){
    return {status:"NOT_MEASURED",reason:"Outside the measurable historical window"};
  }
  if(!Array.isArray(rows))return {status:"NOT_MEASURED",reason:"No verified historical quote series"};
  const candles=rows.map(row=>{
    if(!Array.isArray(row))return null;
    const time=Number(row[0]),price=Number(row[4]);
    if(!Number.isFinite(time)||!Number.isFinite(price)||price<=0)return null;
    return {time,price};
  }).filter((v):v is {time:number;price:number}=>v!==null).sort((a,b)=>a.time-b.time);
  const start=candles.find(x=>x.time>=publishedAt&&x.time<=publishedAt+4*60000);
  const end=candles.find(x=>x.time>=publishedAt+60*60000&&x.time<=publishedAt+64*60000);
  if(!start||!end)return {status:"NOT_MEASURED",reason:"Required synchronized candles unavailable"};
  const changePct=(end.price/start.price-1)*100;
  if(!Number.isFinite(changePct)||Math.abs(changePct)>50)return {status:"NOT_MEASURED",reason:"Implausible price-window change"};
  return {status:"OBSERVED",symbol:"BTCUSDT",windowMinutes:60,startPrice:start.price,endPrice:end.price,
    changePct,startObservedAt:start.time,endObservedAt:end.time,venue:"Binance spot",basis:"publishedAt"};
}
