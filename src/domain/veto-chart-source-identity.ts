/** Bind every public OHLCV record to the instrument and interval requested.
 * A 200 response is not proof of identity; reject wrong or missing metadata.
 */
export function isExpectedHyperliquidCandle(
 record:unknown,symbol:string,interval:string,
):boolean{
 if(!record||typeof record!=="object"||Array.isArray(record))return false;
 const row=record as Record<string,unknown>;
 return row["s"]===symbol&&row["i"]===interval;
}
