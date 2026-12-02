/**
 * VETO Charts exact-decimal exchange trading rules (spot-only).
 * Never round user quantities or prices silently. Rejections are fail-closed.
 * Quantized BigInt prevents floating-point step/tick drift.
 */
export type VenueSpotRules={
 venue:"binance"|"bybit"|"okx"; symbol:string; status:"TRADING";
 tickSize:string; quantityStep:string; minQuantity:string;
 maxQuantity:string|null; minNotional:string;
 maxNotional:string|null; minPrice:string|null; maxPrice:string|null;
 observedAt:number;
};
export type SpotRulesCheck={ok:true}|{ok:false;code:string};
const DECIMAL=/^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/;
const ALLOWED=new Set(["BTCUSDT","ETHUSDT","SOLUSDT"]);
function normalized(value:unknown):string|null{
 if(typeof value!=="string"||!DECIMAL.test(value))return null;
 const digits=value.replace(".","").replace(/^0+/,"");
 if(digits.length>32)return null;
 return value;
}
function decimalPlaces(s:string){return s.split(".")[1]?.length??0;}
function units(raw:string,scale:number):bigint{
 const [a,b=""]=raw.split(".");
 return BigInt((a||"0")+(b.padEnd(scale,"0")));
}
const rejection=(code:string):SpotRulesCheck=>({ok:false,code});
/** sourceTimestamp must be fetched recently and never in the future */
export function assessSpotVenueRules(
 order:{venue:string;symbol:string;quantity:string;limitPrice:string},
 rules:VenueSpotRules,now:number,
):SpotRulesCheck{
 if(!ALLOWED.has(order.symbol)||order.symbol!==rules.symbol||order.venue!==rules.venue||
    rules.status!=="TRADING")return rejection("MARKET_NOT_TRADING");
 if(!Number.isSafeInteger(now)||!Number.isSafeInteger(rules.observedAt)||
    rules.observedAt>now||now-rules.observedAt>10_000)
  return rejection("MARKET_RULES_STALE");
 const items=[order.quantity,order.limitPrice,rules.tickSize,rules.quantityStep,
  rules.minQuantity,rules.minNotional,
  rules.maxQuantity,rules.maxNotional,rules.minPrice,rules.maxPrice];
 if(items.some(x=>x!==null&&normalized(x)===null))
  return rejection("MARKET_RULES_INVALID");
 const priceItems=[order.limitPrice,rules.tickSize,rules.minPrice,rules.maxPrice]
  .filter((x):x is string=>x!==null);
 const qtyItems=[order.quantity,rules.quantityStep,rules.minQuantity,rules.maxQuantity]
  .filter((x):x is string=>x!==null);
 const priceScale=Math.max(...priceItems.map(decimalPlaces));
 const quantityScale=Math.max(...qtyItems.map(decimalPlaces));
 if(priceScale>18||quantityScale>18)return rejection("MARKET_RULES_INVALID");
 const price=units(order.limitPrice,priceScale);
 const qty=units(order.quantity,quantityScale);
 const tick=units(rules.tickSize,priceScale);
 const step=units(rules.quantityStep,quantityScale);
 if(price<=0n||qty<=0n||tick<=0n||step<=0n)
  return rejection("MARKET_RULES_INVALID");
 if(price%tick!==0n)return rejection("INVALID_PRICE_TICK");
 if(qty%step!==0n)return rejection("INVALID_QUANTITY_STEP");
 if(qty<units(rules.minQuantity,quantityScale))
  return rejection("BELOW_MIN_QUANTITY");
 if(rules.maxQuantity!==null&&qty>units(rules.maxQuantity,quantityScale))
  return rejection("ABOVE_MAX_QUANTITY");
 if(rules.minPrice!==null&&price<units(rules.minPrice,priceScale))
  return rejection("BELOW_MIN_PRICE");
 if(rules.maxPrice!==null&&price>units(rules.maxPrice,priceScale))
  return rejection("ABOVE_MAX_PRICE");
 const pNotional=price*qty;
 const notionalScale=priceScale+quantityScale;
 for(const [limit,name] of [[rules.minNotional,"BELOW_VENUE_MIN_NOTIONAL"],
  [rules.maxNotional,"ABOVE_VENUE_MAX_NOTIONAL"]] as const){
  if(limit===null)continue;
  const limitScale=decimalPlaces(limit);
  const left=pNotional*10n**BigInt(limitScale);
  const right=units(limit,limitScale)*10n**BigInt(notionalScale);
  if(name==="BELOW_VENUE_MIN_NOTIONAL"&&left<right)return rejection(name);
  if(name==="ABOVE_VENUE_MAX_NOTIONAL"&&left>right)return rejection(name);
 }
 return {ok:true};
}
