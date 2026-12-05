// Presentation-only classification. Never promote a receipt to a truth or execution claim.
const absent=new Set(["UNAVAILABLE","NO_VERIFIED_OBSERVATION","NO_MEMORY","NO_MACRO_CONTEXT","NO_CURRENT_MACRO_CONTEXT","NOT_CONFIGURED","NO_WATCHES","NO_MICROSTRUCTURE"]);
import {evidenceCitationIds,evidenceReceiptIds} from './shared/veto-ai-dialogue.ts';
const dateMs=v=>Number.isSafeInteger(v)&&v>0&&v<=8640000000000000?v:null;
export function evidenceStatus(state){
 if(state==="OBSERVED")return "observed";
 if(state==="HISTORICAL_STALE")return "historical";
 return absent.has(state)?"unavailable":"unknown";
}
export function evidenceRows(reply){
 const rows=Array.isArray(reply?.evidence)?reply.evidence:[];
 const valid=rows.filter(e=>e&&typeof e.tool==='string'&&e.payload&&typeof e.payload==='object');
 const ids=evidenceCitationIds({evidence:valid});
 return valid.flatMap(e=>{
  const receipts=evidenceReceiptIds(e),state=evidenceStatus(e.payload.state);
  return (receipts.length?receipts:[null]).map(id=>({tool:e.tool,state,id,number:id?ids.indexOf(id)+1:null,observed:(e.tool==='market'||e.tool==='challenge'||e.tool==='memory')&&(state==='observed'||state==='historical')?dateMs(e.payload.observed_ms):null}));
 });
}
export function signatureState({operation,completed,error,online}){
 if(operation==="ask")return "waiting";
 if(operation==="plan")return "planning";
 if(operation)return "working";
 if(!online)return "offline";
 if(error==="cancelled")return "stopped";
 if(error)return "error";
 return completed?"completed":"idle";
}
export function dialogueFailure(state){
 return ["signed-out","restricted","limited","busy","superseded","unavailable","invalid-receipt","uncertain-archive","cancelled","invalid-request","dialogue-conflict","rejected"].includes(state)?state:"unavailable";
}

// Display server-reported origin only inside answer evidence; no inferred mode.
export function answerOriginLabel(mode,ru=false){
 switch(mode){
 case "LLM_ROUTED":return ru?"С участием модели":"Model-assisted";
 case "RULE_BASED_FALLBACK":return ru?"Резервный алгоритм":"Rule-based fallback";
 case "RULE_BASED":return ru?"Алгоритмический ответ":"Rule-based";
 default:return ru?"Не указано сервером":"Not reported by server";
 }
}
