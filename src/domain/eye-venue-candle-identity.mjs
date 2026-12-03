// Hyperliquid candleSnapshot echoes symbol (s) and interval (i).
// A valid numeric series is not proof of instrument identity.
export function eyeVenueCandleIdentity(raw,symbol,interval){
 return typeof symbol==="string"&&symbol.length>0&&["1m","1h"].includes(interval)&&Array.isArray(raw)&&raw.length>0&&raw.every(row=>row!==null&&typeof row==="object"&&!Array.isArray(row)&&row.s===symbol&&row.i===interval);
}
