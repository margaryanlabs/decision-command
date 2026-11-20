import "@tanstack/react-start/server-only";
import {parsePerpetualDecimal,formatPerpetualDecimal,PERPETUAL_DECIMAL_SCALE,
  type PerpetualBase,type PerpetualMarket,type PerpetualVenue,
} from "../domain/veto-charts-perpetual-risk.ts";
import {signBinance,signBybit,signOkx,type ExchangeCredentials} from "./veto-charts-spot-venues.server.ts";

type Fetcher = typeof fetch;
type Json = Record<string, unknown>;
const object = (value: unknown): Json => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("VENUE_SCHEMA");
  return value as Json;
};
const array = (value: unknown) => {
  if (!Array.isArray(value)) throw Error("VENUE_SCHEMA");
  return value as unknown[];
};
const one = (rows: unknown, key: string, value: string) => {
  const matches = array(rows).map(object).filter(row => row[key] === value);
  if (matches.length !== 1) throw Error("VENUE_INSTRUMENT_UNVERIFIED");
  return object(matches[0]);
};
const decimal = (value: unknown, signed = false) => {
  const number = parsePerpetualDecimal(value);
  if (typeof value !== "string" || number === null || (!signed && number <= 0n))
    throw Error("VENUE_DECIMAL_UNVERIFIED");
  return value;
};
const time = (value: unknown, startedAt: number) => {
  const ms = typeof value === "string" && /^\d{13}$/.test(value) ? Number(value) : value;
  if (typeof ms !== "number" || !Number.isSafeInteger(ms) || ms > Date.now())
    throw Error("VENUE_CLOCK_UNVERIFIED");
  return Math.min(ms, startedAt);
};

function fundingSchedule(next:unknown,interval:unknown,at:number){
  const due=typeof next==="string"&&/^\d{13}$/.test(next)?Number(next):next;
  return {
    ...(typeof due==="number"&&Number.isSafeInteger(due)&&due>=at&&due-at<=86_400_000?{nextFundingAt:due}:{}),
    ...(typeof interval==="number"&&Number.isInteger(interval)&&interval>=1&&interval<=1440
      ?{fundingIntervalMinutes:interval}:{}),
  };
}

async function readMarketJson(fetcher: Fetcher, url: string, body?: unknown, headers?: HeadersInit, method?:"POST"|"DELETE"): Promise<unknown> {
  const response = await fetcher(url, {
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(6_000),
    ...(headers ? {headers} : {}),
    ...(method ? {method} : {}),
    ...(body ? {method:"POST",headers:{...headers,"Content-Type":"application/json"},body:JSON.stringify(body)} : {}),
  });
  if (!response.ok || !response.body) throw Error("VENUE_UNAVAILABLE");
  const maxBytes = 2_000_000;
  if (Number(response.headers.get("content-length")) > maxBytes) throw Error("VENUE_OVERSIZE");
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", {fatal:true});
  let text = "", bytes = 0;
  try {
    for (;;) {
      const {done,value} = await reader.read();
      if (done) break;
      bytes += value.length;
      if (bytes > maxBytes) throw Error("VENUE_OVERSIZE");
      text += decoder.decode(value, {stream:true});
    }
    return JSON.parse(text + decoder.decode()) as unknown;
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

// Coalesce the large Binance exchangeInfo request across symbols. A quote and
// funding observation are still fetched on demand and never served from that cache.
let binanceRules: {expiresAt: number; promise: Promise<unknown>} | undefined;
function readBinanceRules(fetcher: Fetcher) {
  const url = "https://fapi.binance.com/fapi/v1/exchangeInfo";
  if (fetcher !== fetch) return readMarketJson(fetcher,url);
  if (binanceRules && binanceRules.expiresAt > Date.now()) return binanceRules.promise;
  const entry = {expiresAt:Date.now()+60_000,promise:readMarketJson(fetcher,url)};
  binanceRules = entry;
  void entry.promise.catch(() => { if (binanceRules === entry) binanceRules = undefined; });
  return entry.promise;
}

async function binance(base: PerpetualBase, at: number, fetcher: Fetcher): Promise<PerpetualMarket> {
  const instrument = base + "USDT";
  const [info, premium] = await Promise.all([
    readBinanceRules(fetcher),
    readMarketJson(fetcher,"https://fapi.binance.com/fapi/v1/premiumIndex?symbol="+instrument),
  ]);
  const contract = one(object(info)["symbols"],"symbol",instrument);
  const quote = object(premium);
  if (contract["status"] !== "TRADING" || contract["contractType"] !== "PERPETUAL" ||
      contract["baseAsset"] !== base || contract["quoteAsset"] !== "USDT" ||
      contract["marginAsset"] !== "USDT" || quote["symbol"] !== instrument)
    throw Error("VENUE_CONTRACT_MISMATCH");
  const lot = one(contract["filters"],"filterType","LOT_SIZE");
  const tick = one(contract["filters"],"filterType","PRICE_FILTER");
  const minimum = one(contract["filters"],"filterType","MIN_NOTIONAL");
  const observedAt = time(quote["time"],at);
  return {
    venue:"binance",base,instrument,settlement:"USDT",quoteCurrency:"USDT",quantityUnit:"BASE",basePerUnit:"1",
    quantityStep:decimal(lot["stepSize"]),minimumQuantity:decimal(lot["minQty"]),
    maximumQuantity:decimal(lot["maxQty"]),minimumNotional:decimal(minimum["notional"]),
    priceTick:decimal(tick["tickSize"]),sizeDecimals:null,maximumLeverage:null,leverageStep:null,
    markPrice:decimal(quote["markPrice"]),fundingRate:decimal(quote["lastFundingRate"],true),
    observedAt,fundingObservedAt:observedAt,
    ...fundingSchedule(quote["nextFundingTime"],null,at),
  };
}

async function bybit(base: PerpetualBase, at: number, fetcher: Fetcher): Promise<PerpetualMarket> {
  const instrument = base + "USDT", query = "?category=linear&symbol=" + instrument;
  const root = "https://api.bybit.com/v5/market/";
  const [r, t] = (await Promise.all([
    readMarketJson(fetcher,root+"instruments-info"+query),
    readMarketJson(fetcher,root+"tickers"+query),
  ])).map(object) as [Json, Json];
  if (r["retCode"] !== 0 || t["retCode"] !== 0) throw Error("VENUE_UNAVAILABLE");
  const rules = object(r["result"]), quotes = object(t["result"]);
  if (rules["category"] !== "linear" || quotes["category"] !== "linear")
    throw Error("VENUE_CONTRACT_MISMATCH");
  const contract = one(rules["list"],"symbol",instrument);
  if (contract["status"] !== "Trading" || contract["contractType"] !== "LinearPerpetual" ||
      contract["baseCoin"] !== base || contract["quoteCoin"] !== "USDT" || contract["settleCoin"] !== "USDT")
    throw Error("VENUE_CONTRACT_MISMATCH");
  const quote = one(quotes["list"],"symbol",instrument);
  const lot = object(contract["lotSizeFilter"]), tick = object(contract["priceFilter"]);
  const leverage = object(contract["leverageFilter"]);
  if (parsePerpetualDecimal(leverage["minLeverage"]) !== PERPETUAL_DECIMAL_SCALE)
    throw Error("VENUE_LEVERAGE_SCHEMA");
  const observedAt = time(t["time"],at);
  return {
    venue:"bybit",base,instrument,settlement:"USDT",quoteCurrency:"USDT",quantityUnit:"BASE",basePerUnit:"1",
    quantityStep:decimal(lot["qtyStep"]),minimumQuantity:decimal(lot["minOrderQty"]),
    maximumQuantity:decimal(lot["maxOrderQty"]),minimumNotional:decimal(lot["minNotionalValue"]),
    priceTick:decimal(tick["tickSize"]),sizeDecimals:null,maximumLeverage:decimal(leverage["maxLeverage"]),
    leverageStep:decimal(leverage["leverageStep"]), markPrice:decimal(quote["markPrice"]),
    fundingRate:decimal(quote["fundingRate"],true),observedAt,fundingObservedAt:observedAt,
    ...fundingSchedule(quote["nextFundingTime"],contract["fundingInterval"],at),
  };
}

async function okx(base: PerpetualBase, at: number, fetcher: Fetcher): Promise<PerpetualMarket> {
  const instrument = base + "-USDT-SWAP", query = "?instType=SWAP&instId=" + instrument;
  const root = "https://www.okx.com/api/v5/public/";
  const responses = await Promise.all([
    readMarketJson(fetcher,root+"instruments"+query),
    readMarketJson(fetcher,root+"mark-price"+query),
    readMarketJson(fetcher,root+"funding-rate?instId="+instrument),
  ]);
  const [contract, quote, funding] = responses.map(value => {
    const reply = object(value);
    if (reply["code"] !== "0") throw Error("VENUE_UNAVAILABLE");
    return one(reply["data"],"instId",instrument);
  }) as [Json, Json, Json];
  if (contract["state"] !== "live" || contract["instType"] !== "SWAP" ||
      contract["ctType"] !== "linear" || contract["ctValCcy"] !== base ||
      contract["settleCcy"] !== "USDT" || parsePerpetualDecimal(contract["ctMult"]) !== PERPETUAL_DECIMAL_SCALE ||
      quote["instType"] !== "SWAP" || funding["instType"] !== "SWAP")
    throw Error("VENUE_CONTRACT_MISMATCH");
  return {
    venue:"okx",base,instrument,settlement:"USDT",quoteCurrency:"USDT",quantityUnit:"CONTRACTS",
    basePerUnit:decimal(contract["ctVal"]),quantityStep:decimal(contract["lotSz"]),
    minimumQuantity:decimal(contract["minSz"]),maximumQuantity:decimal(contract["maxLmtSz"]),
    minimumNotional:null,priceTick:decimal(contract["tickSz"]),sizeDecimals:null,
    maximumLeverage:decimal(contract["lever"]),leverageStep:null,markPrice:decimal(quote["markPx"]),
    ...(typeof contract["groupId"] === "string" && /^[0-9]{1,8}$/.test(contract["groupId"]) ? {feeGroup:contract["groupId"]} : {}),
    fundingRate:decimal(funding["fundingRate"],true),observedAt:time(quote["ts"],at),
    fundingObservedAt:time(funding["ts"],at),
    ...fundingSchedule(funding["fundingTime"],null,at),
  };
}

async function hyperliquid(base: PerpetualBase, at: number, fetcher: Fetcher): Promise<PerpetualMarket> {
  const payload = array(await readMarketJson(fetcher,"https://api.hyperliquid.xyz/info",{type:"metaAndAssetCtxs"}));
  if (payload.length !== 2) throw Error("VENUE_SCHEMA");
  const universe = array(object(payload[0])["universe"]).map(object), contexts = array(payload[1]);
  if (universe.length !== contexts.length) throw Error("VENUE_SCHEMA");
  const contract = one(universe,"name",base), index = universe.indexOf(contract);
  const quote = object(contexts[index]), places = contract["szDecimals"], leverage = contract["maxLeverage"];
  if (contract["isDelisted"] === true || typeof places !== "number" || !Number.isInteger(places) ||
      places < 0 || places > 6 || typeof leverage !== "number" || !Number.isInteger(leverage) || leverage < 1)
    throw Error("VENUE_CONTRACT_MISMATCH");
  const step = places === 0 ? "1" : "0." + "0".repeat(places - 1) + "1";
  return {
    venue:"hyperliquid",base,instrument:base,settlement:"USDC",quoteCurrency:"USDT",quantityUnit:"BASE",basePerUnit:"1",
    quantityStep:step,minimumQuantity:step,maximumQuantity:null,minimumNotional:null,priceTick:null,
    sizeDecimals:places,maximumLeverage:String(leverage),leverageStep:"1",
    markPrice:decimal(quote["markPx"]),fundingRate:decimal(quote["funding"],true),
    fundingReferencePrice:decimal(quote["oraclePx"]),fundingIntervalMinutes:60,
    observedAt:at,fundingObservedAt:at,
  };
}

const adapters = {binance,bybit,okx,hyperliquid} as const;
export function fetchPerpetualMarket(venue: PerpetualVenue, base: PerpetualBase, fetcher: Fetcher = fetch) {
  return adapters[venue](base,Date.now(),fetcher);
}

export function readBinanceFuturesSignalJson(
  base:PerpetualBase,resource:"klines"|"depth",fetcher:Fetcher,
){
  if(!["BTC","ETH","SOL"].includes(base))throw Error("VENUE_INSTRUMENT_UNVERIFIED");
  const options=resource==="klines"?"&interval=1m&limit=25":"&limit=20";
  return readMarketJson(fetcher,"https://fapi.binance.com/fapi/v1/"+resource+"?symbol="+base+"USDT"+options);
}

export type PerpetualFeeAccount =
  | {venue:"binance"|"bybit"|"okx";credentials:ExchangeCredentials}
  | {venue:"hyperliquid";wallet:string};

export type CentralizedPerpetualAccount=Extract<PerpetualFeeAccount,{credentials:ExchangeCredentials}>;
export function readPerpetualAccountJson(
  account:CentralizedPerpetualAccount,path:string,params:Record<string,string>,fetcher:Fetcher,
){
  const {apiKey,apiSecret,passphrase}=account.credentials;
  const now=String(Date.now()), window="3000";
  const query=new URLSearchParams(params);
  if (account.venue === "binance") {
    query.set("recvWindow",window);
    query.set("timestamp",now);
    const signing=query.toString();
    const url="https://fapi.binance.com"+path+"?"+signing+"&signature="+signBinance(apiSecret,signing);
    return readMarketJson(fetcher,url,undefined,{"X-MBX-APIKEY":apiKey});
  }
  const queryString=query.toString(), requestPath=path+(queryString?"?"+queryString:"");
  if (account.venue === "bybit") return readMarketJson(fetcher,"https://api.bybit.com"+requestPath,undefined,{
    "X-BAPI-API-KEY":apiKey,"X-BAPI-SIGN":signBybit(apiSecret,now,apiKey,window,queryString),
    "X-BAPI-TIMESTAMP":now,"X-BAPI-RECV-WINDOW":window,
  });
  if (!passphrase) throw Error("VENUE_ACCOUNT_UNVERIFIED");
  const timestamp=new Date(Number(now)).toISOString();
  return readMarketJson(fetcher,"https://openapi.okx.com"+requestPath,undefined,{
    "OK-ACCESS-KEY":apiKey,"OK-ACCESS-PASSPHRASE":passphrase,"OK-ACCESS-TIMESTAMP":timestamp,
    "OK-ACCESS-SIGN":signOkx(apiSecret,timestamp,"GET",requestPath,""),
  });
}
/** Signed mutations are fixed to the USD-M conditional order endpoint. */
export function writeBinanceFuturesAlgo(
  account:CentralizedPerpetualAccount,method:"POST"|"DELETE",
  params:Record<string,string>,fetcher:Fetcher,
){
  if(account.venue!=="binance")throw Error("VENUE_ACCOUNT_UNVERIFIED");
  const {apiKey,apiSecret}=account.credentials;
  const query=new URLSearchParams({...params,timestamp:String(Date.now()),recvWindow:"3000"});
  const signing=query.toString();
  return readMarketJson(fetcher,
    "https://fapi.binance.com/fapi/v1/algoOrder?"+signing+"&signature="+signBinance(apiSecret,signing),
    undefined,{"X-MBX-APIKEY":apiKey},method);
}
function readHyperliquidWallet(wallet:string,type:"userFees"|"clearinghouseState",fetcher:Fetcher){
  if (!/^0x[0-9a-f]{40}$/i.test(wallet)) throw Error("WALLET_INVALID");
  return readMarketJson(fetcher,"https://api.hyperliquid.xyz/info",{type,user:wallet.toLowerCase()});
}
function bybitResult(data:unknown){
  const payload=object(data);
  if (payload["retCode"] !== 0) throw Error("VENUE_ACCOUNT_UNVERIFIED");
  return object(payload["result"]);
}
function okxRows(data:unknown){
  const payload=object(data);
  if (payload["code"] !== "0") throw Error("VENUE_ACCOUNT_UNVERIFIED");
  return array(payload["data"]);
}

/** Return the venue's taker fee for the designated product, in basis points. */
export async function fetchPerpetualTakerFee(
  market:PerpetualMarket, account:PerpetualFeeAccount, fetcher:Fetcher=fetch,
):Promise<string>{
  if (market.venue !== account.venue) throw Error("VENUE_ACCOUNT_MISMATCH");
  let raw:unknown;
  if (account.venue === "hyperliquid") {
    raw=object(await readHyperliquidWallet(account.wallet,"userFees",fetcher))["userCrossRate"];
  } else if (account.venue === "binance") {
    const row=object(await readPerpetualAccountJson(account,"/fapi/v1/commissionRate",{symbol:market.instrument},fetcher));
    if (row["symbol"] !== market.instrument) throw Error("VENUE_INSTRUMENT_UNVERIFIED");
    raw=row["takerCommissionRate"];
  } else if (account.venue === "bybit") {
    const result=bybitResult(await readPerpetualAccountJson(account,"/v5/account/fee-rate",{
      category:"linear",symbol:market.instrument,
    },fetcher));
    if (result["category"] !== "linear") throw Error("VENUE_FEE_UNVERIFIED");
    raw=one(result["list"],"symbol",market.instrument)["takerFeeRate"];
  } else {
    if (!market.feeGroup) throw Error("VENUE_FEE_UNVERIFIED");
    const rows=okxRows(await readPerpetualAccountJson(account,"/api/v5/account/trade-fee",{
      instType:"SWAP",instFamily:market.base+"-USDT",
    },fetcher));
    const rate=one(rows,"instType","SWAP");
    raw=one(rate["feeGroup"],"groupId",market.feeGroup)["taker"];
  }
  const parsed=parsePerpetualDecimal(raw);
  if (parsed === null) throw Error("VENUE_FEE_UNVERIFIED");
  // OKX fees use negative numbers for charges.
  const units=account.venue==="okx" ? -parsed : parsed;
  if (units < 0n || units > PERPETUAL_DECIMAL_SCALE/100n) throw Error("VENUE_FEE_UNVERIFIED");
  return formatPerpetualDecimal(units*10_000n);
}

export type PerpetualAccountSettings = {
  positionMode:"ONE_WAY"|"HEDGE"|"UNVERIFIED";
  marginMode:"ISOLATED"|"CROSS"|"PORTFOLIO"|"UNVERIFIED";
  leverage:string|null;
  autoAddMargin:boolean|null;
};

const unknownSettings:PerpetualAccountSettings={
  positionMode:"UNVERIFIED",marginMode:"UNVERIFIED",leverage:null,autoAddMargin:null,
};

/** Account configuration observation only. Does not change venue settings. */
export async function fetchPerpetualAccountSettings(
  market:PerpetualMarket,account:PerpetualFeeAccount,fetcher:Fetcher=fetch,
):Promise<PerpetualAccountSettings>{
  if (account.venue !== market.venue) throw Error("VENUE_ACCOUNT_MISMATCH");
  if (account.venue === "hyperliquid"){
    const snapshot=object(await readHyperliquidWallet(account.wallet,"clearinghouseState",fetcher));
    const positions=array(snapshot["assetPositions"]).map(item=>object(object(item)["position"]));
    if (!positions.some(position=>position["coin"]===market.base))return unknownSettings;
    const entry=one(positions,"coin",market.base);
    const leverage=object(entry["leverage"]);
    if ((leverage["type"]!=="isolated"&&leverage["type"]!=="cross")||
        typeof leverage["value"]!=="number"||!Number.isSafeInteger(leverage["value"])||leverage["value"]<1)
      throw Error("VENUE_ACCOUNT_UNVERIFIED");
    return {...unknownSettings,positionMode:"ONE_WAY",
      marginMode:leverage["type"]==="isolated"?"ISOLATED":"CROSS",leverage:String(leverage["value"])};
  }
  if (account.venue === "binance"){
    const [config,mode]=await Promise.all([
      readPerpetualAccountJson(account,"/fapi/v1/symbolConfig",{symbol:market.instrument},fetcher),
      readPerpetualAccountJson(account,"/fapi/v1/positionSide/dual",{},fetcher),
    ]);
    const row=one(config,"symbol",market.instrument), hedge=object(mode)["dualSidePosition"];
    if(typeof row["leverage"]!=="number"||!Number.isSafeInteger(row["leverage"])||row["leverage"]<1||
       typeof hedge!=="boolean"||typeof row["isAutoAddMargin"]!=="boolean"||
       (row["marginType"]!=="ISOLATED"&&row["marginType"]!=="CROSSED"))throw Error("VENUE_ACCOUNT_UNVERIFIED");
    return {positionMode:hedge?"HEDGE":"ONE_WAY",marginMode:row["marginType"]==="ISOLATED"?"ISOLATED":"CROSS",
      leverage:String(row["leverage"]),autoAddMargin:row["isAutoAddMargin"]};
  }
  if (account.venue === "bybit"){
    const [config,position]=await Promise.all([
      readPerpetualAccountJson(account,"/v5/account/info",{},fetcher).then(bybitResult),
      readPerpetualAccountJson(account,"/v5/position/list",{category:"linear",symbol:market.instrument},fetcher).then(bybitResult),
    ]);
    if (position["category"]!=="linear")throw Error("VENUE_ACCOUNT_UNVERIFIED");
    const marginMode=config["marginMode"]==="ISOLATED_MARGIN"?"ISOLATED":
      config["marginMode"]==="REGULAR_MARGIN"?"CROSS":config["marginMode"]==="PORTFOLIO_MARGIN"?"PORTFOLIO":"UNVERIFIED";
    const rows=array(position["list"]).map(object);
    if(rows.length===0)return {...unknownSettings,marginMode};
    if(rows.some(row=>row["symbol"]!==market.instrument))throw Error("VENUE_ACCOUNT_UNVERIFIED");
    if(rows.length<=2&&rows.every(row=>row["positionIdx"]===1||row["positionIdx"]===2))
      return {...unknownSettings,positionMode:"HEDGE",marginMode};
    const row=one(rows,"symbol",market.instrument);
    if(row["positionIdx"]!==0)throw Error("VENUE_ACCOUNT_UNVERIFIED");
    return {positionMode:"ONE_WAY",marginMode,
      leverage:marginMode==="PORTFOLIO"?null:decimal(row["leverage"]),
      autoAddMargin:row["autoAddMargin"]===0?false:row["autoAddMargin"]===1?true:null};
  }
  const rows=okxRows(await readPerpetualAccountJson(account,"/api/v5/account/config",{},fetcher));
  if(rows.length!==1)throw Error("VENUE_ACCOUNT_UNVERIFIED");
  const mode=object(rows[0])["posMode"];
  // OKX margin is selected per order. An isolated leverage setting alone
  // does not prove how any existing position is margined.
  return {...unknownSettings,positionMode:mode==="net_mode"?"ONE_WAY":mode==="long_short_mode"?"HEDGE":"UNVERIFIED"};
}

export function writePerpetualOrderJson(
  account:CentralizedPerpetualAccount,params:Record<string,string|number|boolean>,fetcher:Fetcher,
){
  const {apiKey,apiSecret,passphrase}=account.credentials;
  const now=String(Date.now()), window="3000";
  if(account.venue==="binance"){
    const query=new URLSearchParams(Object.entries(params).map(([key,value])=>[key,String(value)]));
    query.set("timestamp",now);
    query.set("recvWindow",window);
    const signed=query.toString();
    return readMarketJson(fetcher,"https://fapi.binance.com/fapi/v1/order?"+signed+"&signature="+signBinance(apiSecret,signed),
      undefined,{"X-MBX-APIKEY":apiKey},"POST");
  }
  const body=JSON.stringify(params);
  if(account.venue==="bybit")return readMarketJson(fetcher,"https://api.bybit.com/v5/order/create",params,{
    "X-BAPI-API-KEY":apiKey,"X-BAPI-SIGN":signBybit(apiSecret,now,apiKey,window,body),
    "X-BAPI-TIMESTAMP":now,"X-BAPI-RECV-WINDOW":window,
  });
  if(!passphrase)throw Error("VENUE_ACCOUNT_UNVERIFIED");
  const timestamp=new Date(Number(now)).toISOString(), path="/api/v5/trade/order";
  return readMarketJson(fetcher,"https://openapi.okx.com"+path,params,{
    "OK-ACCESS-KEY":apiKey,"OK-ACCESS-PASSPHRASE":passphrase,"OK-ACCESS-TIMESTAMP":timestamp,
    "OK-ACCESS-SIGN":signOkx(apiSecret,timestamp,"POST",path,body),
  });
}
