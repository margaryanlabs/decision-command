/**
 * Conservative quantity/price defaults for a MANUAL testnet spot IOC.
 * Does not authorize or place an order. Uses exact BigInt venue tick/step
 * arithmetic and validates the resulting proposal again with venue rules.
 */
import {assessSpotVenueRules,type VenueSpotRules} from "./veto-charts-spot-venue-rules.ts";

export type SuggestedSpotOrder={quantity:string;limitPrice:string;targetUsdt:"20"};
const DECIMAL=/^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/;
const decimals=(s:string)=>s.split(".")[1]?.length??0;
function scaled(raw:string,scale:number):bigint{
 const [whole,frac=""]=raw.split(".");
 return BigInt((whole||"0")+frac.padEnd(scale,"0"));
}
function formatted(units:bigint,scale:number):string{
 if(scale===0)return units.toString();
 const text=units.toString().padStart(scale+1,"0");
 const untrimmed=text.slice(0,-scale)+"."+text.slice(-scale);
 return untrimmed.replace(/\.?0+$/,"");
}
export function suggestManualSpotOrder(
 rules:VenueSpotRules,side:"BUY"|"SELL",referencePrice:number,
 now:number,
):SuggestedSpotOrder|null{
 if(!Number.isFinite(referencePrice)||referencePrice<=0||
    (side!=="BUY"&&side!=="SELL"))return null;
 const reference=String(referencePrice);
 if(!DECIMAL.test(reference)||!DECIMAL.test(rules.tickSize)||
    !DECIMAL.test(rules.quantityStep)||!DECIMAL.test(rules.minQuantity))
  return null;
 const priceScale=Math.max(decimals(reference),decimals(rules.tickSize));
 const qtyScale=Math.max(decimals(rules.quantityStep),
  decimals(rules.minQuantity),rules.maxQuantity?decimals(rules.maxQuantity):0);
 if(priceScale>18||qtyScale>18)return null;
 const tick=scaled(rules.tickSize,priceScale);
 const step=scaled(rules.quantityStep,qtyScale);
 if(tick<=0n||step<=0n)return null;
 const rawPrice=scaled(reference,priceScale);
 // IOC buy: cross the ask by at most one tick; sell: hit the bid at the
 // nearest valid tick. This is only a suggested price, not a fill guarantee.
 const price=side==="BUY"?
  ((rawPrice+tick-1n)/tick)*tick:
  (rawPrice/tick)*tick;
 if(price<=0n)return null;
 const nominal=20n*10n**BigInt(priceScale+qtyScale);
 const quantized=((nominal/price)/step)*step;
 if(quantized<=0n)return null;
 const actualNotional=quantized*price;
 const denom=10n**BigInt(priceScale+qtyScale);
 if(actualNotional<5n*denom||actualNotional>25n*denom)return null;
 if(Math.abs(Number(price)/10**priceScale-referencePrice)/referencePrice*10000>30)
  return null;
 const suggested={quantity:formatted(quantized,qtyScale),
  limitPrice:formatted(price,priceScale),targetUsdt:"20" as const};
 const admission=assessSpotVenueRules({
  venue:rules.venue,symbol:rules.symbol,
  quantity:suggested.quantity,limitPrice:suggested.limitPrice,
 },rules,now);
 return admission.ok?suggested:null;
}
