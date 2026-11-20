import "@tanstack/react-start/server-only";
import {parsePerpetualDecimal as units} from "../domain/veto-charts-perpetual-risk.ts";
import type {BinancePerpetualRisk,PerpetualOrder} from "../domain/veto-charts-perpetual-execution.ts";
import {fetchPerpetualTakerFee,readPerpetualAccountJson,writePerpetualOrderJson,
 type CentralizedPerpetualAccount} from "./veto-charts-perpetual-markets.server.ts";
import type {PerpetualMarket} from "../domain/veto-charts-perpetual-risk.ts";

type Row=Record<string,unknown>;
const row=(value:unknown):Row=>{
 if(!value||typeof value!=="object"||Array.isArray(value))throw Error("PERPETUAL_RESPONSE_UNVERIFIED");
 return value as Row;
};
const rows=(value:unknown):Row[]=>{
 if(!Array.isArray(value))throw Error("PERPETUAL_RESPONSE_UNVERIFIED");
 return value.map(row);
};
const one=(source:Row[],key:string,expected:string)=>{
 const matches=source.filter(x=>x[key]===expected);
 if(matches.length!==1)throw Error("PERPETUAL_IDENTITY_UNVERIFIED");
 return row(matches[0]);
};
const text=(value:unknown)=>{
 if(typeof value!=="string"||units(value)===null)throw Error("PERPETUAL_DECIMAL_UNVERIFIED");
 return value;
};
const integer=(value:unknown)=>{
 if(typeof value!=="number"||!Number.isSafeInteger(value)||value<1)throw Error("PERPETUAL_INTEGER_UNVERIFIED");
 return value;
};
const exchangeId=(value:unknown)=>{
 const id=typeof value==="number"&&Number.isSafeInteger(value)?String(value):value;
 if(typeof id!=="string"||!/^\d{1,24}$/.test(id))throw Error("PERPETUAL_ORDER_ID_UNVERIFIED");
 return id;
};
function terms(account:CentralizedPerpetualAccount,order:PerpetualOrder){
 const symbol=account.venue==="okx"?/^(BTC|ETH|SOL)-USDT-SWAP$/:/^(BTC|ETH|SOL)USDT$/;
 if(!symbol.test(order.instrument)||!/^[a-f0-9]{32}$/.test(order.clientId)||
    (order.action!=="OPEN"&&order.action!=="CLOSE")||(order.side!=="BUY"&&order.side!=="SELL")||
    (units(order.quantity)??0n)<=0n||(units(order.limitPrice)??0n)<=0n)throw Error("PERPETUAL_INTENT_UNVERIFIED");
}
function bybitResult(value:unknown){
 const result=row(value);
 if(result["retCode"]!==0)throw Error("PERPETUAL_RESPONSE_UNVERIFIED");
 return row(result["result"]);
}
function okxResult(value:unknown){
 const result=row(value);
 if(result["code"]!=="0")throw Error("PERPETUAL_RESPONSE_UNVERIFIED");
 return rows(result["data"]);
}

export type PerpetualObservation={
 state:"ACKNOWLEDGED"|"OPEN"|"PARTIAL"|"FILLED"|"PARTIAL_CANCELLED"|"CANCELLED"|"REJECTED";
 exchangeOrderId:string;
 filled:string;
};

/** One request only. The caller must have committed a dispatch reservation.
 * Any exception means unknown outcome. Recovery must query the original ID. */
export async function sendPerpetualIoc(
 account:CentralizedPerpetualAccount,order:PerpetualOrder,fetcher:typeof fetch=fetch,
):Promise<PerpetualObservation>{
 terms(account,order);
 const reduceOnly=order.action==="CLOSE";
 let id:string;
 if(account.venue==="binance"){
  const ack=row(await writePerpetualOrderJson(account,{
   symbol:order.instrument,newClientOrderId:order.clientId,side:order.side,
   positionSide:"BOTH",type:"LIMIT",timeInForce:"IOC",price:order.limitPrice,quantity:order.quantity,
   reduceOnly:String(reduceOnly),newOrderRespType:"ACK",
  },fetcher));
  if(ack["symbol"]!==order.instrument||ack["clientOrderId"]!==order.clientId)throw Error("PERPETUAL_IDENTITY_UNVERIFIED");
  id=exchangeId(ack["orderId"]);
 }else if(account.venue==="bybit"){
  const ack=bybitResult(await writePerpetualOrderJson(account,{
   category:"linear",symbol:order.instrument,orderLinkId:order.clientId,side:order.side==="BUY"?"Buy":"Sell",
   positionIdx:0,orderType:"Limit",timeInForce:"IOC",price:order.limitPrice,qty:order.quantity,reduceOnly,
  },fetcher));
  if(ack["orderLinkId"]!==order.clientId)throw Error("PERPETUAL_IDENTITY_UNVERIFIED");
  const bybitId=ack["orderId"];
  if(typeof bybitId!=="string"||!/^[a-z0-9-]{1,64}$/i.test(bybitId))throw Error("PERPETUAL_ORDER_ID_UNVERIFIED");
  id=bybitId;
 }else{
  const ack=one(okxResult(await writePerpetualOrderJson(account,{
   instId:order.instrument,clOrdId:order.clientId,side:order.side.toLowerCase(),posSide:"net",
   tdMode:"isolated",ordType:"ioc",px:order.limitPrice,sz:order.quantity,reduceOnly,
  },fetcher)),"clOrdId",order.clientId);
  if(ack["sCode"]!=="0")throw Error("PERPETUAL_RESPONSE_UNVERIFIED");
  id=exchangeId(ack["ordId"]);
 }
 return {state:"ACKNOWLEDGED",exchangeOrderId:id,filled:"0"};
}

function observation(
 status:unknown,filled:unknown,id:string,knownId:string|null,order:PerpetualOrder,
):PerpetualObservation{
 if(knownId!==null&&id!==knownId)throw Error("PERPETUAL_IDENTITY_UNVERIFIED");
 const amount=text(filled), execution=units(amount), expected=units(order.quantity);
 if(execution===null||expected===null||execution<0n||execution>expected)throw Error("PERPETUAL_FILL_UNVERIFIED");
 let state:PerpetualObservation["state"];
 switch(status){
  case "NEW":case "New":case "live":
   if(execution!==0n)throw Error("PERPETUAL_FILL_UNVERIFIED");
   state="OPEN";break;
  case "FILLED":case "Filled":case "filled":
   if(execution!==expected)throw Error("PERPETUAL_FILL_UNVERIFIED");
   state="FILLED";break;
  case "PARTIALLY_FILLED":case "PartiallyFilled":case "partially_filled":
   if(execution<=0n||execution>=expected)throw Error("PERPETUAL_FILL_UNVERIFIED");
   state="PARTIAL";break;
  case "CANCELED":case "EXPIRED":case "EXPIRED_IN_MATCH":
  case "Cancelled":case "PartiallyFilledCanceled":case "canceled":
   if(execution===expected||(status==="PartiallyFilledCanceled"&&execution===0n))throw Error("PERPETUAL_FILL_UNVERIFIED");
   state=execution===0n?"CANCELLED":"PARTIAL_CANCELLED";break;
  case "REJECTED":case "Rejected":
   if(execution!==0n)throw Error("PERPETUAL_FILL_UNVERIFIED");
   state="REJECTED";break;
  default:throw Error("PERPETUAL_STATUS_UNVERIFIED");
 }
 return {state,exchangeOrderId:id,filled:amount};
}

export async function lookupPerpetualOrder(
 account:CentralizedPerpetualAccount,order:PerpetualOrder,knownId:string|null,fetcher:typeof fetch=fetch,
):Promise<PerpetualObservation>{
 terms(account,order);
 const qty=units(order.quantity);
 if(account.venue==="binance"){
  const result=row(await readPerpetualAccountJson(account,"/fapi/v1/order",{
   symbol:order.instrument,origClientOrderId:order.clientId,
  },fetcher));
  if(result["symbol"]!==order.instrument||result["clientOrderId"]!==order.clientId||result["side"]!==order.side||
     result["positionSide"]!=="BOTH"||result["reduceOnly"]!==(order.action==="CLOSE")||units(result["origQty"])!==qty)
   throw Error("PERPETUAL_IDENTITY_UNVERIFIED");
  return observation(result["status"],result["executedQty"],exchangeId(result["orderId"]),knownId,order);
 }
 if(account.venue==="bybit"){
  const query={category:"linear",symbol:order.instrument,orderLinkId:order.clientId};
  const bybitRows=async(path:string)=>{
   const result=bybitResult(await readPerpetualAccountJson(account,path,query,fetcher));
   if(result["category"]!=="linear")throw Error("PERPETUAL_IDENTITY_UNVERIFIED");
   return rows(result["list"]);
  };
  const current=await bybitRows("/v5/order/realtime");
  const result=one(current.length?current:await bybitRows("/v5/order/history"),"orderLinkId",order.clientId);
  const id=result["orderId"];
  if(result["symbol"]!==order.instrument||result["side"]!==(order.side==="BUY"?"Buy":"Sell")||
     result["positionIdx"]!==0||result["reduceOnly"]!==(order.action==="CLOSE")||units(result["qty"])!==qty||
     typeof id!=="string"||!/^[a-z0-9-]{1,64}$/i.test(id))throw Error("PERPETUAL_IDENTITY_UNVERIFIED");
  return observation(result["orderStatus"],result["cumExecQty"],id,knownId,order);
 }
 const query:Record<string,string>=knownId?{instId:order.instrument,ordId:knownId}:{instId:order.instrument,clOrdId:order.clientId};
 const result=one(okxResult(await readPerpetualAccountJson(account,"/api/v5/trade/order",query,fetcher)),"clOrdId",order.clientId);
 if(result["instId"]!==order.instrument||result["side"]!==order.side.toLowerCase()||
    result["posSide"]!=="net"||result["tdMode"]!=="isolated"||
    result["reduceOnly"]!==String(order.action==="CLOSE")||units(result["sz"])!==qty)
  throw Error("PERPETUAL_IDENTITY_UNVERIFIED");
 return observation(result["state"],result["accFillSz"],exchangeId(result["ordId"]),knownId,order);
}

export async function fetchBinancePerpetualRisk(
 account:CentralizedPerpetualAccount,market:PerpetualMarket,fetcher:typeof fetch=fetch,
):Promise<BinancePerpetualRisk>{
 if(account.venue!=="binance"||market.venue!=="binance")throw Error("PERPETUAL_ACCOUNT_MISMATCH");
 const observedAt=Date.now(), symbol=market.instrument;
 const get=(path:string,query:Record<string,string>={})=>readPerpetualAccountJson(account,path,query,fetcher);
 const [mode,balance,positions,pending,brackets,fee,positionMode,configs,conditional]=await Promise.all([
  get("/fapi/v1/multiAssetsMargin"),get("/fapi/v3/balance"),get("/fapi/v3/positionRisk",{symbol}),
  get("/fapi/v1/openOrders"),get("/fapi/v1/leverageBracket",{symbol}),
  fetchPerpetualTakerFee(market,account,fetcher),get("/fapi/v1/positionSide/dual"),
  get("/fapi/v1/symbolConfig",{symbol}),get("/fapi/v1/openAlgoOrders",{symbol}),
 ]);
 const positionRows=rows(positions);
 if(positionRows.some(x=>x["symbol"]!==symbol||x["positionSide"]!=="BOTH")||positionRows.length>1)
  throw Error("PERPETUAL_POSITION_UNVERIFIED");
 const tier=Array.isArray(brackets)?one(rows(brackets),"symbol",symbol):row(brackets);
 if(tier["symbol"]!==symbol||(tier["notionalCoef"]!==undefined&&tier["notionalCoef"]!==1))
  throw Error("PERPETUAL_BRACKET_UNVERIFIED");
 const multi=row(mode)["multiAssetsMargin"], hedge=row(positionMode)["dualSidePosition"];
 const config=one(rows(configs),"symbol",symbol);
 const autoAdd=config["isAutoAddMargin"], marginMode=config["marginType"];
 if(typeof multi!=="boolean"||typeof hedge!=="boolean"||typeof autoAdd!=="boolean"||
    (marginMode!=="ISOLATED"&&marginMode!=="CROSSED"))
  throw Error("PERPETUAL_ACCOUNT_UNVERIFIED");
 const tierDecimal=(value:unknown)=>text(typeof value==="number"?String(value):value);
 return {
  instrument:symbol,observedAt,isolated:marginMode==="ISOLATED",oneWay:!hedge,
  autoAddMargin:autoAdd,multiAsset:multi,leverage:integer(config["leverage"]),
  availableUsdt:text(one(rows(balance),"asset","USDT")["availableBalance"]),
  position:positionRows.length?text(row(positionRows[0])["positionAmt"]):"0",
  openOrders:rows(pending).length+rows(conditional).length,takerFeeBps:fee,notionalLimit:text(config["maxNotionalValue"]),
  tiers:rows(tier["brackets"]).map(b=>({
   floor:tierDecimal(b["notionalFloor"]),cap:tierDecimal(b["notionalCap"]),
   maintenanceRate:tierDecimal(b["maintMarginRatio"]),maxLeverage:integer(b["initialLeverage"]),
  })),
 };
}
