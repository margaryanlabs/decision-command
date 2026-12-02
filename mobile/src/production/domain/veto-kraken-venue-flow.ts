/**
 * Kraken Spot WS v2 public L2 + trade adapter, independent from Hyperliquid.
 * The CRC32 covers the first ten asks followed by the first ten bids, using
 * the exact decimal representation received from the venue.
 * https://docs.kraken.com/api/docs/guides/spot-ws-book-v2
 */
import type { VetoVenueFeed, VetoVenueEvent } from "./veto-multivenue-flow.ts";
import type { VetoLiveTrade, VetoLiveBook, VetoLiveLevel } from "./veto-live-market.ts";

type Level = { price:number; size:number; px:string; qty:string };
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const qty=(v:unknown,allowZero=false):number|null=>{
  if(typeof v!=="number"&&typeof v!=="string")return null;
  if(typeof v==="string"&&!/^(?:0|[1-9][0-9]*)(?:\.[0-9]+)?$/.test(v))return null;
  const n=Number(v);
  return Number.isFinite(n)&&(allowZero?n>=0:n>0)?n:null;
};
const iso=(v:unknown,now:number):number|null=>{
  if(typeof v!=="string"||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(v))return null;
  const n=Date.parse(v);
  return Number.isSafeInteger(n)&&n>=now-45_000&&n<=now+5_000?n:null;
};
const asDecimal=(v:unknown):string|null=>
  typeof v==="string"&&/^(?:0|[1-9][0-9]*)(?:\.[0-9]+)?$/.test(v)?v:null;
const normalized=(v:string):string=>v.replace(".","").replace(/^0+/,"")||"0";

export function krakenCrc32(value:string):number {
  let checksum=0xffffffff;
  for(let i=0;i<value.length;i++){
    checksum^=value.charCodeAt(i);
    for(let j=0;j<8;j++)checksum=(checksum>>>1)^((checksum&1)?0xedb88320:0);
  }
  return (checksum^0xffffffff)>>>0;
}
export function krakenBookChecksum(
  asks:readonly Pick<Level,"px"|"qty">[],
  bids:readonly Pick<Level,"px"|"qty">[],
):number {
  const text=[...asks.slice(0,10),...bids.slice(0,10)]
    .map(row=>normalized(row.px)+normalized(row.qty)).join("");
  return krakenCrc32(text);
}

/** Preserve JSON numeric token spelling for price and qty, including trailing zeros.
 * Only transformations of a Kraken market-data frame should use this helper.
 * Original raw feed bytes are not sent to clients or retained.
 */
export function parseKrakenPrecisionFrame(raw:string):unknown {
  if(raw["length"]>800_000)throw Error("KRAKEN_FRAME_TOO_LARGE");
  // Kraken book messages contain numeric price/qty tokens. Keep their textual
  // precision for the exchange checksum rather than relying on JS Number.
  // A single JSON serialization of book payloads is bounded by the socket cap.
  const exact=raw["replace"](/("(?:price|qty)"\s*:\s*)(-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)(?=\s*[,}])/g,
    (_all,prefix:string,numeric:string)=>prefix+JSON.stringify(numeric));
  return JSON.parse(exact) as unknown;
}
export function createKrakenVenueReducer(feed:VetoVenueFeed) {
  let bids=new Map<number,Level>(),asks=new Map<number,Level>();
  let ready=false;
  const reset=()=>{bids=new Map();asks=new Map();ready=false;};
  const parseLevels=(v:unknown):Level[]|null=>{
    if(!Array.isArray(v)||v.length>100)return null;
    const output:Level[]=[];
    for(const item of v){
      if(!obj(item))return null;
      const px=asDecimal(item["price"]),quantity=asDecimal(item["qty"]);
      if(px===null||quantity===null)return null;
      const price=qty(px),size=qty(quantity,true);
      if(price===null||size===null||!Number.isFinite(price*size))return null;
      output.push({price,size,px,qty:quantity});
    }
    return output;
  };
  const sorted=(map:Map<number,Level>,desc:boolean)=>
    [...map.values()].sort((a,b)=>desc?b.price-a.price:a.price-b.price);
  const apply=(map:Map<number,Level>,update:Level[])=>{
    for(const level of update){
      if(level.size===0)map.delete(level.price);
      else map.set(level.price,level);
    }
  };
  const keepDepth=(map:Map<number,Level>,desc:boolean)=>{
    for(const level of sorted(map,desc).slice(25))map.delete(level.price);
  };
  const makeBook=(now:number):VetoLiveBook|null=>{
    const format=(levels:Level[]):VetoLiveLevel[]=>
      levels.slice(0,25).map(level=>({price:level.price,size:level.size,quoteNotional:level.price*level.size}));
    const b=format(sorted(bids,true)),a=format(sorted(asks,false));
    if(!b.length||!a.length||b[0]!.price>=a[0]!.price)return null;
    return {symbol:feed.symbol,observedAt:now,bids:b,asks:a};
  };
  function push(raw:unknown,now:number):VetoVenueEvent|null {
    if(!obj(raw)||!Array.isArray(raw["data"])||raw["data"].length<1||raw["data"].length>200)return null;
    const data=raw["data"][0];
    if(!obj(data)||data["symbol"]!==feed.exchangeSymbol)return null;
    if(raw["channel"]==="trade"){
      if(!Array.isArray(raw["data"]))return null;
      const trades:VetoLiveTrade[]=[];
      for(const item of raw["data"]){
        if(!obj(item)||item["symbol"]!==feed.exchangeSymbol)continue;
        const price=qty(item["price"]),size=qty(item["qty"]),time=iso(item["timestamp"],now);
        const id=(typeof item["trade_id"]==="number"||typeof item["trade_id"]==="string")?
          String(item["trade_id"]):"";
        const side=item["side"]==="buy"?"B":item["side"]==="sell"?"A":null;
        if(!price||!size||time===null||!side||!/^[0-9a-zA-Z_.:-]{1,128}$/.test(id))continue;
        trades.push({id:feed.symbol+":"+id,symbol:feed.symbol,price,size,time,side,quoteNotional:price*size});
      }
      return trades.length?{kind:"trades",trades}:null;
    }
    if(raw["channel"]!=="book"||raw["data"].length!==1)return null;
    const stamp=iso(data["timestamp"],now);
    const b=parseLevels(data["bids"]),a=parseLevels(data["asks"]);
    const expected=data["checksum"];
    if(stamp===null||!b||!a||typeof expected!=="number"||
      !Number.isSafeInteger(expected)||expected<0||expected>0xffffffff){
      reset();return {kind:"gap",reason:"SCHEMA_ERROR"};
    }
    const isSnapshot=raw["type"]==="snapshot";
    if(!isSnapshot&&(!ready||raw["type"]!=="update")){
      reset();return {kind:"gap",reason:"SEQUENCE_GAP"};
    }
    if(isSnapshot)reset();
    // Multiple changes at the same level must be applied in feed order.
    apply(bids,b);apply(asks,a);
    keepDepth(bids,true);keepDepth(asks,false);
    const got=krakenBookChecksum(sorted(asks,false),sorted(bids,true));
    if(got!==expected){
      reset();return {kind:"gap",reason:"CHECKSUM_MISMATCH"};
    }
    const book=makeBook(stamp);
    if(!book){reset();return {kind:"gap",reason:"INVALID_BOOK"};}
    ready=true;
    return {kind:"book",book,quality:feed.quality};
  }
  return {push,reset};
}
