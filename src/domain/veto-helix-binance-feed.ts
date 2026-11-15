/**
 * HELIX / BINANCE USDⓈ-M PUBLIC MARKET SNAPSHOT (server-only research source).
 * GET public klines, depth & observed funding-rate proxy; no credentials,
 * orders, account connection, implied funding settlement or LIVE permission.
 * All four responses must be contemporaneous and independently validated.
 * Can return a research frame; cannot attest real order book executability.
 */
import type {HelixCandle,HelixFrame} from "./veto-helix-research.ts";
import type {HelixPaperQuote} from "./veto-helix-paper-simulator.ts";

type Symbol="BTC"|"ETH"|"SOL";
type FetchLike=(input:string,init?:RequestInit)=>Promise<Response>;
type Captured={
  raw:unknown;at:number;httpDate:string|null;ageHeader:string|null;
};
export type HelixBinanceSnapshot={
  frame:HelixFrame;
  quote:HelixPaperQuote;
  reference:"BINANCE_USDM_PUBLIC";
  rateKind:"PUBLISHED_LAST_FUNDING_RATE_PROXY";
  feesKind:"HYPOTHETICAL_RESEARCH_ASSUMPTION";
  receipt:{
    dailyClosed:number;hourlyClosed:number;depthUpdateId:number;
    depthExchangeTime:number;premiumExchangeTime:number;
    capturedAt:number;
  };
};
const BASE="https://fapi.binance.com";
const DAY=86_400_000,H4=14_400_000;
const pos=(x:unknown)=>{if(typeof x!=="string"&&typeof x!=="number")return null;
  const n=Number(x);return Number.isFinite(n)&&n>0?n:null;};
const finite=(x:unknown)=>{if(typeof x!=="string"&&typeof x!=="number")return null;
  const n=Number(x);return Number.isFinite(n)?n:null;};
const ms=(x:unknown)=>Number.isSafeInteger(x)&&Number(x)>0?Number(x):null;
const record=(x:unknown):x is Record<string,unknown>=>!!x&&
  typeof x==="object"&&!Array.isArray(x);
export class HelixFeedError extends Error{
  readonly code:string;
  constructor(code:string){super(code);this.name="HelixFeedError";this.code=code;}
}
async function read(url:string,clock:()=>number,fetcher:FetchLike):Promise<Captured>{
  let response:Response;
  try{
    response=await fetcher(BASE+url,{
      method:"GET",headers:{"Accept":"application/json","Cache-Control":"no-cache"},
      cache:"no-store",signal:AbortSignal.timeout(6500),
    });
  }catch{throw new HelixFeedError("PUBLIC_SOURCE_NETWORK_UNAVAILABLE");}
  if(!response.ok)throw new HelixFeedError("PUBLIC_SOURCE_HTTP_"+response.status);
  const headerAge=response.headers.get("age");
  if(headerAge!==null){
    const seconds=Number(headerAge);
    if(!Number.isFinite(seconds)||seconds<0||seconds>10)
      throw new HelixFeedError("UNTRUSTED_CACHED_RESPONSE");
  }
  let raw:unknown;
  try{raw=await response.json();}catch{throw new HelixFeedError("INVALID_PUBLIC_SOURCE_JSON");}
  return {raw,at:clock(),httpDate:response.headers.get("date"),ageHeader:headerAge};
}
function candles(response:Captured,period:number,asOf:number):HelixCandle[]{
  if(!Array.isArray(response.raw)||response.raw.length>220||response.raw.length<61)
    throw new HelixFeedError("PUBLIC_CANDLE_SHAPE_INVALID");
  const completed:HelixCandle[]=[];
  for(const item of response.raw){
    if(!Array.isArray(item)||item.length<7)throw new HelixFeedError("PUBLIC_CANDLE_ROW_INVALID");
    const t=ms(item[0]),o=pos(item[1]),h=pos(item[2]),l=pos(item[3]),
      c=pos(item[4]),v=finite(item[5]),end=ms(item[6]);
    if(t===null||o===null||h===null||l===null||c===null||v===null||
      end===null||t%period!==0||end!==t+period-1||v<0||
      h<Math.max(o,c,l)||l>Math.min(o,c))
      throw new HelixFeedError("PUBLIC_CANDLE_INTEGRITY_INVALID");
    // Binance returns a still-forming last candle; NEVER include it in indicators.
    if(end+1>asOf-1500)continue;
    const prev=completed.at(-1);
    if(prev&&t!==prev.openTime+period)
      throw new HelixFeedError("PUBLIC_CANDLE_GAP_OR_OUT_OF_ORDER");
    completed.push({openTime:t,open:o,high:h,low:l,close:c,volume:v});
  }
  if(completed.length<(period===DAY?201:60))
    throw new HelixFeedError("INSUFFICIENT_PUBLIC_CANDLE_HISTORY");
  return completed;
}
function depthLevels(data:unknown,reverse:boolean):{first:number;notional:number}{
  if(!Array.isArray(data)||data.length<5||data.length>100)
    throw new HelixFeedError("PUBLIC_BOOK_LEVELS_INVALID");
  let first=0,notional=0,previous=reverse?Number.POSITIVE_INFINITY:0;
  for(const [i,row] of data.entries()){
    if(!Array.isArray(row)||row.length<2)throw new HelixFeedError("PUBLIC_BOOK_LEVEL_INVALID");
    const price=pos(row[0]),qty=pos(row[1]);
    if(price===null||qty===null||
       (i>0&&(reverse?price>=previous:price<=previous)))
      throw new HelixFeedError("PUBLIC_BOOK_ORDER_INVALID");
    if(i===0)first=price;
    previous=price;
    if(i<20)notional+=price*qty;
  }
  if(!Number.isFinite(notional)||notional<=0)throw new HelixFeedError("PUBLIC_BOOK_DEPTH_INVALID");
  return {first,notional};
}
export async function captureBinanceHelixSnapshot(
  symbol:Symbol,equityUsd:number,clock:()=>number=()=>Date.now(),
  fetcher:FetchLike=fetch,
):Promise<HelixBinanceSnapshot>{
  if(!["BTC","ETH","SOL"].includes(symbol)||!Number.isFinite(equityUsd)||equityUsd<100)
    throw new HelixFeedError("INVALID_CAPTURE_REQUEST");
  const s=symbol+"USDT",now=clock();
  if(!Number.isSafeInteger(now)||now<=0)throw new HelixFeedError("INVALID_SOURCE_CLOCK");
  const [d,h,b,p]=await Promise.all([
    read("/fapi/v1/klines?symbol="+s+"&interval=1d&limit=205",clock,fetcher),
    read("/fapi/v1/klines?symbol="+s+"&interval=4h&limit=75",clock,fetcher),
    read("/fapi/v1/depth?symbol="+s+"&limit=20",clock,fetcher),
    read("/fapi/v1/premiumIndex?symbol="+s,clock,fetcher),
  ]);
  const asOf=clock();
  if(!Number.isSafeInteger(asOf)||asOf<now||asOf-now>18_000||
      [d,h,b,p].some(x=>x.at>asOf||asOf-x.at>18_000))
    throw new HelixFeedError("PUBLIC_SOURCE_COLLECTION_TOO_SLOW");
  const daily=candles(d,DAY,asOf),fourHour=candles(h,H4,asOf);
  if(!record(b.raw)||!record(p.raw))throw new HelixFeedError("PUBLIC_SOURCE_OBJECT_INVALID");
  const updateId=ms(b.raw["lastUpdateId"]),tx=ms(b.raw["T"]),evt=ms(b.raw["E"]);
  const premiumTime=ms(p.raw["time"]),mark=pos(p.raw["markPrice"]);
  const publishedRate=finite(p.raw["lastFundingRate"]);
  if(updateId===null||tx===null||evt===null||premiumTime===null||
    mark===null||publishedRate===null||p.raw["symbol"]!==s||
    tx>evt||evt>asOf+500||tx>asOf+500||asOf-tx>20_000||
    premiumTime>asOf+500||asOf-premiumTime>30_000||
    Math.abs(publishedRate)>0.02)
    throw new HelixFeedError("UNTRUSTED_EXCHANGE_DEPTH_OR_FUNDING_CLOCK");
  const bid=depthLevels(b.raw["bids"],true),ask=depthLevels(b.raw["asks"],false);
  if(bid.first>=ask.first||Math.abs((bid.first+ask.first)/2/mark-1)>.02)
    throw new HelixFeedError("PUBLIC_MARK_AND_BOOK_DIVERGED");
  const quote:HelixPaperQuote={at:asOf,sourceAt:tx,bid:bid.first,ask:ask.first,
    bidDepthUsd:bid.notional,askDepthUsd:ask.notional};
  const frame:HelixFrame={symbol,instrument:"PERPETUAL",
    observedAt:tx,asOf,daily,fourHour,
    book:{observedAt:tx,bid:bid.first,ask:ask.first,
      depthUsd:bid.notional+ask.notional},
    costs:{feeBpsPerSide:7,adverseSlippageBpsPerSide:3,
      fundingStressProxyBps:publishedRate*10_000},
    equityUsd};
  return {frame,quote,reference:"BINANCE_USDM_PUBLIC",
    rateKind:"PUBLISHED_LAST_FUNDING_RATE_PROXY",
    feesKind:"HYPOTHETICAL_RESEARCH_ASSUMPTION",
    receipt:{dailyClosed:daily.length,hourlyClosed:fourHour.length,
      depthUpdateId:updateId,depthExchangeTime:tx,premiumExchangeTime:premiumTime,
      capturedAt:asOf}};
}
