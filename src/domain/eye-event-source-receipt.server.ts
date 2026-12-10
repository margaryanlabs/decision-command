import {createHash} from "node:crypto";
import {measureEyeEventStudy,verifyEyeEventStudy,type EyeEventStudy,type EyeEventSourceReceipt} from "./eye-event-reaction.ts";
import type {EyeHeadlineTimeBasis} from "./eye-lite-context.ts";
const hash=(s:string)=>createHash("sha256").update(s,"utf8").digest("hex");
/** Freeze admissible closes at request start; receipt time is not a candle cutoff. */
export function buildEyeEventSourceReport(text:string,symbol:string,eventId:string,eventAt:number,basis:EyeHeadlineTimeBasis,cutoff:number,receivedAt:number):EyeEventStudy|null{
 if(typeof text!=="string"||text.length>190000||typeof symbol!=="string"||!/^[A-Za-z0-9_][A-Za-z0-9_-]{0,21}$/.test(symbol)||typeof eventId!=="string"||!eventId||eventId.length>850||!Number.isSafeInteger(cutoff)||cutoff<=0||!Number.isSafeInteger(receivedAt)||receivedAt<cutoff||receivedAt-cutoff>6500)return null;
 try{
  const rows:unknown=JSON.parse(text);
  if(!Array.isArray(rows)||rows.some(x=>!x||typeof x!=="object"||Array.isArray(x)||(x.s!==undefined&&x.s!==symbol)||(x.i!==undefined&&x.i!=="1m")))return null;
  const measured=measureEyeEventStudy(rows,symbol,eventId,eventAt,basis,cutoff);
  if(measured.status==="NOT_MEASURED")return null;
  const result={...measured,observedAt:receivedAt};
  const body:Omit<EyeEventSourceReceipt,"receiptSha256">={schema:"EYE_EVENT_SOURCE_RECEIPT_V1",source:"Hyperliquid/candleSnapshot",cutoff,receivedAt,symbol,eventId,eventAt,timestampBasis:basis,decodedTextSha256:hash(text),resultSha256:hash(JSON.stringify(result)),rightsStatus:"UNREVIEWED",providerAttested:false};
  return verifyEyeEventStudy({...result,sourceReceipt:{...body,receiptSha256:hash(JSON.stringify(body))}},symbol,eventId,receivedAt,eventAt,basis);
 }catch{return null;}
}
