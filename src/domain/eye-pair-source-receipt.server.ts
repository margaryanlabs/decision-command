import {createHash} from "node:crypto";
import {buildEyeCrossMarketRelationship,verifyEyeCrossMarketRelationship,type EyeCrossMarketRelationship,type EyePairSourceReceipt} from "./eye-cross-market-relationship.ts";
const hash=(s:string)=>createHash("sha256").update(s,"utf8").digest("hex");
type Constituent={symbol:string;text:string;receivedAt:number};
/** Both requests use the same pre-request cutoff. Receipt times are not candle event times. */
export function buildEyePairSourceReport(base:string,peer:string,cutoff:number,left:Constituent,right:Constituent):EyeCrossMarketRelationship|null{
 if(!Number.isSafeInteger(cutoff)||cutoff<=0||base===peer||left.symbol!==base||right.symbol!==peer)return null;
 try{
  const parse=(x:Constituent)=>{
   if(typeof x.text!=="string"||x.text.length>420000||!Number.isSafeInteger(x.receivedAt)||x.receivedAt<cutoff||x.receivedAt-cutoff>6500)throw Error("INVALID_SOURCE");
   const rows:unknown=JSON.parse(x.text);
   if(!Array.isArray(rows)||rows.some(v=>!v||typeof v!=="object"||Array.isArray(v)||(v.s!==undefined&&v.s!==x.symbol)||(v.i!==undefined&&v.i!=="1h")))throw Error("INVALID_ROWS");
   return rows;
  };
  const report=buildEyeCrossMarketRelationship(parse(left),parse(right),base,peer,cutoff);
  if(report.status==="UNAVAILABLE"||report.lastAlignedCloseAt===null)return null;
  const observedAt=Math.max(left.receivedAt,right.receivedAt);
  const measured={...report,observedAt};
  const body:Omit<EyePairSourceReceipt,"receiptSha256">={schema:"EYE_PAIR_SOURCE_RECEIPT_V1",source:"Hyperliquid/candleSnapshot",cutoff,base:{symbol:base,receivedAt:left.receivedAt,decodedTextSha256:hash(left.text)},peer:{symbol:peer,receivedAt:right.receivedAt,decodedTextSha256:hash(right.text)},lastAlignedCloseAt:report.lastAlignedCloseAt,pairedReturns:report.windows.sevenDays.samples,resultSha256:hash(JSON.stringify(measured)),rightsStatus:"UNREVIEWED",providerAttested:false};
  return verifyEyeCrossMarketRelationship({...measured,sourceReceipt:{...body,receiptSha256:hash(JSON.stringify(body))}},base,peer,observedAt);
 }catch{return null;}
}
