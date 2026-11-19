import {parsePerpetualDecimal as units,PERPETUAL_DECIMAL_SCALE as S,type PerpetualMarket} from "./veto-charts-perpetual-risk.ts";

export type PerpetualOrder = {
  clientId:string;
  instrument:string;
  side:"BUY"|"SELL";
  action:"OPEN"|"CLOSE";
  quantity:string;
  limitPrice:string;
  stopPrice:string|null;
  leverage:number;
  maxNotional:string;
  maxLoss:string;
  expiresAt:number;
};

export type BinancePerpetualRisk = {
  instrument:string;
  observedAt:number;
  isolated:boolean;
  oneWay:boolean;
  autoAddMargin:boolean;
  multiAsset:boolean;
  leverage:number;
  availableUsdt:string;
  position:string;
  openOrders:number;
  takerFeeBps:string;
  notionalLimit:string;
  tiers:ReadonlyArray<{floor:string;cap:string;maintenanceRate:string;maxLeverage:number}>;
};

const abs=(x:bigint)=>x<0n?-x:x;
const ceil=(x:bigint,d:bigint)=>(x+d-1n)/d;
const positive=(x:unknown)=>{const parsed=units(x);return parsed!==null&&parsed>0n?parsed:null;};

/** A preview is never accepted in place of signed, fresh account and market evidence. */
export function admitBinancePerpetualOrder(order:PerpetualOrder,market:PerpetualMarket,risk:BinancePerpetualRisk,now:number) {
  const reject=(code:string)=>({ok:false,code} as const);
  if(market.venue!=="binance"||order.instrument!==market.instrument||risk.instrument!==market.instrument||
     !Number.isSafeInteger(now)||!Number.isSafeInteger(order.expiresAt)||order.expiresAt<=now||
     [market.observedAt,risk.observedAt].some(t=>!Number.isSafeInteger(t)||t>now||now-t>5_000))
    return reject("STALE_OR_WRONG_INSTRUMENT");
  if(!risk.isolated||!risk.oneWay||risk.autoAddMargin||risk.multiAsset||
     !Number.isSafeInteger(risk.openOrders)||risk.openOrders!==0||risk.leverage!==order.leverage||
     !Number.isSafeInteger(order.leverage)||order.leverage<1)
    return reject("ACCOUNT_MODE_OR_ORDERS");
  if(!/^[a-f0-9]{32}$/.test(order.clientId)||(order.side!=="BUY"&&order.side!=="SELL")||
     (order.action!=="OPEN"&&order.action!=="CLOSE"))return reject("INVALID_INTENT");

  const mark=positive(market.markPrice),tick=positive(market.priceTick);
  const qty=positive(order.quantity),step=positive(market.quantityStep),limit=positive(order.limitPrice);
  const minQty=positive(market.minimumQuantity),maxQty=positive(market.maximumQuantity),pos=units(risk.position);
  if(!mark||!tick||!qty||!step||!limit||!minQty||!maxQty||pos===null||
     qty<minQty||qty>maxQty||qty%step!==0n||limit%tick!==0n)
    return reject("VENUE_INCREMENT_OR_SIZE");
  if(abs(limit-mark)*10000n>mark*30n)return reject("PRICE_BAND");
  if(order.action==="CLOSE"){
    if(pos===0n||qty>abs(pos)||order.stopPrice!==null||(pos>0n?order.side!=="SELL":order.side!=="BUY"))
      return reject("NOT_REDUCING_CONFIRMED_POSITION");
    // Closing an existing position does not require buying power or a new entry budget.
    return {ok:true,reduceOnly:true,validUntil:Math.min(order.expiresAt,risk.observedAt+5_000,market.observedAt+5_000)} as const;
  }
  if(pos!==0n)return reject("EXISTING_POSITION");

  const stop=positive(order.stopPrice),maxNotional=positive(order.maxNotional),maxLoss=positive(order.maxLoss);
  const notionalLimit=positive(risk.notionalLimit),available=units(risk.availableUsdt);
  const minimum=positive(market.minimumNotional),fee=units(risk.takerFeeBps),funding=units(market.fundingRate);
  if(!stop||stop%tick!==0n||(order.side==="BUY"?stop>=limit||stop>=mark:stop<=limit||stop<=mark)||
     !maxNotional||!maxLoss||!notionalLimit||available===null||available<=0n||!minimum||
     fee===null||fee<0n||fee>100n*S||funding===null||abs(funding)>S/10n||
     !Number.isSafeInteger(market.fundingObservedAt)||market.fundingObservedAt>now||now-market.fundingObservedAt>120_000||
     market.quantityUnit!=="BASE"||units(market.basePerUnit)!==S)
    return reject("RISK_INPUT_UNVERIFIED");
  const stress=order.side==="BUY"?stop-ceil(stop*50n,10000n):stop+ceil(stop*50n,10000n);
  if(stress<=0n)return reject("RISK_INPUT_UNVERIFIED");
  const high=mark>stress?(mark>limit?mark:limit):(stress>limit?stress:limit);
  const notional=ceil(high*qty,S);
  if(limit*qty<minimum*S||notional>maxNotional||notional>notionalLimit)return reject("NOTIONAL_LIMIT");
  const tiers=risk.tiers.filter(t=>{
    const floor=units(t.floor), cap=positive(t.cap);
    return floor!==null&&floor>=0n&&cap!==null&&cap>floor&&notional>=floor&&notional<cap;
  });
  const tier=tiers[0];
  const maintenance=units(tier?.maintenanceRate);
  if(tiers.length!==1||!tier||maintenance===null||maintenance<=0n||maintenance>=S||
     !Number.isSafeInteger(tier.maxLeverage)||order.leverage>tier.maxLeverage)
    return reject("BRACKET_UNVERIFIED");
  const cost=ceil((limit+stress)*qty*fee,S*S*10000n)+ceil(high*qty*abs(funding),S*S);
  const loss=ceil(abs(limit-stress)*qty,S)+cost;
  const initial=ceil(limit*qty,S*BigInt(order.leverage));
  // Full bracket maintenance without the cumulative deduction deliberately
  // overstates required equity. The extra 0.5% reserve is a pilot risk buffer.
  const maintenanceBuffer=ceil(high*qty*maintenance,S*S)+ceil(notional*50n,10000n);
  if(loss>maxLoss||initial+cost>available||loss+maintenanceBuffer>=initial)
    return reject("MARGIN_LOSS_OR_LIQUIDATION_BUFFER");
  return {ok:true,reduceOnly:false,validUntil:Math.min(order.expiresAt,risk.observedAt+5_000,market.observedAt+5_000)} as const;
}
