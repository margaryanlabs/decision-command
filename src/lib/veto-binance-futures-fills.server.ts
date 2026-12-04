import "@tanstack/react-start/server-only";
import { formatPerpetualDecimal, parsePerpetualDecimal } from "../domain/veto-charts-perpetual-risk.ts";
import { readPerpetualAccountJson, type CentralizedPerpetualAccount } from "./veto-charts-perpetual-markets.server.ts";

export type FuturesFillWork = {
 id:string; ownerId:string; accountId:string; fingerprint:string; lease:string;
 instrument:string; orderId:string; quantity:string; side:"BUY"|"SELL";
};
const exactId=(value:unknown)=>{
 const str=typeof value==="number"&&Number.isSafeInteger(value)?String(value):value;
 if(typeof str!=="string"||!/^[1-9][0-9]{0,23}$/.test(str))throw Error("FUTURES_FILL_ID_INVALID");
 return str;
};
function decimal(value:unknown, minimum?:bigint){
 const parsed=parsePerpetualDecimal(value);
 if(typeof value!=="string"||parsed===null||minimum!==undefined&&parsed<minimum)
  throw Error("FUTURES_FILL_AMOUNT_INVALID");
 return {text:value,parsed};
}
function record(value:unknown){
 if(!value||typeof value!=="object"||Array.isArray(value))throw Error("FUTURES_RESPONSE_INVALID");
 return value as Record<string,unknown>;
}

/** Read an order's signed fills, accepting only exact reconciled quantity. */
export async function readBinanceFuturesFills(
 account:CentralizedPerpetualAccount, job:FuturesFillWork, fetcher:typeof fetch=fetch,
){
 if(account.venue!=="binance"||!/^(BTC|ETH|SOL)USDT$/.test(job.instrument)||
    (job.side!=="BUY"&&job.side!=="SELL"))throw Error("FUTURES_FILL_WORK_INVALID");
 const orderId=exactId(job.orderId);
 const target=decimal(job.quantity,1n).parsed;
 const response=await readPerpetualAccountJson(account,"/fapi/v1/userTrades",{
  symbol:job.instrument,orderId,limit:"1000",
 },fetcher);
 if(!Array.isArray(response)||response.length<1||response.length>1000)throw Error("FUTURES_FILLS_PENDING");
 const seen=new Set<string>();
 let filled=0n;
 const fills=response.map((value:unknown)=>{
  const item=record(value);
  const id=exactId(item["id"]),stamp=item["time"],asset=item["commissionAsset"];
  if(seen.has(id)||exactId(item["orderId"])!==orderId||item["symbol"]!==job.instrument||
     item["side"]!==job.side||item["positionSide"]!=="BOTH"||
     (item["marginAsset"]!==undefined&&item["marginAsset"]!=="USDT")||
     typeof stamp!=="number"||!Number.isSafeInteger(stamp)||stamp<=0||stamp>Date.now()+1000||
     typeof asset!=="string"||!/^[A-Z0-9]{1,16}$/.test(asset))throw Error("FUTURES_FILL_IDENTITY_INVALID");
  seen.add(id);
  const quantity=decimal(item["qty"],1n);
  filled+=quantity.parsed;
  return {id,stamp,quantity:quantity.text,price:decimal(item["price"],1n).text,
    quote:decimal(item["quoteQty"],1n).text,pnl:decimal(item["realizedPnl"]).text,
    fee:decimal(item["commission"]).text,feeAsset:asset};
 });
 if(filled!==target)throw Error("FUTURES_FILL_QUANTITY_UNCONFIRMED");
 return fills;
}

/** Account observations for display. Funding is symbol-wide and must not
 * be attributed to a bot or used as a managed risk receipt. */
export async function readBinanceFuturesPositionSnapshot(
 account:CentralizedPerpetualAccount, instrument:string, fetcher:typeof fetch=fetch,
){
 if(account.venue!=="binance"||!/^(BTC|ETH|SOL)USDT$/.test(instrument))
  throw Error("FUTURES_POSITION_REQUEST_INVALID");
 const observedAt=Date.now(), from=observedAt-86_400_000;
 const signed=(path:string,extra:Record<string,string>={})=>
  readPerpetualAccountJson(account,path,{symbol:instrument,...extra},fetcher);
 const requests=await Promise.allSettled([
  signed("/fapi/v3/positionRisk"),
  signed("/fapi/v1/openAlgoOrders"),
  signed("/fapi/v1/income",{incomeType:"FUNDING_FEE",startTime:String(from),endTime:String(observedAt),limit:"1000"}),
 ] as const);
 const rawPosition=requests[0];
 if(rawPosition.status!=="fulfilled"||!Array.isArray(rawPosition.value)||rawPosition.value.length>2)
  throw Error("FUTURES_POSITION_UNAVAILABLE");
 const sides=new Set<string>();
 const positions=rawPosition.value.flatMap((value:unknown)=>{
  const p=record(value), side=p["positionSide"];
  if(p["symbol"]!==instrument||typeof side!=="string"||!["LONG","SHORT","BOTH"].includes(side)||sides.has(side))
   throw Error("FUTURES_POSITION_UNVERIFIED");
  sides.add(side);
  const size=decimal(p["positionAmt"]);
  if(size.parsed===0n)return [];
  if(side==="LONG"&&size.parsed<0n||side==="SHORT"&&size.parsed>0n)throw Error("FUTURES_POSITION_UNVERIFIED");
  return [{side:size.parsed>0n?"LONG":"SHORT",quantity:size.text,
   entry:decimal(p["entryPrice"],1n).text,mark:decimal(p["markPrice"],1n).text,
   unrealized:decimal(p["unRealizedProfit"]).text}];
 });
 if(sides.has("BOTH")&&sides.size>1)throw Error("FUTURES_POSITION_UNVERIFIED");
 const optional=<T>(result:PromiseSettledResult<unknown>, parse:(input:unknown)=>T):T|null=>{
  if(result.status!=="fulfilled")return null;
  try{return parse(result.value);}catch{return null;}
 };
 const conditional=optional(requests[1],raw=>{
  if(!Array.isArray(raw)||raw.length>1000)throw Error("FUTURES_ALGO_UNVERIFIED");
  return raw.flatMap((value:unknown)=>{
   const order=record(value), type=order["orderType"];
   if(order["symbol"]!==instrument)throw Error("FUTURES_ALGO_UNVERIFIED");
   if(!["STOP_MARKET","TAKE_PROFIT_MARKET","STOP","TAKE_PROFIT"].includes(String(type))||
     order["reduceOnly"]!==true&&order["closePosition"]!==true)return [];
   const side=order["side"];
   if(side!=="BUY"&&side!=="SELL")throw Error("FUTURES_ALGO_UNVERIFIED");
   return [{id:exactId(order["algoId"]),type:String(type),side,trigger:decimal(order["triggerPrice"],1n).text}];
  });
 });
 const funding=optional(requests[2],raw=>{
  if(!Array.isArray(raw)||raw.length>=1000)throw Error("FUTURES_FUNDING_UNVERIFIED");
  const seen=new Set<string>(), byAsset=new Map<string,bigint>();
  for(const value of raw as unknown[]){
   const income=record(value), id=exactId(income["tranId"]), asset=income["asset"], time=income["time"];
   if(income["incomeType"]!=="FUNDING_FEE"||income["symbol"]!==instrument||seen.has(id)||
      typeof time!=="number"||!Number.isSafeInteger(time)||time<from||time>observedAt||
      typeof asset!=="string"||!/^[A-Z0-9]{1,16}$/.test(asset))throw Error("FUTURES_FUNDING_UNVERIFIED");
   seen.add(id);
   byAsset.set(asset,(byAsset.get(asset)??0n)+decimal(income["income"]).parsed);
  }
  return {entries:seen.size,amounts:Object.fromEntries([...byAsset].map(([asset,amount])=>[asset,formatPerpetualDecimal(amount)]))};
 });
 return {instrument,observedAt,positions,conditional,funding};
}
