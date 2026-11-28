/** Presentation-only price viewport. Manual bounds do not depend on live candles. */
export type PriceViewport={low:number;high:number};
export function validPriceViewport(value:PriceViewport|null):value is PriceViewport{
 return value!==null&&Number.isFinite(value.low)&&Number.isFinite(value.high)&&value.high>value.low&&Number.isFinite(value.high-value.low);
}
export function panPriceViewport(origin:PriceViewport,deltaCssPixels:number,plotCssHeight:number):PriceViewport{
 if(!validPriceViewport(origin)||!Number.isFinite(deltaCssPixels)||!Number.isFinite(plotCssHeight)||plotCssHeight<=0)return origin;
 const delta=deltaCssPixels/plotCssHeight*(origin.high-origin.low);
 const next={low:origin.low+delta,high:origin.high+delta};
 return validPriceViewport(next)?next:origin;
}
export function zoomPriceViewport(origin:PriceViewport,factor:number,anchorFraction=.5):PriceViewport{
 if(!validPriceViewport(origin)||!Number.isFinite(factor)||factor<=0||!Number.isFinite(anchorFraction))return origin;
 const fraction=Math.max(0,Math.min(1,anchorFraction));
 const span=(origin.high-origin.low)*Math.max(.05,Math.min(20,factor));
 const anchor=origin.high-(origin.high-origin.low)*fraction;
 const next={low:anchor-span*(1-fraction),high:anchor+span*fraction};
 return validPriceViewport(next)?next:origin;
}
export function resolvePriceViewport(auto:PriceViewport,manual:PriceViewport|null):PriceViewport{
 return validPriceViewport(manual)?manual:auto;
}
