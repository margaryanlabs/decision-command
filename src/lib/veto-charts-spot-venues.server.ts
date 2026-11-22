import "@tanstack/react-start/server-only";
import {createHmac} from "node:crypto";
import {isIP} from "node:net";
import type {LiveVenue,LiveMode,SpotIntent,SpotQuote} from "../domain/veto-charts-live-policy";
import {liveSpotAutomationHostEnabled,liveTradingHostEnabled} from "../domain/veto-charts-live-policy.ts";
import type {VenueSpotRules} from "../domain/veto-charts-spot-venue-rules";
import {normalizeSpotOrderProgress} from "../domain/veto-charts-spot-order-state.ts";
import {classifyBybitSpotCreateCode,classifyOkxSpotCreateCode} from "../domain/veto-charts-spot-order-create-outcome.ts";
import type {SpotAvailableFunds} from "../domain/veto-charts-spot-funds";

export type ExchangeCredentials = {
  apiKey:string; apiSecret:string; passphrase?:string; expectedAccountUid?:string;
};
export type ExchangeAck = {
  venue:LiveVenue; clientOrderId:string; exchangeOrderId:string|null;
  state:"ACCEPTED_NOT_FILLED"|"REJECTED"|"UNKNOWN";
};
export type ExchangeStatus = {
  venue:LiveVenue; clientOrderId:string; exchangeOrderId:string|null;
  state:"OPEN"|"PARTIALLY_FILLED"|"PARTIALLY_FILLED_CANCELLED"|"FILLED"|"CANCELLED"|"REJECTED"|"UNKNOWN";
  executedQuantity:string|null;
};
type Fetcher=typeof fetch;
const BASES:Record<LiveVenue,Record<LiveMode,string>>={
 binance:{testnet:"https://testnet.binance.vision",live:"https://api.binance.com"},
 bybit:{testnet:"https://api-testnet.bybit.com",live:"https://api.bybit.com"},
 okx:{testnet:"https://openapi.okx.com",live:"https://openapi.okx.com"},
};
const text=(v:unknown,max=120)=>typeof v==="string"&&v.length<=max?v:null;
const obj=(v:unknown):Record<string,unknown>|null=>
 v&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:null;
const list=(v:unknown):unknown[]=>Array.isArray(v)?v:[];
const safeDecimal=(v:unknown):string|null=>
 typeof v==="string"&&/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(v)?v:null;
/** Reject order identities that JSON has already rounded beyond safe integers. */
const safeBinanceOrderId=(raw:unknown):string|null=>
 typeof raw==="string"&&/^\d{1,20}$/.test(raw)?raw:
 typeof raw==="number"&&Number.isSafeInteger(raw)&&raw>=0?String(raw):null;
const validCredential=(c:ExchangeCredentials,venue:LiveVenue)=>
 typeof c.apiKey==="string"&&c.apiKey.length>=8&&c.apiKey.length<256&&
 typeof c.apiSecret==="string"&&c.apiSecret.length>=8&&c.apiSecret.length<256&&
 (venue!=="okx"||(typeof c.passphrase==="string"&&c.passphrase.length>=4&&c.passphrase.length<256));

export function signBinance(secret:string,query:string):string{
 return createHmac("sha256",secret).update(query).digest("hex");
}
export function signBybit(secret:string,timestamp:string,key:string,window:string,bodyOrQuery:string):string{
 return createHmac("sha256",secret).update(timestamp+key+window+bodyOrQuery).digest("hex");
}
export function signOkx(secret:string,timestamp:string,method:"GET"|"POST",path:string,body:string):string{
 return createHmac("sha256",secret).update(timestamp+method+path+body).digest("base64");
}
export function okxInstrument(symbol:string):string{
 if(!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol))throw Error("SYMBOL_NOT_ALLOWED");
 return symbol.slice(0,-4)+"-USDT";
}
async function requestJson(fetcher:Fetcher,url:string,init:RequestInit={}):Promise<Record<string,unknown>>{
 const response=await fetcher(url,{...init,cache:"no-store",redirect:"error",
  signal:AbortSignal.timeout(8500)});
 if(!response.ok)throw Error("VENUE_HTTP_UNAVAILABLE");
 // Reject oversized bodies before buffering them. Exchange endpoints are
 // untrusted network boundaries, including when a provider returns HTTP 200.
 const advertised=response.headers?.get("content-length");
 if(advertised!==null&&advertised!==undefined){
  if(!/^\d{1,12}$/.test(advertised)||Number(advertised)>64_000)
   throw Error("VENUE_RESPONSE_OVERSIZE");
 }
 let raw:string;
 if(response.body&&typeof response.body.getReader==="function"){
  // Stream in bounded chunks. Chunked Transfer-Encoding has no
  // Content-Length and must not force unbounded response.text() allocation.
  const reader=response.body.getReader(),chunks:Uint8Array[]=[];
  let total=0;
  try{
   for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    total+=value.byteLength;
    if(total>64_000){
     await reader.cancel().catch(()=>{});
     throw Error("VENUE_RESPONSE_OVERSIZE");
    }
    chunks.push(value);
   }
  }finally{reader.releaseLock();}
  const bytes=new Uint8Array(total);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  try{raw=new TextDecoder("utf-8",{fatal:true}).decode(bytes);}
  catch{throw Error("VENUE_INVALID_RESPONSE");}
 }else{
  // Legacy fixture fetchers without a native stream remain supported.
  raw=await response.text();
  if(raw.length>64_000)throw Error("VENUE_RESPONSE_OVERSIZE");
 }
 let payload:unknown;
 try{payload=JSON.parse(raw);}catch{throw Error("VENUE_INVALID_RESPONSE");}
 const data=obj(payload);
 if(!data)throw Error("VENUE_INVALID_RESPONSE");
 return data;
}
function checkedBidAsk(bid:unknown,ask:unknown,symbol:string,observedAt:number):SpotQuote{
 const bidText=safeDecimal(bid),askText=safeDecimal(ask);
 if(!bidText||!askText||bidText.length>36||askText.length>36)
  throw Error("VENUE_INVALID_QUOTE");
 const b=Number(bidText),a=Number(askText);
 if(!Number.isFinite(a)||!Number.isFinite(b)||b<=0||a<=b)
  throw Error("VENUE_INVALID_QUOTE");
 return {bid:b,ask:a,symbol,observedAt};
}

/** Fetch on server immediately before a trade. Do not accept client quotes. */
export async function fetchSpotQuote(venue:LiveVenue,mode:LiveMode,symbol:string,
 fetcher:Fetcher=fetch):Promise<SpotQuote>{
 if(!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol))throw Error("SYMBOL_NOT_ALLOWED");
 const base=BASES[venue][mode];
 if(venue==="binance"){
  // bookTicker has no provider timestamp. Stamp request START: a slow
  // response must not masquerade as a freshly observed 0ms quote.
  const requestedAt=Date.now();
  const j=await requestJson(fetcher,base+"/api/v3/ticker/bookTicker?symbol="+symbol);
  if(j["symbol"]!==symbol)throw Error("VENUE_SYMBOL_MISMATCH");
  return checkedBidAsk(j["bidPrice"],j["askPrice"],symbol,requestedAt);
 }
 if(venue==="bybit"){
  const j=await requestJson(fetcher,base+"/v5/market/tickers?category=spot&symbol="+symbol);
  if(j["retCode"]!==0)throw Error("VENUE_QUOTE_REJECTED");
  const item=obj(list(obj(j["result"])?.["list"])[0]);
  if(item?.["symbol"]!==symbol)throw Error("VENUE_SYMBOL_MISMATCH");
  const observedAt=Number(j["time"]),now=Date.now();
  if(!Number.isSafeInteger(observedAt)||observedAt>now+1000||now-observedAt>3000)
   throw Error("VENUE_QUOTE_STALE");
  return checkedBidAsk(item["bid1Price"],item["ask1Price"],symbol,observedAt);
 }
 const j=await requestJson(fetcher,base+"/api/v5/market/ticker?instId="+okxInstrument(symbol),
  mode==="testnet"?{headers:{"x-simulated-trading":"1"}}:{});
 if(j["code"]!=="0")throw Error("VENUE_QUOTE_REJECTED");
 const item=obj(list(j["data"])[0]);
 if(item?.["instId"]!==okxInstrument(symbol))throw Error("VENUE_SYMBOL_MISMATCH");
 const observedAt=Number(item["ts"]),now=Date.now();
 if(!Number.isSafeInteger(observedAt)||observedAt>now+1000||now-observedAt>3000)
  throw Error("VENUE_QUOTE_STALE");
 return checkedBidAsk(item["bidPx"],item["askPx"],symbol,observedAt);
}
async function privateRequest(
 venue:LiveVenue,mode:LiveMode,credentials:ExchangeCredentials,
 method:"GET"|"POST",path:string,body:Record<string,string>,
 fetcher:Fetcher,
):Promise<Record<string,unknown>>{
 if(!validCredential(credentials,venue))throw Error("VENUE_CREDENTIALS_INVALID");
 const base=BASES[venue][mode];
 if(venue==="binance"){
  const params=new URLSearchParams({...body,recvWindow:"5000",timestamp:String(Date.now())});
  const query=params.toString();
  const signature=signBinance(credentials.apiSecret,query);
  return requestJson(fetcher,base+path+"?"+query+"&signature="+signature,{
   method,headers:{"X-MBX-APIKEY":credentials.apiKey},
  });
 }
 if(venue==="bybit"){
  const ts=String(Date.now()),win="5000";
  const payload=method==="POST"?JSON.stringify(body):new URLSearchParams(body).toString();
  const signature=signBybit(credentials.apiSecret,ts,credentials.apiKey,win,payload);
  return requestJson(fetcher,base+path+(method==="GET"?"?"+payload:""),{
   method,headers:{"X-BAPI-API-KEY":credentials.apiKey,"X-BAPI-SIGN":signature,
    "X-BAPI-TIMESTAMP":ts,"X-BAPI-RECV-WINDOW":win,"Content-Type":"application/json"},
   ...(method==="POST"?{body:payload}:{}),
  });
 }
 const now=Date.now(),ts=new Date(now).toISOString();
 const payload=method==="POST"?JSON.stringify(body):"";
 const query=method==="GET"?"?"+new URLSearchParams(body).toString():"";
 const signature=signOkx(credentials.apiSecret,ts,method,path+query,payload);
 // OKX expTime prevents a delayed POST from matching after its deadline.
 const expiry:Record<string,string>=method==="POST"&&path==="/api/v5/trade/order"?
  {"expTime":String(now+2000)}:{};
 return requestJson(fetcher,base+path+query,{
  method,headers:{"OK-ACCESS-KEY":credentials.apiKey,"OK-ACCESS-SIGN":signature,
   "OK-ACCESS-TIMESTAMP":ts,"OK-ACCESS-PASSPHRASE":credentials.passphrase!,
   "Content-Type":"application/json",...expiry,
   ...(mode==="testnet"?{"x-simulated-trading":"1"}:{})},
  ...(method==="POST"?{body:payload}:{}),
 });
}

/** An exchange ACK is never a fill. Caller MUST reconcile by client order ID. */
export async function submitSpotIocLimit(
 intent:SpotIntent,credentials:ExchangeCredentials,fetcher:Fetcher=fetch,
):Promise<ExchangeAck>{
 // This adapter belongs to the existing spot workflow. A future Mainnet
 // dispatcher must require an admitted order and a separate release authority.
 if(intent.mode!=="testnet")throw Error("MAINNET_DISPATCH_REQUIRES_EXECUTION_AUTHORITY");
 return submitSpotIocToVenue(intent,credentials,fetcher);
}

/** Used only by the server pilot workflow after consuming a database claim. */
export async function submitClaimedBinanceSpotPilot(
 intent:SpotIntent,credentials:ExchangeCredentials,fetcher:Fetcher=fetch,
 authority:"pilot"|"automation"="pilot",
):Promise<ExchangeAck>{
 if(intent.mode!=="live"||intent.venue!=="binance"||
    !(authority==="automation"?liveSpotAutomationHostEnabled():liveTradingHostEnabled("live")))
  throw Error("MAINNET_DISPATCH_REQUIRES_EXECUTION_AUTHORITY");
 return submitSpotIocToVenue(intent,credentials,fetcher);
}

async function submitSpotIocToVenue(
 intent:SpotIntent,credentials:ExchangeCredentials,fetcher:Fetcher,
):Promise<ExchangeAck>{
 const {venue,mode,symbol,side,quantity,limitPrice,clientOrderId}=intent;
 let path:string;let payload:Record<string,string>;
 if(venue==="binance"){
  path="/api/v3/order";
  payload={symbol,side,type:"LIMIT",timeInForce:"IOC",quantity,price:limitPrice,
   newClientOrderId:clientOrderId,newOrderRespType:"ACK"};
 }else if(venue==="bybit"){
  path="/v5/order/create";
  payload={category:"spot",symbol,side:side==="BUY"?"Buy":"Sell",
   orderType:"Limit",qty:quantity,price:limitPrice,timeInForce:"IOC",
   isLeverage:"0",orderLinkId:clientOrderId};
 }else{
  path="/api/v5/trade/order";
  payload={instId:okxInstrument(symbol),tdMode:"cash",clOrdId:clientOrderId,
   side:side.toLowerCase(),ordType:"ioc",px:limitPrice,sz:quantity};
 }
 const data=await privateRequest(venue,mode,credentials,"POST",path,payload,fetcher);
 if(venue==="binance"){
  if(data["clientOrderId"]!==clientOrderId)return {venue,clientOrderId,exchangeOrderId:null,state:"UNKNOWN"};
  // Reject lossy JSON integer IDs; unsafe IDs must be reconciled by
  // immutable client ID before recording exchange identity.
  const rawExchangeId=data["orderId"];
  const providerId=typeof rawExchangeId==="number"?
   (Number.isSafeInteger(rawExchangeId)&&rawExchangeId>=0?
    String(rawExchangeId):null):
   (typeof rawExchangeId==="string"&&/^\d{1,20}$/.test(rawExchangeId)?
    rawExchangeId:null);
  if(!providerId)return {venue,clientOrderId,exchangeOrderId:null,state:"UNKNOWN"};
  return {venue,clientOrderId,exchangeOrderId:providerId,state:"ACCEPTED_NOT_FILLED"};
 }
 if(venue==="bybit"){
  const outcome=classifyBybitSpotCreateCode(data["retCode"]);
  if(outcome!=="ACK_CANDIDATE")
   return {venue,clientOrderId,exchangeOrderId:null,state:outcome};
  const row=obj(data["result"]);
  const orderId=text(row?.["orderId"]);
  if(row?.["orderLinkId"]!==clientOrderId||!orderId||
     !/^[A-Za-z0-9_-]{1,128}$/.test(orderId))
   return {venue,clientOrderId,exchangeOrderId:null,state:"UNKNOWN"};
  return {venue,clientOrderId,exchangeOrderId:orderId,state:"ACCEPTED_NOT_FILLED"};
 }
 const row=obj(list(data["data"])[0]);
 const outcome=classifyOkxSpotCreateCode(data["code"],row?.["sCode"]);
 if(outcome!=="ACK_CANDIDATE")
  return {venue,clientOrderId,exchangeOrderId:null,state:outcome};
 const orderId=text(row?.["ordId"]);
 if(row?.["clOrdId"]!==clientOrderId||!orderId||
    !/^[A-Za-z0-9_-]{1,128}$/.test(orderId))
  return {venue,clientOrderId,exchangeOrderId:null,state:"UNKNOWN"};
 return {venue,clientOrderId,exchangeOrderId:orderId,state:"ACCEPTED_NOT_FILLED"};
}

/** Query provider truth after an ACK/timeout. Never blindly resend an order. */
/** Returns actual exchange status, not inferred from an ACK. Bybit realtime may
 * omit terminal IOC orders after service restarts; query history as fallback.
 * No second POST, no optimistic execution states.
 */
export async function querySpotOrder(
 intent:Pick<SpotIntent,"venue"|"mode"|"symbol"|"clientOrderId">&{
  exchangeOrderId?:string|null;
 },
 credentials:ExchangeCredentials,fetcher:Fetcher=fetch,
):Promise<ExchangeStatus>{
 const {venue,mode,symbol,clientOrderId}=intent;
 const knownExchangeId=intent.exchangeOrderId??null;
 if(knownExchangeId!==null&&
    (typeof knownExchangeId!=="string"||!/^[A-Za-z0-9_-]{1,128}$/.test(knownExchangeId)))
  throw Error("VENUE_ORDER_ID_INVALID");
 let row:Record<string,unknown>|null=null;
 let rawStatus:unknown,filled:unknown;
 if(venue==="binance"){
  const q:Record<string,string>=knownExchangeId?
   {symbol,orderId:knownExchangeId,origClientOrderId:clientOrderId}:
   {symbol,origClientOrderId:clientOrderId};
  const data=await privateRequest(venue,mode,credentials,"GET","/api/v3/order",
   q,fetcher);
  if(data["clientOrderId"]!==clientOrderId)throw Error("ORDER_ID_MISMATCH");
  row=data;rawStatus=row["status"];filled=row["executedQty"];
 }else if(venue==="bybit"){
  const q:Record<string,string>=knownExchangeId?
   {category:"spot",symbol,orderId:knownExchangeId,orderLinkId:clientOrderId}:
   {category:"spot",symbol,orderLinkId:clientOrderId};
  const current=await privateRequest(venue,mode,credentials,
   "GET","/v5/order/realtime",q,fetcher);
  if(current["retCode"]!==0)throw Error("ORDER_LOOKUP_FAILED");
  const active=list(obj(current["result"])?.["list"]).map(obj);
  // Fail closed if the provider unexpectedly returns more than one order.
  if(active.some(x=>x&&(
     x["orderLinkId"]!==clientOrderId||
     (knownExchangeId!==null&&x["orderId"]!==knownExchangeId))))
   throw Error("ORDER_ID_MISMATCH");
  if(active.length>1)throw Error("ORDER_LOOKUP_AMBIGUOUS");
  row=active[0]??null;
  if(!row){
   // Bybit explicitly documents that closed records may disappear from
   // the realtime cache on restart. History may lag: missing != cancelled.
   const history=await privateRequest(venue,mode,credentials,
    "GET","/v5/order/history",q,fetcher);
   if(history["retCode"]!==0)throw Error("ORDER_HISTORY_UNAVAILABLE");
   const records=list(obj(history["result"])?.["list"]).map(obj);
   if(records.some(x=>x&&(
      x["orderLinkId"]!==clientOrderId||
      (knownExchangeId!==null&&x["orderId"]!==knownExchangeId))))
    throw Error("ORDER_ID_MISMATCH");
   if(records.length>1)throw Error("ORDER_LOOKUP_AMBIGUOUS");
   row=records[0]??null;
  }
  rawStatus=row?.["orderStatus"];filled=row?.["cumExecQty"];
 }else{
  // OKX can recycle clOrdId once an order has closed. When the exchange
  // order ID is known, request by immutable ordId instead of clOrdId.
  const lookup:Record<string,string>=knownExchangeId?
   {instId:okxInstrument(symbol),ordId:knownExchangeId}:
   {instId:okxInstrument(symbol),clOrdId:clientOrderId};
  const data=await privateRequest(venue,mode,credentials,"GET","/api/v5/trade/order",
   lookup,fetcher);
  if(data["code"]!=="0")throw Error("ORDER_LOOKUP_FAILED");
  const records=list(data["data"]).map(obj);
  if(records.some(x=>x&&(
     x["clOrdId"]!==clientOrderId||
     (knownExchangeId!==null&&x["ordId"]!==knownExchangeId))))
   throw Error("ORDER_ID_MISMATCH");
  if(records.length>1)throw Error("ORDER_LOOKUP_AMBIGUOUS");
  row=records[0]??null;
  rawStatus=row?.["state"];filled=row?.["accFillSz"];
 }
 if(row&&knownExchangeId!==null&&
    String(row[venue==="okx"?"ordId":"orderId"]??"")!==knownExchangeId)
  throw Error("EXCHANGE_ORDER_ID_MISMATCH");
 // Never persist a lossy/rounded numeric Binance order identity.
 if(venue==="binance"&&row&&!safeBinanceOrderId(row["orderId"]))
  throw Error("VENUE_ORDER_ID_INVALID");
 const normalized=normalizeSpotOrderProgress(rawStatus,filled);
 return {venue,clientOrderId,
  exchangeOrderId:venue==="binance"?safeBinanceOrderId(row?.["orderId"]):
   text(row?.["orderId"]??row?.["ordId"])??null,
  state:normalized.state,executedQuantity:normalized.executedQuantity};
}

/** Signed account read: confirms the supplied key authenticates to the chosen environment.
 * It does not verify that the key has no withdrawal rights: operators must
 * require withdraw OFF, scoped trade-only keys and IP whitelisting manually.
 */
export async function verifySpotCredentials(
 venue:LiveVenue,mode:LiveMode,credentials:ExchangeCredentials,
 fetcher:Fetcher=fetch,
):Promise<boolean>{
 try{
  if(venue==="binance"){
   const j=await privateRequest(venue,mode,credentials,"GET","/api/v3/account",{},fetcher);
   if(j["canTrade"]!==true||!Array.isArray(j["balances"]))return false;
   // The account-level canWithdraw field is NOT the API key permission!
   // The signed permission endpoint is available for MAINNET keys only.
   if(mode==="live"){
    const p=await privateRequest(venue,mode,credentials,"GET",
     "/sapi/v1/account/apiRestrictions",{},fetcher);
    if((credentials.expectedAccountUid!==undefined&&mainnetAccountId(j["uid"])!==credentials.expectedAccountUid)||
       j["accountType"]!=="SPOT"||p["enableReading"]!==true||p["enableSpotAndMarginTrading"]!==true||
       p["ipRestrict"]!==true)return false;
    for(const flag of ["enableWithdrawals","enableInternalTransfer",
     "permitsUniversalTransfer","enableMargin","enableFutures",
     "enableVanillaOptions","enableFixApiTrade","enablePortfolioMarginTrading"]){
      if(p[flag]!==false)return false;
    }
    if(Object.entries(p).some(([flag,value])=>
     /^(enable|permit)/.test(flag)&&!["enableReading","enableFixReadOnly","enableSpotAndMarginTrading"].includes(flag)&&value!==false))
     return false;
   }
   return true;
  }
  if(venue==="bybit"){
   const k=await privateRequest(venue,mode,credentials,"GET","/v5/user/query-api",{},fetcher);
   if(k["retCode"]!==0)return false;
   const key=obj(k["result"]);if(!key||key["readOnly"]!==0)return false;
   const permissions=obj(key["permissions"]);if(!permissions)return false;
   const spot=list(permissions["Spot"]);
   if(spot.length!==1||spot[0]!=="SpotTrade")return false;
   // Bybit exposes many optional wallet, OTC, Earn and deriv permissions.
   // Reject every additional permission family, not just a short deny-list.
   for(const [category,grants] of Object.entries(permissions)){
    if(category==="Spot")continue;
    if(!Array.isArray(grants))return false;
    if(grants.length>0)return false;
   }
   if(mode==="live"&&list(key["ips"]).length<1)return false;
   const j=await privateRequest(venue,mode,credentials,"GET","/v5/account/wallet-balance",
    {accountType:"UNIFIED"},fetcher);
   return j["retCode"]===0&&list(obj(j["result"])?.["list"]).length>0;
  }
  const cfg=await privateRequest(venue,mode,credentials,"GET","/api/v5/account/config",{},fetcher);
  if(cfg["code"]!=="0")return false;
  const details=obj(list(cfg["data"])[0]);
  if(!details||typeof details["perm"]!=="string")return false;
  const perms=details["perm"].split(",").map((x:string)=>x.trim());
  if(!perms.includes("trade")||perms.includes("withdraw")||
     details["enableSpotBorrow"]===true)return false;
  if(mode==="live"&&(typeof details["ip"]!=="string"||!details["ip"].trim()))return false;
  const j=await privateRequest(venue,mode,credentials,"GET","/api/v5/account/balance",{},fetcher);
  return j["code"]==="0"&&Array.isArray(j["data"]);
 }catch{return false;}
}

/** Read-only permission and UID proof for a dedicated Binance USD-M key. */
export async function verifyBinanceFuturesCredentials(
 credentials:ExchangeCredentials, fetcher:Fetcher=fetch,
):Promise<boolean>{
 try{
  if(!credentials.expectedAccountUid)return false;
  const [account,permission]=await Promise.all([
   privateRequest("binance","live",credentials,"GET","/api/v3/account",{omitZeroBalances:"true"},fetcher),
   privateRequest("binance","live",credentials,"GET","/sapi/v1/account/apiRestrictions",{},fetcher),
  ]);
  if(mainnetAccountId(account["uid"])!==credentials.expectedAccountUid||account["accountType"]!=="SPOT"||
     permission["enableReading"]!==true||permission["enableFutures"]!==true||permission["ipRestrict"]!==true)
   return false;
  const allowed=["enableReading","enableFixReadOnly","enableFutures"];
  return ["enableWithdrawals","enableInternalTransfer","permitsUniversalTransfer","enableMargin",
    "enableSpotAndMarginTrading","enableVanillaOptions","enableFixApiTrade","enablePortfolioMarginTrading"]
   .every(flag=>permission[flag]===false)&&Object.entries(permission).every(([flag,value])=>
    !/^(enable|permit)/.test(flag)||allowed.includes(flag)||value===false);
 }catch{return false;}
}

type ReadOnlyAccountResult =
  | { ok: true; venue: LiveVenue; mode: "mainnet"; accountMode: string; observedCurrencyCount: number }
  | { ok: false; venue: LiveVenue; code: "INVALID_INPUT" | "READ_ONLY_PERMISSION_REQUIRED" |
      "ACCOUNT_ID_MISMATCH" | "BALANCE_UNVERIFIED" | "EXCHANGE_ACCOUNT_UNAVAILABLE" };

function mainnetAccountId(value: unknown): string | null {
 const id = typeof value==="number"&&Number.isSafeInteger(value) ? String(value) : value;
 return typeof id==="string"&&/^[1-9][0-9]{0,19}$/.test(id) ? id : null;
}

function restrictedIp(value: unknown): boolean {
 if(typeof value!=="string")return false;
 const [address="",prefix,...rest]=value.trim().split("/");
 const family=isIP(address);
 if(!family||address==="0.0.0.0"||address==="::"||rest.length>0)return false;
 if(prefix===undefined)return true;
 return /^[1-9][0-9]{0,2}$/.test(prefix)&&Number(prefix)<=(family===4?32:128);
}

function qualifiedBalanceRows(
 rows: unknown, currencyField: string, decimalFields: ReadonlyArray<string>, allowNegative: boolean,
): rows is Array<Record<string,unknown>> {
 if(!Array.isArray(rows))return false;
 const identifiers=new Set<string>();
 return rows.every(value=>{
  const row=obj(value);
  const currency=row?.[currencyField];
  if(!row||typeof currency!=="string"||!(/^[A-Z0-9][A-Z0-9._-]{0,29}$/.test(currency))||
     identifiers.has(currency))return false;
  identifiers.add(currency);
  return decimalFields.every(field=>{
   const decimal=row[field];
   return typeof decimal==="string"&&(allowNegative||!decimal.startsWith("-"))&&/^-?(?:0|[1-9][0-9]{0,35})(?:\.[0-9]{1,24})?$/.test(decimal);
  });
 });
}

/**
 * Signed Mainnet identity and permission check. Read operations only.
 * The receipt contains no UID, credentials, or balance amounts.
 */
export async function probeMainnetReadOnlyAccount(
 venue: LiveVenue, credentials: ExchangeCredentials, expectedAccountId: string, fetcher: Fetcher=fetch,
): Promise<ReadOnlyAccountResult> {
 const fail=(code:Extract<ReadOnlyAccountResult,{ok:false}>["code"]):ReadOnlyAccountResult=>({ok:false,venue,code});
 const read=(path:string,query:Record<string,string>={})=>
  privateRequest(venue,"live",credentials,"GET",path,query,fetcher);
 const expected=mainnetAccountId(expectedAccountId);
 if(!expected||!validCredential(credentials,venue))return fail("INVALID_INPUT");
 const evidence=(accountMode:string,rows:unknown,currency:string,fields:string[],allowNegative=true):ReadOnlyAccountResult=>
  qualifiedBalanceRows(rows,currency,fields,allowNegative) ? {
   ok:true,venue,mode:"mainnet",accountMode,observedCurrencyCount:rows.length,
  } : fail("BALANCE_UNVERIFIED");

 try {
  if(venue==="binance"){
   const key=await read("/sapi/v1/account/apiRestrictions");
   const disallowed=["enableWithdrawals","enableInternalTransfer","permitsUniversalTransfer",
    "enableMargin","enableFutures","enableVanillaOptions","enableFixApiTrade",
    "enableSpotAndMarginTrading","enablePortfolioMarginTrading"];
   if(key["enableReading"]!==true||key["ipRestrict"]!==true||
      disallowed.some(flag=>key[flag]!==false)||
      Object.entries(key).some(([flag,value])=>
       /^(enable|permit)/.test(flag)&&!["enableReading","enableFixReadOnly"].includes(flag)&&value!==false))
    return fail("READ_ONLY_PERMISSION_REQUIRED");
   const account=await read("/api/v3/account",{omitZeroBalances:"true"});
   if(mainnetAccountId(account["uid"])!==expected)return fail("ACCOUNT_ID_MISMATCH");
   if(account["accountType"]!=="SPOT")return fail("BALANCE_UNVERIFIED");
   return evidence("SPOT",account["balances"],"asset",["free","locked"],false);
  }
  if(venue==="bybit"){
   const reply=await read("/v5/user/query-api");
   if(reply["retCode"]!==0)return fail("EXCHANGE_ACCOUNT_UNAVAILABLE");
   const key=obj(reply["result"]);
   const permissions=obj(key?.["permissions"]);
   const ips=key?.["ips"];
   if(key?.["readOnly"]!==1||!permissions||
      !Array.isArray(permissions["Wallet"])||permissions["Wallet"].length!==0||
      !Array.isArray(ips)||ips.length===0||!ips.every(restrictedIp))
    return fail("READ_ONLY_PERMISSION_REQUIRED");
   if(mainnetAccountId(key["userID"])!==expected)return fail("ACCOUNT_ID_MISMATCH");
   const balances=await read("/v5/account/wallet-balance",{accountType:"UNIFIED",coin:"BTC,USDT"});
   const rows=list(obj(balances["result"])?.["list"]);
   const account=obj(rows[0]);
   if(balances["retCode"]!==0||rows.length!==1||account?.["accountType"]!=="UNIFIED")
    return fail("BALANCE_UNVERIFIED");
   return evidence("UNIFIED",account["coin"],"coin",["walletBalance"]);
  }
  const reply=await read("/api/v5/account/config");
  if(reply["code"]!=="0")return fail("EXCHANGE_ACCOUNT_UNAVAILABLE");
  const rows=list(reply["data"]);
  const config=obj(rows[0]);
  const ips=config?.["ip"];
  if(rows.length!==1||config?.["perm"]!=="read_only"||typeof ips!=="string"||!ips.trim().split(/[,\s]+/).every(restrictedIp))
   return fail("READ_ONLY_PERMISSION_REQUIRED");
  if(mainnetAccountId(config["uid"])!==expected)return fail("ACCOUNT_ID_MISMATCH");
  const accountMode=config["acctLv"];
  if(typeof accountMode!=="string"||!["1","2","3","4"].includes(accountMode))return fail("BALANCE_UNVERIFIED");
  const balances=await read("/api/v5/account/balance",{ccy:"BTC,USDT"});
  const accounts=list(balances["data"]);
  if(balances["code"]!=="0"||accounts.length!==1)return fail("BALANCE_UNVERIFIED");
  return evidence(accountMode,obj(accounts[0])?.["details"],"ccy",["cashBal"]);
 }catch{
  return fail("EXCHANGE_ACCOUNT_UNAVAILABLE");
 }
}

/** Public symbol metadata, always fetched from the correct exchange environment.
 * Never invent filters for missing fields. Each return is provenance-scoped to
 * the venue, symbol and observation timestamp; callers must check freshness.
 */
export async function fetchSpotVenueRules(
 venue:LiveVenue,mode:LiveMode,symbol:string,fetcher:Fetcher=fetch,
):Promise<VenueSpotRules>{
 if(!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol))throw Error("SYMBOL_NOT_ALLOWED");
 const base=BASES[venue][mode];
 // Metadata is undated; stamp first outbound-request time, not final response.
 const requestedAt=Date.now();
 const str=(x:unknown)=>typeof x==="string"&&x.length<=36?x:null;
 if(venue==="binance"){
  const j=await requestJson(fetcher,base+"/api/v3/exchangeInfo?symbol="+symbol);
  const item=obj(list(j["symbols"])[0]);
  if(item?.["symbol"]!==symbol||item["status"]!=="TRADING"||
    item["isSpotTradingAllowed"]!==true)
   throw Error("VENUE_MARKET_DISABLED");
  const filters=list(item["filters"]).map(obj);
  const get=(type:string)=>filters.find(x=>x?.["filterType"]===type);
  const lot=get("LOT_SIZE"),tick=get("PRICE_FILTER");
  const min=get("MIN_NOTIONAL"),notional=get("NOTIONAL");
  const minSize=str(lot?.["minQty"]),step=str(lot?.["stepSize"]),
   pTick=str(tick?.["tickSize"]);
  const minimum=str(notional?.["minNotional"]??min?.["minNotional"]);
  if(!minSize||!step||!pTick||!minimum)throw Error("VENUE_FILTERS_MISSING");
  // Binance explicitly defines zero for min/max PRICE_FILTER bounds as
  // "rule disabled"; do not mistakenly reject every valid price as > 0.
  const bound=(value:unknown)=>{
   const raw=str(value);
   if(!raw)return null;
   const numeric=Number(raw);
   return Number.isFinite(numeric)&&numeric===0?null:raw;
  };
  return {venue,symbol,status:"TRADING",minQuantity:minSize,quantityStep:step,
   tickSize:pTick,maxQuantity:bound(lot?.["maxQty"]),
   minNotional:minimum,maxNotional:bound(notional?.["maxNotional"]),
   minPrice:bound(tick?.["minPrice"]),maxPrice:bound(tick?.["maxPrice"]),
   observedAt:requestedAt};
 }
 if(venue==="bybit"){
  const j=await requestJson(fetcher,base+"/v5/market/instruments-info?category=spot&symbol="+symbol);
  if(j["retCode"]!==0)throw Error("VENUE_MARKET_UNAVAILABLE");
  const item=obj(list(obj(j["result"])?.["list"])[0]);
  const lot=obj(item?.["lotSizeFilter"]),price=obj(item?.["priceFilter"]);
  if(!item||item["symbol"]!==symbol||item["status"]!=="Trading")
   throw Error("VENUE_MARKET_DISABLED");
  const min=str(lot?.["minOrderAmt"]),step=str(lot?.["basePrecision"]),
   tick=str(price?.["tickSize"]);
  if(!min||!step||!tick)throw Error("VENUE_FILTERS_MISSING");
  return {venue,symbol,status:"TRADING",minQuantity:step,
   quantityStep:step,tickSize:tick,
   maxQuantity:str(lot?.["maxLimitOrderQty"]??lot?.["maxOrderQty"]),
   minNotional:min,maxNotional:null,minPrice:null,maxPrice:null,
   observedAt:requestedAt};
 }
 const j=await requestJson(fetcher,base+"/api/v5/public/instruments?instType=SPOT&instId="+okxInstrument(symbol),
  mode==="testnet"?{headers:{"x-simulated-trading":"1"}}:{});
 if(j["code"]!=="0")throw Error("VENUE_MARKET_UNAVAILABLE");
 const item=obj(list(j["data"])[0]);
 if(!item||item["instId"]!==okxInstrument(symbol)||item["state"]!=="live")
  throw Error("VENUE_MARKET_DISABLED");
 const step=str(item["lotSz"]),tick=str(item["tickSz"]),minimum=str(item["minSz"]);
 if(!step||!tick||!minimum)throw Error("VENUE_FILTERS_MISSING");
 return {venue,symbol,status:"TRADING",minQuantity:minimum,
  quantityStep:step,tickSize:tick,maxQuantity:null,
  minNotional:"0",maxNotional:null,minPrice:null,maxPrice:null,
  observedAt:requestedAt};
}

/** Recent auth-protected SPOT currency balances. Never use a browser balance.
 * If derivatives/margin liabilities are present and cannot be isolated,
 * fail closed rather than treating them as spendable spot funds.
 */
export async function fetchSpotAvailableFunds(
 venue:LiveVenue,mode:LiveMode,symbol:string,
 credentials:ExchangeCredentials,fetcher:Fetcher=fetch,
):Promise<SpotAvailableFunds>{
 if(!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol))throw Error("SYMBOL_NOT_ALLOWED");
 // A multi-request wallet / unborrowed quota sequence must be aged from
 // its FIRST signed snapshot, not the timestamp of its last response.
 const requestedAt=Date.now();
 const baseCurrency=symbol.slice(0,-4);
 const decimal=(x:unknown):string=>{
  if(typeof x!=="string"||!/^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/.test(x))
   throw Error("ACCOUNT_BALANCE_INVALID");
  return x;
 };
 const nonnegSubtract=(a:unknown,b:unknown,c:unknown="0"):string=>{
  const aa=decimal(a),bb=decimal(b),cc=decimal(c);
  const max=Math.max(...[aa,bb,cc].map(x=>x.split(".")[1]?.length??0));
  const toInt=(x:string)=>{const [i,d=""]=x.split(".");return BigInt(i+d.padEnd(max,"0"));};
  const value=toInt(aa)-toInt(bb)-toInt(cc);
  if(value<0n)throw Error("ACCOUNT_BALANCE_INCONSISTENT");
  const padded=value.toString().padStart(max+1,"0");
  return max?(padded.slice(0,-max)+"."+padded.slice(-max)).replace(/\.0+$/,"")
    .replace(/(\.\d*?)0+$/,"$1"):padded;
 };
 let freeBase:string,freeUsdt:string;
 if(venue==="binance"){
  const j=await privateRequest(venue,mode,credentials,"GET","/api/v3/account",{},fetcher);
  if(j["canTrade"]!==true)
   throw Error("EXCHANGE_ACCOUNT_PERMISSION_DENIED");
  const assets=list(j["balances"]).map(obj);
  const balance=(coin:string)=>{
   const found=assets.find(row=>row?.["asset"]===coin);
   return found?decimal(found["free"]):"0";
  };
  freeBase=balance(baseCurrency);freeUsdt=balance("USDT");
 }else if(venue==="bybit"){
  // Query the COMPLETE unified wallet, not only BTC/ETH/SOL+USDT:
  // borrowing in another coin can still encumber unified collateral.
  const j=await privateRequest(venue,mode,credentials,"GET","/v5/account/wallet-balance",
   {accountType:"UNIFIED"},fetcher);
  if(j["retCode"]!==0)throw Error("VENUE_BALANCE_REJECTED");
  const account=obj(list(obj(j["result"])?.["list"])[0]);
  if(!account||account["accountType"]!=="UNIFIED")throw Error("VENUE_BALANCE_INVALID");
  // The UTA walletBalance is NOT guaranteed to be freely spendable spot
  // inventory if derivatives/margin positions or unsettled liabilities exist.
  const exactlyZero=(value:unknown):boolean=>
   typeof value==="string"&&/^0+(?:\.0+)?$/.test(value);
  for(const name of ["totalInitialMargin","totalMaintenanceMargin","totalPerpUPL"]){
   const value=account[name];
   if(typeof value!=="string"||value.trim()==="")
    throw Error("MARGIN_STATE_UNAVAILABLE");
   if(!exactlyZero(value))throw Error("MARGIN_EXPOSURE_NOT_ALLOWED");
  }
  const coins=list(account["coin"]).map(obj);
  for(const row of coins){
   if(!row)throw Error("ACCOUNT_BALANCE_INCOMPLETE");
   for(const name of ["borrowAmount","spotBorrow","unrealisedPnl","spotHedgingQty"]){
    const value=row[name];
    if(typeof value!=="string"||value.trim()==="")
     throw Error("ACCOUNT_BALANCE_INCOMPLETE");
    // Floating-point conversion can underflow a tiny nonzero liability to 0.
    if(!exactlyZero(value))
     throw Error(name==="borrowAmount"||name==="spotBorrow"?
      "BORROWED_BALANCE_NOT_ALLOWED":"MARGIN_EXPOSURE_NOT_ALLOWED");
   }
  }
  const balance=(coin:string)=>{
   const row=coins.find(x=>x?.["coin"]===coin);
   if(!row)return "0";
   return nonnegSubtract(row["walletBalance"],row["locked"]??"0");
  };
  freeBase=balance(baseCurrency);freeUsdt=balance("USDT");
  // Bybit Unified wallet free fields can overstate SPOT-only buying power.
  // Get Borrow Quota (Spot) returns separate *unborrowed* actual capacity.
  // NEVER use maxTradeQty/maxTradeAmount: those can include margin borrowing.
  const quota=async(side:"Buy"|"Sell")=>{
   const response=await privateRequest("bybit",mode,credentials,"GET",
    "/v5/order/spot-borrow-check",{category:"spot",symbol,side},fetcher);
   if(response["retCode"]!==0)throw Error("SPOT_UNBORROWED_QUOTA_UNAVAILABLE");
   const data=obj(response["result"]);
   if(!data||data["symbol"]!==symbol||data["side"]!==side)
    throw Error("SPOT_UNBORROWED_QUOTA_INVALID");
   return data;
  };
  const [buyQuota,sellQuota]=await Promise.all([quota("Buy"),quota("Sell")]);
  const minimum=(a:string,b:unknown)=>{
   const other=decimal(b),digits=Math.max(
    a.split(".")[1]?.length??0,other.split(".")[1]?.length??0);
   const integer=(v:string)=>{
    const [whole,frac=""]=v.split(".");
    return BigInt(whole+frac.padEnd(digits,"0"));
   };
   return integer(a)<=integer(other)?a:other;
  };
  // Never exceed either the wallet inventory or the no-borrow exchange
  // capacity. Fail closed if either signed response is missing/malformed.
  freeUsdt=minimum(freeUsdt,buyQuota["spotMaxTradeAmount"]);
  freeBase=minimum(freeBase,sellQuota["spotMaxTradeQty"]);
 }else{
  const j=await privateRequest(venue,mode,credentials,"GET","/api/v5/account/balance",
   {ccy:baseCurrency+",USDT"},fetcher);
  if(j["code"]!=="0")throw Error("VENUE_BALANCE_REJECTED");
  const account=obj(list(j["data"])[0]);
  if(!account)throw Error("VENUE_BALANCE_INVALID");
  const assets=list(account["details"]).map(obj);
  const balance=(coin:string)=>{
   const row=assets.find(x=>x?.["ccy"]===coin);
   if(!row)return "0";
   if(row["liab"]!==undefined&&Number(row["liab"])!==0)
    throw Error("BORROWED_BALANCE_NOT_ALLOWED");
   return decimal(row["availBal"]);
  };
  freeBase=balance(baseCurrency);freeUsdt=balance("USDT");
 }
 return {venue,mode,symbol,freeBase,freeUsdt,observedAt:requestedAt};
}
