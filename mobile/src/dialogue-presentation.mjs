// Presentation-only classification. Never promote a receipt to a truth or execution claim.
const absent=new Set(["UNAVAILABLE","NO_VERIFIED_OBSERVATION","NO_MEMORY","NO_MACRO_CONTEXT","NO_CURRENT_MACRO_CONTEXT","NOT_CONFIGURED","NO_WATCHES","NO_MICROSTRUCTURE"]);
const receiptId=v=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v)?v:null;
const dateMs=v=>Number.isSafeInteger(v)&&v>0&&v<=8640000000000000?v:null;
export function evidenceStatus(state){
 if(state==="OBSERVED")return "observed";
 if(state==="HISTORICAL_STALE")return "historical";
 return absent.has(state)?"unavailable":"unknown";
}
export function evidenceRows(reply){
 const rows=Array.isArray(reply?.evidence)?reply.evidence:[];
 const ids=[...new Set(rows.map(e=>receiptId(e?.payload?.evidence_id)).filter(Boolean))];
 return rows.filter(e=>e&&typeof e.tool==="string"&&e.payload&&typeof e.payload==="object").map(e=>{
  const id=receiptId(e.payload.evidence_id),state=evidenceStatus(e.payload.state);
  return {tool:e.tool,state,id,number:id?ids.indexOf(id)+1:null,observed:state==="observed"||state==="historical"?dateMs(e.payload.observed_ms):null};
 });
}
export function signatureState({operation,completed,error,online}){
 if(operation==="ask")return "waiting";
 if(operation)return "working";
 if(!online)return "offline";
 if(error)return "error";
 return completed?"completed":"idle";
}
export function dialogueFailure(state){
 return ["signed-out","restricted","limited","busy","superseded","unavailable","invalid-receipt","uncertain-archive"].includes(state)?state:"unavailable";
}
