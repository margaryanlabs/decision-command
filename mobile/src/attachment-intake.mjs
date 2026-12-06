import {MAX_FINANCIAL_CSV_BYTES,parseLocalFinancialCsv} from "./local-financial-csv.mjs";
import {documentExpectation} from "./document-binding.mjs";
export const MAX_ATTACHMENT_BYTES=8*1024*1024;
export const attachmentAccept='.png,.jpg,.jpeg,.webp,.pdf,.csv';
export const cameraAccept='image/jpeg,image/png,image/webp';
const types={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',pdf:'application/pdf',csv:'text/csv'};
const starts=(b,offset,bytes)=>bytes.every((n,i)=>b[offset+i]===n);
export async function inspectAttachment(file,signal){
 if(signal?.aborted)return {state:'cancelled'};
 if(!file||typeof file.name!=='string'||!file.name||file.name.length>180||/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069/\\]/u.test(file.name))return {state:'invalid-name'};
 const ext=file.name.split('.').pop().toLowerCase(),type=Object.hasOwn(types,ext)?types[ext]:null;
 if(!type||(file.type&&file.type!==type))return {state:'unsupported'};
 const csv=type==='text/csv';
 if(!Number.isSafeInteger(file.size)||file.size<(csv?1:12)||file.size>(csv?MAX_FINANCIAL_CSV_BYTES:MAX_ATTACHMENT_BYTES))return {state:csv?'csv-size':'size'};
 try{
  if(csv){
   const bytes=await file.slice(0,file.size).arrayBuffer();
   if(signal?.aborted)return {state:'cancelled'};
   if(bytes.byteLength!==file.size)return {state:'unavailable'};
   const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
   const parsed=parseLocalFinancialCsv(text);
   if(!parsed)return {state:'csv-schema'};
   const expectation=await documentExpectation(bytes,type);
   if(signal?.aborted)return {state:'cancelled'};
   return {...parsed,name:file.name,type,size:file.size,expectation};
  }
  const b=new Uint8Array(await file.slice(0,16).arrayBuffer());
  if(signal?.aborted)return {state:'cancelled'};
  const match=type==='image/png'?starts(b,0,[137,80,78,71,13,10,26,10]):type==='image/jpeg'?starts(b,0,[255,216,255]):type==='image/webp'?starts(b,0,[82,73,70,70])&&starts(b,8,[87,69,66,80]):starts(b,0,[37,80,68,70,45]);
  if(!match)return {state:'signature'};
  const metadata={state:'selected',name:file.name,type,size:file.size};
  // PNG gateway admission requires the exact file digest, not a header digest.
  // This is a local identity check only; no decoding or content analysis.
  if(type==='image/png'&&file.size>=45){
   const bytes=await file.slice(0,file.size).arrayBuffer();
   if(signal?.aborted)return {state:'cancelled'};
   if(bytes.byteLength!==file.size||!starts(new Uint8Array(bytes),0,[137,80,78,71,13,10,26,10]))return {state:'unavailable'};
   const expectation=await documentExpectation(bytes,type);
   if(signal?.aborted)return {state:'cancelled'};
   return {...metadata,expectation};
  }
  return metadata;
 }catch{return {state:signal?.aborted?'cancelled':'unavailable'}}
}
