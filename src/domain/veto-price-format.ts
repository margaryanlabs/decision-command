/** Presentation only: never round input values before signal/Watch analysis.
 * Small token quotes require more digits than BTC; tiny values use explicit
 * scientific notation rather than appearing as zero. */
const cachedFormats = new Map<number, Intl.NumberFormat>();
function numberFormat(decimals: number): Intl.NumberFormat {
  let format = cachedFormats.get(decimals);
  if (!format) {
    format = new Intl.NumberFormat("en-US", {
      maximumFractionDigits: decimals, useGrouping: true,
    });
    cachedFormats.set(decimals, format);
  }
  return format;
}

export function formatVetoPrice(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "—";
  if (value === 0) return "0";
  const magnitude = Math.abs(value);
  if (magnitude < 0.000000000001) return value.toExponential(3);
  const decimals = magnitude < 1
    ? Math.min(12, Math.max(4, Math.ceil(-Math.log10(magnitude)) + 3))
    : magnitude < 10 ? 4
    : magnitude < 100 ? 3 : 2;
  return numberFormat(decimals).format(value);
}

/** UI formatting only. Binance uses PRICE_FILTER; Hyperliquid uses the
 * market's szDecimals and five significant figures (integer prices allowed).
 * Missing metadata is a display fallback, never a claimed exchange tick. */
export function formatDrawingEditorPrice(value:number,market?:{venue:string;kind:string;tickSize?:string;szDecimals?:number}|null):string{
  if(!Number.isFinite(value)||value<=0)return String(value);
  if(market?.venue==="Binance"&&market.tickSize&&/^\\d+(?:\\.\\d{1,18})?$/.test(market.tickSize)){
    const tick=Number(market.tickSize),digits=(market.tickSize.split(".")[1]??"").replace(/0+$/,"").length;
    if(tick>0&&Number.isFinite(value/tick)&&value/tick<=Number.MAX_SAFE_INTEGER){const rounded=Math.round(value/tick)*tick;if(rounded>0)return rounded.toFixed(digits);}
  }
  if(market?.venue==="Hyperliquid"&&typeof market.szDecimals==="number"&&Number.isInteger(market.szDecimals)&&market.szDecimals>=0&&market.szDecimals<=(market.kind==="spot"?8:6)){
    const digits=Math.max(0,Math.min((market.kind==="spot"?8:6)-market.szDecimals,4-Math.floor(Math.log10(value))));
    const rounded=value.toFixed(digits);if(Number(rounded)>0)return rounded;
  }
  const fallback=formatVetoPrice(value).replace(/,/g,"");return Number(fallback)>0?fallback:String(value);
}
/** Saving unchanged display text must not quantize the original geometry. */
export function resolveDrawingEditorPrice(text:string|undefined,original:number,market?:{venue:string;kind:string;tickSize?:string;szDecimals?:number}|null):number{
  return text===undefined||text===formatDrawingEditorPrice(original,market)?original:Number(text);
}
