/**
 * Exchange status normalization for order reconciliation.
 *
 * IMPORTANT: An IOC that is partially filled and then cancelled is terminal,
 * but it has executed real inventory. Never treat it as an active order, nor
 * as a zero-fill cancellation. Preserve quantity for ledger reconciliation.
 *
 * This module has no network or DB access and is safe to unit-test.
 */
export type NormalizedSpotState=
 "OPEN"|"PARTIALLY_FILLED"|"PARTIALLY_FILLED_CANCELLED"|
 "FILLED"|"CANCELLED"|"REJECTED"|"UNKNOWN";
export type SpotOrderProgress={
 state:NormalizedSpotState;terminal:boolean;executedQuantity:string|null;
};
const DECIMAL=/^(?:0|[1-9]\d*)(?:\.\d{1,18})?$/;
export function normalizedExecutionQuantity(value:unknown):string|null{
 if(typeof value!=="string"||value.length>50||!DECIMAL.test(value))return null;
 return value;
}
/** Compare cumulative fill quantities without IEEE-754 conversion.
 * PostgreSQL numeric and exchange APIs may stringify the same number using
 * different trailing-zero scales, e.g. "0.00100000" versus "0.001".
 */
export function sameSpotExecutionQuantity(left:unknown,right:unknown):boolean{
 const x=normalizedExecutionQuantity(left),y=normalizedExecutionQuantity(right);
 if(left===null&&right===null)return true;
 // Two malformed non-null strings are NEVER equal exchange fill proofs.
 if(x===null||y===null)return false;
 const canonical=(value:string)=>{
  const [whole,fraction=""]=value.split(".");
  const cleanFraction=fraction.replace(/0+$/,"");
  return whole+(cleanFraction?"."+cleanFraction:"");
 };
 return canonical(x)===canonical(y);
}

export function normalizeSpotOrderProgress(
 rawStatus:unknown,rawExecuted:unknown,
):SpotOrderProgress{
 const executedQuantity=normalizedExecutionQuantity(rawExecuted);
 // A provider failing to supply a valid cumulative fill makes
 // reconciliation uncertain. Missing "0" is NOT a confirmed zero fill.
 if(executedQuantity===null)return {state:"UNKNOWN",terminal:false,executedQuantity:null};
 const positive=Number(executedQuantity)>0;
 const key=typeof rawStatus==="string"?
  rawStatus.replace(/[_\s-]/g,"").toUpperCase():"";
 if(["FILLED","FULLYFILLED"].includes(key))
  return {state:positive?"FILLED":"UNKNOWN",terminal:positive,executedQuantity};
 if(["PARTIALLYFILLEDCANCELED","PARTIALLYFILLEDCANCELLED",
   "PARTILLYFILLEDCANCELLED","PARTILLYFILLEDCANCELED"].includes(key))
  return {state:positive?"PARTIALLY_FILLED_CANCELLED":"CANCELLED",
   terminal:true,executedQuantity};
 if(["CANCELED","CANCELLED","EXPIRED","EXPIREDINMATCH",
   "MMPCANCELED","DEACTIVATED"].includes(key))
  return {state:positive?"PARTIALLY_FILLED_CANCELLED":"CANCELLED",
   terminal:true,executedQuantity};
 if(key==="REJECTED")
  return {state:positive?"PARTIALLY_FILLED_CANCELLED":"REJECTED",
   terminal:true,executedQuantity};
 if(["PARTIALLYFILLED","PENDINGCANCEL"].includes(key))
  return {state:positive?"PARTIALLY_FILLED":"UNKNOWN",
   terminal:false,executedQuantity};
 if(["NEW","LIVE","CREATED","UNTRIGGERED","ACTIVE"].includes(key))
  return {state:positive?"PARTIALLY_FILLED":"OPEN",
   terminal:false,executedQuantity};
 return {state:"UNKNOWN",terminal:false,executedQuantity};
}
