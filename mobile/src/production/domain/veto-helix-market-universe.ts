/**
 * HELIX public instrument universe — normalized exchange metadata.
 * This is a read-only DISCOVERY catalogue. Exchange listing != owner eligibility,
 * automation strategy release, key trading scope, a funding approval or executable
 * order permission. All numbers are decimal strings, never JS floats for orders.
 */
export type HelixVenue = "binance" | "bybit" | "okx";
export type HelixSegment = "spot" | "usd_m" | "coin_m";
export type HelixInstrument = {
  venue: HelixVenue;
  segment: HelixSegment;
  symbol: string;
  base: string;
  quote: string;
  settlement: string | null;
  contractType: string;
  quantityUnit: "BASE" | "CONTRACTS";
  contractSize: string | null;
  priceTick: string | null;
  quantityStep: string | null;
  minQuantity: string | null;
  minNotional: string | null;
  /** Exchange listed instruments are NOT a HELIX order authorization. */
  liveExecutionGrant: false;
};

type Obj = Record<string,unknown>;
const asObj=(v:unknown):Obj|null=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Obj:null;
const list=(v:unknown):unknown[]=>Array.isArray(v)?v:[];
const text=(v:unknown):string=>typeof v==="string"?v.trim():"";
const code=(v:unknown):string=>/^[A-Z0-9][A-Z0-9._-]{0,45}$/.test(text(v))?text(v):"";
const positive=(v:unknown):string|null=>{
  // Binance COIN-M contractSize may be a number; preserve the original exact
  // decimal notation for metadata. Financial execution remains string-only.
  const value=typeof v==="number"&&Number.isSafeInteger(v)&&v>0?String(v):text(v);
  if(!/^(?:0|[1-9][0-9]{0,18})(?:\.[0-9]{1,18})?$/.test(value)||!/[1-9]/.test(value))return null;
  return value;
};
const optional=(v:unknown):string|null=>positive(v);
const filters=(row:Obj,k:string):Obj|null=>
  list(row["filters"]).map(asObj).find(f=>f?.["filterType"]===k)??null;
const take=(venue:HelixVenue,segment:HelixSegment,fields:{
  symbol:unknown;base:unknown;quote:unknown;settlement?:unknown;type?:unknown;
  quantityUnit?:"BASE"|"CONTRACTS";contractSize?:unknown;
  priceTick?:unknown;quantityStep?:unknown;minQuantity?:unknown;minNotional?:unknown;
}):HelixInstrument|null=>{
  const symbol=code(fields.symbol),base=code(fields.base),quote=code(fields.quote);
  if(!symbol||!base||!quote)return null;
  const settle=code(fields.settlement);
  const type=text(fields.type).slice(0,40)||"SPOT";
  if(segment==="spot"&&type!=="SPOT")return null;
  if(segment==="usd_m"&&settle!=="USDT"&&settle!=="USDC")return null;
  if(segment==="coin_m"&&settle!==base)return null;
  return {venue,segment,symbol,base,quote,settlement:segment==="spot"?null:settle,
    contractType:type,quantityUnit:fields.quantityUnit??"BASE",
    contractSize:optional(fields.contractSize),priceTick:optional(fields.priceTick),
    quantityStep:optional(fields.quantityStep),minQuantity:optional(fields.minQuantity),
    minNotional:optional(fields.minNotional),liveExecutionGrant:false};
};

/** Normalizes official public exchange metadata. No credentials or network used. */
export function parseHelixInstruments(venue:HelixVenue,segment:HelixSegment,
  raw:unknown):HelixInstrument[]{
  let rows:unknown[]=[];
  if(venue==="binance")rows=list(asObj(raw)?.["symbols"]);
  else if(venue==="bybit"){
    const envelope=asObj(raw);
    if(envelope?.["retCode"]!==0)return [];
    rows=list(asObj(envelope["result"])?.["list"]);
  }else if(venue==="okx"){
    const envelope=asObj(raw);
    if(envelope?.["code"]!=="0")return [];
    rows=list(envelope["data"]);
  }
  const found:HelixInstrument[]=[];
  const seen=new Set<string>();
  for(const rowUnknown of rows){
    const r=asObj(rowUnknown);
    if(!r)continue;
    let entry:HelixInstrument|null=null;
    if(venue==="binance"){
      if(segment==="spot"){
        if(r["status"]!=="TRADING"||r["isSpotTradingAllowed"]===false)continue;
      }else if(segment==="usd_m"){
        if(r["status"]!=="TRADING"||!["PERPETUAL","CURRENT_QUARTER","NEXT_QUARTER"].includes(text(r["contractType"])))continue;
      }else if(r["contractStatus"]!=="TRADING"||
        !["PERPETUAL","CURRENT_QUARTER","NEXT_QUARTER"].includes(text(r["contractType"])))continue;
      const lot=filters(r,"LOT_SIZE"),price=filters(r,"PRICE_FILTER");
      const notional=filters(r,"MIN_NOTIONAL")??filters(r,"NOTIONAL");
      entry=take(venue,segment,{symbol:r["symbol"],base:r["baseAsset"],
        quote:r["quoteAsset"],settlement:r["marginAsset"]??r["settleAsset"],
        type:segment==="spot"?"SPOT":r["contractType"],
        quantityUnit:segment==="coin_m"?"CONTRACTS":"BASE",
        contractSize:r["contractSize"],priceTick:price?.["tickSize"],
        quantityStep:lot?.["stepSize"],minQuantity:lot?.["minQty"],
        minNotional:notional?.["notional"]??notional?.["minNotional"]});
    }else if(venue==="bybit"){
      if(r["status"]!=="Trading")continue;
      const marketType=text(r["contractType"]);
      if(segment==="spot"&&marketType&&marketType!=="Spot")continue;
      if(segment==="usd_m"&&!["LinearPerpetual","LinearFutures"].includes(marketType))continue;
      if(segment==="coin_m"&&!["InversePerpetual","InverseFutures"].includes(marketType))continue;
      const lot=asObj(r["lotSizeFilter"]),price=asObj(r["priceFilter"]);
      entry=take(venue,segment,{symbol:r["symbol"],base:r["baseCoin"],
        quote:r["quoteCoin"],settlement:r["settleCoin"],type:segment==="spot"?"SPOT":marketType,
        quantityUnit:segment==="coin_m"?"CONTRACTS":"BASE",
        contractSize:r["contractSize"],priceTick:price?.["tickSize"],
        quantityStep:lot?.["qtyStep"]??lot?.["basePrecision"],
        minQuantity:lot?.["minOrderQty"],
        minNotional:lot?.["minNotionalValue"]??lot?.["minOrderAmt"]});
    }else{
      if(r["state"]!=="live")continue;
      const type=text(r["instType"]),category=text(r["ctType"]);
      if(segment==="spot"&&type!=="SPOT")continue;
      if(segment==="usd_m"&&(type!=="SWAP"||category!=="linear"))continue;
      if(segment==="coin_m"&&(type!=="SWAP"||category!=="inverse"))continue;
      // OKX SWAP ctValCcy is the contract *value* currency, sometimes USD
      // for inverse BTC-USD contracts; it is NOT necessarily the base token.
      // Venue symbol parts provide the instrument's actual base/quote.
      const instCode=code(r["instId"]);
      const pieces=instCode.split("-");
      entry=take(venue,segment,{symbol:instCode,base:r["baseCcy"]||pieces[0],
        quote:r["quoteCcy"]||pieces[1],
        settlement:r["settleCcy"],type:segment==="spot"?"SPOT":category.toUpperCase()+"_SWAP",
        quantityUnit:segment==="spot"?"BASE":"CONTRACTS",
        contractSize:r["ctVal"],priceTick:r["tickSz"],quantityStep:r["lotSz"],
        minQuantity:r["minSz"],minNotional:null});
    }
    if(entry&&!seen.has(entry.symbol)){seen.add(entry.symbol);found.push(entry);}
  }
  return found.sort((a,b)=>a.symbol.localeCompare(b.symbol,"en"));
}

export function searchHelixInstruments(rows:readonly HelixInstrument[],q:string,limit:number){
  const search=q.trim().toUpperCase();
  return rows.filter(x=>!search||x.symbol.includes(search)||x.base.includes(search)||
    x.quote.includes(search)).slice(0,limit);
}
/** Binance publishes Retry-After as whole seconds for Spot rate limits and IP bans. */
export function binanceSpotRetrySeconds(status:number, header:string|null):number|null{
  if(status!==418&&status!==429)return null;
  const seconds=header!==null&&/^\d{1,6}$/.test(header)?Number(header):0;
  return seconds>0?seconds:status===418?120:60;
}
