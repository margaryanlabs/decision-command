import "@tanstack/react-start/server-only";
import {createHash} from "node:crypto";
import {evaluatePaperHypothesis} from "../../supabase/functions/veto-chart-paper-worker/strategy.ts";
import {captureBinanceHelixSnapshot} from "../domain/veto-helix-binance-feed.ts";
import {evaluateHelixResearch} from "../domain/veto-helix-research.ts";
import {admitBinancePerpetualOrder,type PerpetualOrder} from "../domain/veto-charts-perpetual-execution.ts";
import {formatPerpetualDecimal as decimal,parsePerpetualDecimal as units,PERPETUAL_DECIMAL_SCALE as S}
 from "../domain/veto-charts-perpetual-risk.ts";
import {fetchBinancePerpetualRisk} from "./veto-charts-perpetual-orders.server.ts";
import {fetchPerpetualMarket,readBinanceFuturesSignalJson,type CentralizedPerpetualAccount}
 from "./veto-charts-perpetual-markets.server.ts";

const catalog={
 VELOCITY:"MOMENTUM",RANGE_BREAK:"BREAKOUT",MEAN_RETURN:"MEAN_REVERSION",GUARDED_FUSION:"VETO_GUARDED",
} as const;
type Strategy="HELIX"|keyof typeof catalog;
export const FUTURES_CATALOG_VERSION="VETO_CATALOG_USDM_V1";
export const FUTURES_HELIX_VERSION="HELIX_RESEARCH_V1";
export type StrategyWork={
 runId:string;lease:string;ownerId:string;accountId:string;fingerprint:string;revision:number;
 base:"BTC"|"ETH"|"SOL";strategy:Strategy;version:string;
 equity:string;capital:string;maxNotional:string;maxRisk:string;stopBps:number;leverage:number;
};
type Decision={
 barClosedAt:number|null;reason:string;order?:PerpetualOrder;
};

async function catalogSignal(work:StrategyWork,fetcher:typeof fetch){
 if(work.strategy==="HELIX")throw Error("STRATEGY_MISMATCH");
 const [candles,depth]=await Promise.all([
  readBinanceFuturesSignalJson(work.base,"klines",fetcher),
  readBinanceFuturesSignalJson(work.base,"depth",fetcher),
 ]);
 const now=Date.now();
 if(!Array.isArray(candles)||candles.length<23||candles.length>25||
    !depth||typeof depth!=="object"||Array.isArray(depth))throw Error("STRATEGY_SOURCE_INVALID");
 const bars=candles.flatMap(raw=>{
  if(!Array.isArray(raw)||raw.length<7||!Number.isSafeInteger(raw[6]))throw Error("STRATEGY_SOURCE_INVALID");
  if(raw[6]>now-1500)return [];
  return [{t:raw[0],T:raw[6],o:Number(raw[1]),h:Number(raw[2]),l:Number(raw[3]),c:Number(raw[4])}];
 });
 const d=depth as Record<string,unknown>;
 const level=(side:unknown)=>{
  if(!Array.isArray(side)||side.length<1||side.length>20)throw Error("STRATEGY_BOOK_INVALID");
  return side.map(raw=>{
   if(!Array.isArray(raw)||raw.length<2||
     (units(raw[0])??0n)<=0n||(units(raw[1])??0n)<=0n)throw Error("STRATEGY_BOOK_INVALID");
   return {price:Number(raw[0]),quantity:Number(raw[1]),priceText:String(raw[0])};
  });
 };
 const bids=level(d["bids"]),asks=level(d["asks"]), bid=bids[0]!,ask=asks[0]!;
 const stamp=d["T"], close=bars.at(-1)?.T;
 if(typeof stamp!=="number"||!Number.isSafeInteger(stamp)||stamp>now||now-stamp>5000||
    !close||now-close>65000||ask.price<=bid.price||
    (ask.price-bid.price)/((bid.price+ask.price)/2)>0.0012||
    bids.some((b,i)=>i>0&&b.price>=bids[i-1]!.price)||
    asks.some((b,i)=>i>0&&b.price<=asks[i-1]!.price))throw Error("STRATEGY_BOOK_INVALID");
 const signal=evaluatePaperHypothesis(catalog[work.strategy],(bid.price+ask.price)/2,bars,now,{
  observedAt:stamp,bid:bid.price,ask:ask.price,bidSize:bid.quantity,askSize:ask.quantity,
  bidDepthUsd:bids.reduce((sum,row)=>sum+row.price*row.quantity,0),
  askDepthUsd:asks.reduce((sum,row)=>sum+row.price*row.quantity,0),
 });
 return {barClosedAt:close+1,reason:signal.reason,
  // SELL in the source strategy is a long exit signal. Never invert it into a short.
  side:signal.signal==="BUY"?"BUY" as const:null,
  quote:ask.priceText,observedAt:stamp,researchStop:null,rawRisk:null,rawNotional:null};
}

const min=(a:bigint,b:bigint)=>a<b?a:b;
const max=(a:bigint,b:bigint)=>a>b?a:b;
const abs=(x:bigint)=>x<0n?-x:x;
const ceil=(a:bigint,b:bigint)=>(a+b-1n)/b;
const numberDecimal=(value:number)=>value.toFixed(12);
function positive(value:unknown){
 const parsed=units(value);
 if(parsed===null||parsed<=0n)throw Error("STRATEGY_TERMS_INVALID");
 return parsed;
}
const candidateId=(work:StrategyWork,bar:number)=>createHash("sha256")
 .update([work.runId,work.version,bar].join(":")).digest("hex").slice(0,32);

/** A strategy produces a proposal. The ordinary execution worker runs fresh
 * venue preflight and the database risk/consent check again before any POST. */
export async function generateBinanceFuturesDecision(
 work:StrategyWork,account:CentralizedPerpetualAccount,fetcher:typeof fetch=fetch,
):Promise<Decision>{
 if(account.venue!=="binance"||work.version!==(work.strategy==="HELIX"?FUTURES_HELIX_VERSION:FUTURES_CATALOG_VERSION)||
    !["BTC","ETH","SOL"].includes(work.base)||!Number.isInteger(work.stopBps)||work.stopBps<10||work.stopBps>3000)
  return {barClosedAt:null,reason:"STRATEGY_VERSION_UNAVAILABLE"};
 const market=await fetchPerpetualMarket("binance",work.base,fetcher);
 const risk=await fetchBinancePerpetualRisk(account,market,fetcher);
 const equity=min(positive(work.equity),positive(work.capital));
 const signal=work.strategy==="HELIX"?await (async()=>{
  const {frame}=await captureBinanceHelixSnapshot(work.base,Number(decimal(equity)),Date.now,fetcher);
  const verdict=evaluateHelixResearch({...frame,costs:{...frame.costs,feeBpsPerSide:Number(risk.takerFeeBps)}});
  const bar=frame.fourHour.at(-1)!.openTime+14400000;
  const eligible=frame.asOf-bar<=120000&&verdict.side!==null&&
   verdict.riskBudgetUsd!==null&&verdict.maximumNotionalUsd!==null&&verdict.invalidation!==null;
  return {barClosedAt:bar,reason:eligible?verdict.reason:
   frame.asOf-bar>120000?"STRATEGY_BAR_TOO_OLD":verdict.reason,
   side:eligible?(verdict.side==="LONG"?"BUY" as const:"SELL" as const):null,
   quote:numberDecimal(verdict.side==="SHORT"?frame.book.bid:frame.book.ask),observedAt:frame.book.observedAt,
   researchStop:verdict.invalidation===null?null:numberDecimal(verdict.invalidation),
   rawRisk:verdict.riskBudgetUsd===null?null:numberDecimal(verdict.riskBudgetUsd),
   rawNotional:verdict.maximumNotionalUsd===null?null:numberDecimal(verdict.maximumNotionalUsd)};
 })():await catalogSignal(work,fetcher);
 const reject=(reason:string):Decision=>({barClosedAt:signal.barClosedAt,reason});
 if(signal.side===null)return reject(signal.reason);
 const now=Date.now();
 if(signal.observedAt>now||now-signal.observedAt>5000)return reject("STRATEGY_BOOK_STALE");

 const side=signal.side,buy=side==="BUY",tick=positive(market.priceTick),step=positive(market.quantityStep);
 const quote=positive(signal.quote),mark=positive(market.markPrice);
 // Keep the IOC cap to three basis points of the observed best quote.
 const limit=(buy?quote*10003n/(10000n*tick):ceil(quote*9997n,10000n*tick))*tick;
 const mandateStop=(buy?ceil(limit*BigInt(10000-work.stopBps),10000n*tick):
  limit*BigInt(10000+work.stopBps)/(10000n*tick))*tick;
 const researchStop=signal.researchStop===null?null:positive(signal.researchStop);
 const stop=researchStop===null?mandateStop:(buy?ceil(researchStop,tick):researchStop/tick)*tick;
 if(limit<=0n||stop<=0n||buy&&stop<mandateStop||!buy&&stop>mandateStop)
  return reject("STRATEGY_STOP_OUTSIDE_MANDATE");

 const stress=buy?stop-ceil(stop*50n,10000n):stop+ceil(stop*50n,10000n);
 if(stress<=0n)return reject("STRATEGY_INVALID_STRESS_PRICE");
 const high=max(max(mark,limit),stress),fee=units(risk.takerFeeBps),funding=units(market.fundingRate);
 const available=units(risk.availableUsdt), leverage=BigInt(work.leverage);
 if(fee===null||fee<0n||funding===null||available===null||available<=0n||leverage<1n)
  return reject("STRATEGY_COSTS_UNVERIFIED");
 const maxLoss=min(positive(work.maxRisk),signal.rawRisk===null?positive(work.maxRisk):positive(signal.rawRisk));
 const cap=min(min(positive(work.maxNotional),equity*leverage),positive(risk.notionalLimit));
 const maxNotional=signal.rawNotional===null?cap:min(cap,positive(signal.rawNotional));
 const costPerBase=ceil((limit+stress)*fee,S*10000n)+ceil(high*abs(funding),S);
 const lossPerBase=abs(limit-stress)+costPerBase;
 const marginPerBase=ceil(limit,leverage)+costPerBase;
 const rawQuantity=min(min(maxNotional*S/high,(maxLoss-3n)*S/lossPerBase),
  min((available-3n)*S/marginPerBase,positive(market.maximumQuantity)));
 const quantity=rawQuantity/step*step;
 if(quantity<=0n)return reject("STRATEGY_SIZE_BELOW_MINIMUM");
 const order:PerpetualOrder={
  clientId:candidateId(work,signal.barClosedAt),instrument:market.instrument,action:"OPEN",side,quantity:decimal(quantity),
  limitPrice:decimal(limit),stopPrice:decimal(stop),leverage:work.leverage,maxNotional:decimal(maxNotional),
  maxLoss:decimal(maxLoss),expiresAt:now+15000,
 };
 const preflight=admitBinancePerpetualOrder(order,market,risk,now);
 return preflight.ok?{barClosedAt:signal.barClosedAt,reason:signal.reason,order}:reject(preflight.code);
}
