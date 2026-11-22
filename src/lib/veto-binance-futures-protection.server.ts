import "@tanstack/react-start/server-only";
import {formatPerpetualDecimal as decimal,parsePerpetualDecimal as units} from "../domain/veto-charts-perpetual-risk.ts";
import {
 fetchPerpetualMarket,readPerpetualAccountJson,writeBinanceFuturesAlgo,type CentralizedPerpetualAccount,
} from "./veto-charts-perpetual-markets.server.ts";

type Base="BTC"|"ETH"|"SOL";
type Kind="STOP"|"TAKE";
type Direction="BUY"|"SELL";
type Leg={
 id:string; clientId:string; kind:Kind; state:"PLANNED"|"SENDING"|"OPEN"|"CANCELLING"|"ENDED";
 trigger:string|null; venueId:string|null; childId:string|null; settled:boolean; quantity:string;
};
export type ProtectionWork={
 id:string; lease:string; ownerId:string; accountId:string; fingerprint:string; base:Base;
 entrySide:Direction; quantity:string; stopPrice:string; entryPrice:string|null; takeBps:number;
 closedQuantity:string; generation:number; legs:Leg[];
};
type Queue={
 take():Promise<ProtectionWork|null>;
 update(work:ProtectionWork,step:"send"|"observe"|"cancel"|"child"|"defer"|"complete"|"rearm",payload:object):Promise<boolean>;
};
type Row=Record<string,unknown>;
function row(value:unknown):Row{
 if(!value||typeof value!=="object"||Array.isArray(value))throw Error("PROTECTION_RESPONSE_INVALID");
 return value as Row;
}
function venueId(value:unknown){
 const id=typeof value==="number"&&Number.isSafeInteger(value)?String(value):value;
 if(typeof id!=="string"||!/^[1-9][0-9]{0,23}$/.test(id))throw Error("PROTECTION_VENUE_ID_INVALID");
 return id;
}
const orderType=(kind:Kind)=>kind==="STOP"?"STOP_MARKET":"TAKE_PROFIT_MARKET";
const exitSide=(side:Direction)=>side==="BUY"?"SELL":"BUY";
const optionalId=(value:unknown)=>value===""||value==="0"||value===0||value==null?null:venueId(value);
const terminalChild=new Set(["FILLED","CANCELED","EXPIRED","EXPIRED_IN_MATCH","REJECTED"]);
const terminalAlgo=new Set(["CANCELED","EXPIRED","REJECTED","FINISHED"]);
const liveAlgo=new Set(["NEW","TRIGGERING","TRIGGERED"]);
const positive=(value:unknown)=>{
 const amount=units(value);
 if(amount===null||amount<=0n)throw Error("PROTECTION_DECIMAL_INVALID");
 return amount;
};

function observeAlgo(work:ProtectionWork,leg:Leg,value:unknown){
 const data=row(value), id=venueId(data["algoId"]), status=data["algoStatus"];
 const child=optionalId(data["actualOrderId"]);
 if(data["clientAlgoId"]!==leg.clientId||data["symbol"]!==work.base+"USDT"||
    data["orderType"]!==orderType(leg.kind)||data["algoType"]!=="CONDITIONAL"||
    data["side"]!==exitSide(work.entrySide)||data["positionSide"]!=="BOTH"||
    data["workingType"]!=="MARK_PRICE"||data["reduceOnly"]!==true||data["closePosition"]!==false||
    positive(data["quantity"])!==positive(leg.quantity)||positive(data["triggerPrice"])!==positive(leg.trigger)||
    leg.venueId!==null&&id!==leg.venueId||leg.childId!==null&&child!==leg.childId||
    typeof status!=="string"||!liveAlgo.has(status)&&!terminalAlgo.has(status)||
    (status==="NEW"&&child!==null)||(status==="FINISHED"&&child===null))
  throw Error("PROTECTION_ORDER_UNVERIFIED");
 return {leg:leg.id,venueId:id,childId:child,status};
}

async function position(account:CentralizedPerpetualAccount,symbol:string,fetcher:typeof fetch){
 const began=Date.now();
 const data=await readPerpetualAccountJson(account,"/fapi/v3/positionRisk",{symbol},fetcher);
 if(!Array.isArray(data)||data.length>1)throw Error("PROTECTION_POSITION_UNVERIFIED");
 if(data.length===0)return {quantity:0n,began};
 const item=row(data[0]), quantity=units(item["positionAmt"]);
 if(item["symbol"]!==symbol||item["positionSide"]!=="BOTH"||quantity===null)
  throw Error("PROTECTION_POSITION_UNVERIFIED");
 return {quantity,began};
}

function takeTrigger(entry:bigint,tick:bigint,bps:number,side:Direction){
 if(!Number.isInteger(bps)||bps<10||bps>10000)throw Error("PROTECTION_TAKE_INVALID");
 const denominator=tick*10000n;
 const target=entry*BigInt(side==="BUY"?10000+bps:10000-bps);
 return (side==="BUY"?(target+denominator-1n)/denominator:target/denominator)*tick;
}

/** Reconcile filled entries even after customer Pause, Stop or Emergency Stop.
 * Only the persisted lease can authorize a new protective request. */
export async function runBinanceFuturesProtectionTick(
 {queue,account,enabled,fetcher=fetch}:{
  queue:Queue;account(work:ProtectionWork):Promise<CentralizedPerpetualAccount|null>;
  enabled:boolean;fetcher?:typeof fetch;
 },
){
 const work=await queue.take();
 if(!work)return "IDLE";
 const update=async(step:Parameters<Queue["update"]>[1],payload:object,state:string)=>
  await queue.update(work,step,payload)?state:"PROTECTION_LEASE_LOST";
 const defer=(reason:string)=>update("defer",{reason},reason);
 try{
  const credentials=await account(work);
  if(!credentials||credentials.venue!=="binance")return defer("PROTECTION_ACCOUNT_UNAVAILABLE");
  const symbol=work.base+"USDT", quantity=positive(work.quantity);
  const closed=units(work.closedQuantity);
  if(!/^(BTC|ETH|SOL)USDT$/.test(symbol)||!["BUY","SELL"].includes(work.entrySide)||
     work.legs.length!==2||!work.legs.every(leg=>/^[a-f0-9]{32}$/.test(leg.clientId))||
     closed===null||closed<0n||closed>quantity)throw Error("PROTECTION_JOB_INVALID");
  const stop=work.legs.find(leg=>leg.kind==="STOP"),take=work.legs.find(leg=>leg.kind==="TAKE");
  if(!stop||!take||positive(stop.quantity)!==positive(take.quantity)||
     !Number.isInteger(work.generation)||work.generation<1||work.generation>20)
   throw Error("PROTECTION_JOB_INVALID");
  const generationQty=positive(stop.quantity), remaining=quantity-closed;
  const read=(path:string,params:Record<string,string>)=>readPerpetualAccountJson(credentials,path,params,fetcher);
  const lookup=(leg:Leg)=>read("/fapi/v1/algoOrder",{clientAlgoId:leg.clientId});

  const uncertain=work.legs.find(leg=>leg.state==="SENDING"||leg.state==="CANCELLING");
  if(uncertain){
   const receipt=observeAlgo(work,uncertain,await lookup(uncertain));
   return update("observe",receipt,"PROTECTION_RECONCILED");
  }
  const pendingChild=work.legs.find(leg=>leg.state==="ENDED"&&leg.childId&&!leg.settled);
  if(pendingChild){
   const data=row(await read("/fapi/v1/order",{symbol,orderId:pendingChild.childId!}));
   const filled=units(data["executedQty"]);
   if(data["symbol"]!==symbol||venueId(data["orderId"])!==pendingChild.childId||
      data["side"]!==exitSide(work.entrySide)||data["positionSide"]!=="BOTH"||data["reduceOnly"]!==true||
      data["origType"]!==orderType(pendingChild.kind)||positive(data["origQty"])!==generationQty||
      filled===null||filled<0n||filled>generationQty)
    throw Error("PROTECTION_CHILD_UNVERIFIED");
   if(!terminalChild.has(String(data["status"])))return defer("PROTECTION_CHILD_PENDING");
   if((data["status"]==="FILLED")!==(filled===generationQty)||data["status"]==="REJECTED"&&filled!==0n)
    throw Error("PROTECTION_CHILD_UNVERIFIED");
   return update("child",{leg:pendingChild.id,childId:pendingChild.childId,filled:decimal(filled)},
    "PROTECTION_CHILD_RECONCILED");
  }
  if(remaining<generationQty){
   const actual=await position(credentials,symbol,fetcher);
   if(actual.quantity!==(work.entrySide==="BUY"?remaining:-remaining))return defer("PROTECTION_POSITION_MISMATCH");
   const sibling=work.legs.find(leg=>leg.state==="OPEN");
   if(!sibling){
    if(remaining===0n){
     if(await queue.update(work,"complete",{observedAt:actual.began}))return "PROTECTION_COMPLETE";
     return defer("PROTECTION_AWAITING_FILL_EVIDENCE");
    }
    if(!enabled)return defer("PROTECTION_WRITE_DISABLED");
    if(work.generation>=20)return defer("PROTECTION_RESIDUAL_LIMIT");
    if(await queue.update(work,"rearm",{observedAt:actual.began,remaining:decimal(remaining)}))return "PROTECTION_RESIDUAL_REARMED";
    return defer("PROTECTION_AWAITING_FILL_EVIDENCE");
   }
   const current=observeAlgo(work,sibling,await lookup(sibling));
   if(current.status!=="NEW")return update("observe",current,"PROTECTION_RECONCILED");
   if(!enabled)return defer("PROTECTION_WRITE_DISABLED");
   let validUntil=actual.began+5000;
   if(remaining>0n){
    // Leave the existing sibling at the venue if the residual cannot be
    // protected at the original stop price without an immediately triggering order.
    const market=await fetchPerpetualMarket("binance",work.base,fetcher);
    const stopPrice=positive(work.stopPrice), mark=positive(market.markPrice);
    if(work.entrySide==="BUY"?stopPrice>=mark:stopPrice<=mark)
     return defer("PROTECTION_TRIGGER_ALREADY_CROSSED");
    const minimum=positive(market.minimumQuantity), step=positive(market.quantityStep);
    if(remaining<minimum||remaining%step!==0n||stopPrice%positive(market.priceTick)!==0n)
     return defer("PROTECTION_RESIDUAL_BELOW_VENUE_MINIMUM");
    validUntil=Math.min(validUntil,market.observedAt+5000);
   }
   if(Date.now()>=validUntil)return defer("PROTECTION_POSITION_STALE");
   if(!await queue.update(work,"cancel",{leg:sibling.id,validUntil,remaining:decimal(remaining)}))
    return "PROTECTION_LEASE_LOST";
   if(Date.now()>=validUntil)return update("defer",{leg:sibling.id,unsent:"cancel",reason:"PROTECTION_POSITION_STALE"},"PROTECTION_POSITION_STALE");
   await writeBinanceFuturesAlgo(credentials,"DELETE",{clientAlgoId:sibling.clientId},fetcher);
   return "PROTECTION_CANCEL_SUBMITTED";
  }
  if(remaining!==generationQty)throw Error("PROTECTION_GENERATION_UNVERIFIED");
  const leg=stop.state==="PLANNED"?stop:
   stop.state==="OPEN"&&take.state==="PLANNED"&&work.entryPrice?take:null;
  if(leg&&enabled){
   const [market,actual,conditional,standard,mode]=await Promise.all([
    fetchPerpetualMarket("binance",work.base,fetcher),
    position(credentials,symbol,fetcher),
    read("/fapi/v1/openAlgoOrders",{symbol}),read("/fapi/v1/openOrders",{symbol}),
    read("/fapi/v1/positionSide/dual",{}),
   ]);
   const expected=work.entrySide==="BUY"?remaining:-remaining;
   if(actual.quantity!==expected)return defer("PROTECTION_POSITION_MISMATCH");
   if(row(mode)["dualSidePosition"]!==false||!Array.isArray(standard)||standard.length!==0||!Array.isArray(conditional))
    return defer("PROTECTION_VENUE_STATE_INVALID");
   if(leg.kind==="STOP"&&conditional.length!==0||leg.kind==="TAKE"&&(conditional.length!==1||
      observeAlgo(work,stop,conditional[0]).status!=="NEW"))
    return defer("PROTECTION_VENUE_STATE_INVALID");
   const validUntil=Math.min(market.observedAt,actual.began)+5000;
   if(Date.now()>=validUntil)return defer("PROTECTION_POSITION_STALE");
   if(remaining<positive(market.minimumQuantity)||remaining>positive(market.maximumQuantity)||
      remaining%positive(market.quantityStep)!==0n)return defer("PROTECTION_RESIDUAL_BELOW_VENUE_MINIMUM");
   const tick=positive(market.priceTick), mark=positive(market.markPrice);
   const trigger=leg.kind==="STOP"?positive(work.stopPrice):takeTrigger(positive(work.entryPrice),tick,work.takeBps,work.entrySide);
   const belowMark=(leg.kind==="STOP")===(work.entrySide==="BUY");
   if(trigger<=0n||trigger%tick!==0n||(belowMark?trigger>=mark:trigger<=mark))
    return defer("PROTECTION_TRIGGER_ALREADY_CROSSED");
   const price=decimal(trigger);
   if(!await queue.update(work,"send",{leg:leg.id,trigger:price,validUntil}))return "PROTECTION_LEASE_LOST";
   if(Date.now()>=validUntil)return update("defer",{leg:leg.id,unsent:"send",reason:"PROTECTION_POSITION_STALE"},"PROTECTION_POSITION_STALE");
   const ack=await writeBinanceFuturesAlgo(credentials,"POST",{
    clientAlgoId:leg.clientId,symbol,algoType:"CONDITIONAL",type:orderType(leg.kind),
    side:exitSide(work.entrySide),positionSide:"BOTH",quantity:leg.quantity,reduceOnly:"true",
    workingType:"MARK_PRICE",triggerPrice:price,
   },fetcher);
   return update("observe",observeAlgo(work,{...leg,trigger:price},ack),"PROTECTION_ACKNOWLEDGED");
  }
  const active=work.legs.filter(leg=>leg.state==="OPEN");
  if(active.length){
   const receipts=await Promise.allSettled(active.map(async item=>observeAlgo(work,item,await lookup(item))));
   const changed=receipts.find(result=>result.status==="fulfilled"&&result.value.status!=="NEW");
   if(changed?.status==="fulfilled")return update("observe",changed.value,"PROTECTION_RECONCILED");
   if(receipts.some(result=>result.status==="rejected"))return defer("PROTECTION_RECONCILIATION_PENDING");
   const actual=await position(credentials,symbol,fetcher);
   if(actual.quantity!==(work.entrySide==="BUY"?remaining:-remaining))return defer("PROTECTION_POSITION_MISMATCH");
  }
  return defer(active.length===2?"PROTECTION_ACTIVE":leg&&!enabled?"PROTECTION_WRITE_DISABLED":"PROTECTION_INCOMPLETE");
 }catch{
  return defer("PROTECTION_RECONCILIATION_PENDING");
 }
}
