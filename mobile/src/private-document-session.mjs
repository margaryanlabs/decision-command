// Private operator integration seam only. No URL, credentials, public proxy or default transport.
import {documentExpectation,reconcileDocumentReceipt} from './document-binding.mjs';
import {parseLocalFinancialCsv} from './local-financial-csv.mjs';
const fields=['metric','value_decimal','unit','period_end','source_row'];
const sameRows=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((row,i)=>row&&b[i]&&fields.every(k=>row[k]===b[i][k]));
export async function submitPrivateDocument({file,inspection,consent,operatorAdmitted,isCurrent,send,signal}){
 const gate=()=>signal?.aborted?'cancelled':isCurrent?.()!==true?'superseded':operatorAdmitted?.()!==true?'restricted':null;
 if(consent!==true||typeof send!=='function'||typeof operatorAdmitted!=='function'||typeof isCurrent!=='function')return {state:'restricted'};
 let bytes;
 try{
  let blocked=gate();if(blocked)return {state:blocked};
  const e=inspection?.expectation,type=e?.type,png=type==='image/png',csv=type==='text/csv';
  if((!png&&!csv)||inspection.state!==(png?'selected':'csv-inspected')||inspection.type!==type||typeof e.sha256!=='string'||!/^[a-f0-9]{64}$/.test(e.sha256)||!Number.isSafeInteger(e.bytes)||e.bytes<(png?45:1)||e.bytes>(png?8*1024*1024:65536)||file?.size!==e.bytes||inspection.size!==e.bytes||file.name!==inspection.name||(file.type&&file.type!==type))return {state:'file-changed'};
  const expected={type,sha256:e.sha256,bytes:e.bytes};
  bytes=await file.slice(0,expected.bytes).arrayBuffer();
  blocked=gate();if(blocked)return {state:blocked};
  const actual=await documentExpectation(bytes,type);
  blocked=gate();if(blocked)return {state:blocked};
  if(!actual||actual.bytes!==expected.bytes||actual.sha256!==expected.sha256)return {state:'file-changed'};
  let rows=null;
  if(csv){
   const parsed=parseLocalFinancialCsv(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
   if(!parsed||!sameRows(parsed.observations,inspection.observations))return {state:'file-changed'};
   rows=parsed.observations;
  }else if(![137,80,78,71,13,10,26,10].every((n,i)=>new Uint8Array(bytes)[i]===n))return {state:'file-changed'};
  blocked=gate();if(blocked)return {state:blocked};
  // The injected private transport must enforce server-side actor authentication and consent.
  const raw=await send({body:bytes,headers:{'Content-Type':type,'X-Veto-Document-Consent':'true'},signal});
  blocked=gate();if(blocked)return {state:blocked};
  const receipt=reconcileDocumentReceipt(raw,expected,rows);
  return receipt?{state:'received',receipt}:{state:'invalid-receipt'};
 }catch{return {state:signal?.aborted?'cancelled':'unavailable'}}
 finally{if(bytes instanceof ArrayBuffer)new Uint8Array(bytes).fill(0);}
}
