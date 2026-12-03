// File-bound expectation for the private gateway receipt. No network or persistence.
import {decodeDocumentReceipt} from "./document-receipt.mjs";
export async function documentExpectation(bytes,type,subtle=globalThis.crypto?.subtle){
 const png=type==="image/png",csv=type==="text/csv";
 if(!(bytes instanceof ArrayBuffer)||(!png&&!csv)||bytes.byteLength<(png?45:1)||bytes.byteLength>(png?8*1024*1024:65536)||typeof subtle?.digest!=="function")return null;
 try{
  const length=bytes.byteLength;
  const digest=new Uint8Array(await subtle.digest("SHA-256",bytes));
  if(digest.length!==32||bytes.byteLength!==length)return null;
  return Object.freeze({type,sha256:Array.from(digest,n=>n.toString(16).padStart(2,"0")).join(""),bytes:length});
 }catch{return null}
}
export function reconcileDocumentReceipt(raw,expected,localRows){
 const receipt=decodeDocumentReceipt(raw,expected);
 if(!receipt)return null;
 if(expected.type==="text/csv"){
  if(!Array.isArray(localRows)||localRows.length!==receipt.observations.length)return null;
  const keys=["metric","value_decimal","unit","period_end","source_row"];
  if(receipt.observations.some((row,i)=>!localRows[i]||keys.some(k=>row[k]!==localRows[i][k])))return null;
 }
 return receipt;
}
