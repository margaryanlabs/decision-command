import { marketTimeframes, parseTelegramCandles, telegramMarkets, type TelegramChart, type TelegramQuote, type TelegramTimeframe } from "../../domain/veto-telegram-markets";
import { object } from "./protocol";

const base="https://api.geckoterminal.com/api/v2/networks/ton/pools/";
const windows:Record<TelegramTimeframe,readonly [string,number]>={"5m":["minute",5],"15m":["minute",15],"1h":["hour",1],"4h":["hour",4],"1d":["day",1]};
type Sample=Omit<TelegramChart,"stale">|{observedAt:number;quotes:Omit<TelegramQuote,"stale">[]};
const cached=new Map<string,Sample>();
const pending=new Map<string,Promise<Sample>>();
const retry=new Map<string,number>();
const calls:number[]=[];
let cooldown=0;
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":status===200?"public,max-age=20":"no-store","X-Content-Type-Options":"nosniff"}});

async function read(path:string){
  const now=Date.now();
  while(calls.length&&calls[0]!<=now-60_000)calls.shift();
  if(calls.length>=8||now<cooldown)throw Error("PROVIDER_THROTTLED");
  calls.push(now);
  const r=await fetch(base+path,{headers:{Accept:"application/json;version=20230203"},redirect:"error",signal:AbortSignal.timeout(7500)});
  if(r.status===429){
    const advertised=Number(r.headers.get("retry-after")??60);
    cooldown=Date.now()+Math.max(60,Math.min(180,Number.isFinite(advertised)?advertised:60))*1000;
    console.warn("[veto-telegram] Market source rate limited");
  }
  if(!r.ok)throw Error("PROVIDER_UNAVAILABLE");
  return object(await r.json());
}
async function observation<T extends Sample>(key:string,load:()=>Promise<T>){
  const previous=cached.get(key) as T|undefined;
  const now=Date.now();
  if(previous&&now-previous.observedAt<60_000)return {...previous,stale:false};
  if((retry.get(key)??0)>now)return previous&&now-previous.observedAt<21_600_000?{...previous,stale:true}:null;
  if(!pending.has(key))pending.set(key,load().then(next=>{
    if(previous&&"rows" in previous&&"rows" in next&&(next.rows.at(-1)?.closeTime??0)<(previous.rows.at(-1)?.closeTime??0))
      throw Error("REGRESSED_OHLCV");
    cached.set(key,next);
    return next;
  }).catch(error=>{retry.set(key,Date.now()+20_000);throw error;}).finally(()=>{pending.delete(key);}));
  try{return {...await pending.get(key) as T,stale:false};}
  catch{return previous&&now-previous.observedAt<21_600_000?{...previous,stale:true}:null;}
}
const relation=(row:Record<string,unknown>,name:string)=>object(object(object(row["relationships"])[name])["data"])["id"];
const decimal=(v:unknown)=>typeof v==="string"&&v.trim()?Number(v):NaN;
async function quotes(){
  const result=await observation("quotes",async()=>{
    const observedAt=Date.now();
    const payload=(await read("multi/"+telegramMarkets.map(m=>m.pool).join(",")))["data"];
    if(!Array.isArray(payload)||payload.length>telegramMarkets.length)throw Error("INVALID_QUOTES");
    const quotes=payload.flatMap(raw=>{
      const data=object(raw);
      const attr=object(data["attributes"]);
      const m=telegramMarkets.find(item=>attr["address"]===item.pool&&relation(data,"base_token")==="ton_"+item.token);
      const price=decimal(attr["base_token_price_usd"]);
      const change=decimal(object(attr["price_change_percentage"])["h24"]);
      if(!m||!Number.isFinite(price)||price<=0)return [];
      return [{id:m.id,price,change24h:Number.isFinite(change)?change:null,observedAt}];
    });
    if(!quotes.length)throw Error("INVALID_QUOTES");
    return {observedAt,quotes};
  });
  return result?.quotes.map(row=>({...row,stale:result.stale}))??[];
}
export async function telegramMarketResponse(request:Request){
  const search=new URL(request.url).searchParams;
  if(search.get("view")==="quotes")return reply({quotes:await quotes()});
  const item=telegramMarkets.find(m=>m.id===search.get("instrument"));
  const interval=marketTimeframes.find(i=>i===search.get("interval"));
  if(!item||!interval)return reply({code:"INVALID_MARKET"},400);
  const [unit,aggregate]=windows[interval];
  const chart=await observation(item.id+":"+interval,async()=>{
    const observedAt=Date.now();
    const payload=await read(item.pool+"/ohlcv/"+unit+"?"+new URLSearchParams({aggregate:String(aggregate),limit:"140",currency:"usd",token:"base",include_empty_intervals:"false"}));
    const asset=object(object(payload["meta"])["base"]);
    if(asset["address"]!==item.token)throw Error("INVALID_MARKET_IDENTITY");
    const parsed=parseTelegramCandles(object(object(payload["data"])["attributes"])["ohlcv_list"],interval,observedAt);
    if(parsed.rows.length<2)throw Error("OHLCV_UNAVAILABLE");
    return {id:item.id,interval,observedAt,...parsed};
  });
  return chart?reply(chart):Response.json({code:"MARKET_UNAVAILABLE"},{status:503,headers:{
    "Cache-Control":"no-store","Retry-After":String(Math.max(20,Math.ceil((cooldown-Date.now())/1000))),
  }});
}
