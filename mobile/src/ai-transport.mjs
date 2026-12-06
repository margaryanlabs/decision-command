import {settleOnAbort} from "./abortable-request.mjs";
// Mobile public dialogue only. No operator tools, arbitrary endpoints or model-provider credentials.
import {mobileDenialCode} from "./identity-access-read.mjs";
import {planPayload} from "./financial-plan.mjs";
import {prepareUnifiedPreview} from "./unified-native-preview.mjs";
const symbols=new Set(["BTCUSDT","ETHUSDT","SOLUSDT"]);
const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const exact=(v,keys)=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const question=v=>typeof v==="string"&&v.trim().length>=3&&v.length<=1600;
export function mobileEnvelope(action,payload,unifiedEnabled=false){
 if(action==="unified_turn"){
  if(unifiedEnabled!==true||!exact(payload,["question","intent","symbol","locale","consent_to_store"])||payload.consent_to_store!==false)return null;
  const {question,intent,symbol,locale}=payload,request=prepareUnifiedPreview({question,intent,symbol,locale});
  return request&&request.payload.question===question&&request.payload.symbol===symbol?request:null;
 }
 if(action==="groq_dialogue"&&exact(payload,["question","locale","consent_to_external"])&&typeof payload.question==="string"&&payload.question.trim().length>0&&payload.question.length<=1000&&["ru","en"].includes(payload.locale)&&payload.consent_to_external===true)return {action,payload:{question:payload.question.trim(),locale:payload.locale,consent_to_external:true}};
 if(action==="financial_plan"&&exact(payload,["task","symbols"])){const plan=planPayload(payload.task,payload.symbols);return plan?{action,payload:plan}:null;}
 if(["dialogue_list","uhi_wallet"].includes(action)&&exact(payload,[]))return {action,payload:{}};
 if(["dialogue_read","dialogue_delete"].includes(action)&&exact(payload,["conversation_id"])&&uuid(payload.conversation_id))return {action,payload:{conversation_id:payload.conversation_id}};
 if(!["contextual_ask","dialogue_ask"].includes(action))return null;
 const saved=action==="dialogue_ask";
 if(!exact(payload,saved?["conversation_id","request_id","symbol","locale","question","include_previous","consent_to_store"]:["symbol","locale","question","external_planner"]))return null;
 if(!symbols.has(payload.symbol)||!["ru","en"].includes(payload.locale)||!question(payload.question))return null;
 const base={symbol:payload.symbol,locale:payload.locale,question:payload.question.trim()};
 if(!saved)return payload.external_planner===false?{action,payload:{...base,external_planner:false}}:null;
 if(!uuid(payload.conversation_id)||!uuid(payload.request_id)||typeof payload.include_previous!=="boolean"||payload.consent_to_store!==true)return null;
 return {action,payload:{...base,conversation_id:payload.conversation_id,request_id:payload.request_id,include_previous:payload.include_previous,consent_to_store:true}};
}
export async function postMobileAi(fetcher,token,action,payload,signal,unifiedEnabled=false){
 const envelope=mobileEnvelope(action,payload,unifiedEnabled);
 if(!envelope||typeof token!=="string"||!token.trim())return {state:"rejected"};
 if(signal?.aborted)return {state:"cancelled"};
 try{return await settleOnAbort(signal,async()=>{
 const response=await fetcher("https://vetointelligence.com/api/veto-synapse",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify(envelope),credentials:"omit",redirect:"error",cache:"no-store",signal});
 if(signal?.aborted)return {state:"cancelled"};
 if(response.status===400)return {state:"invalid-request"};
 if(response.status===401)return {state:"signed-out"};
 if(response.status===403){const code=await mobileDenialCode(response);if(signal?.aborted)return {state:"cancelled"};return code?{state:"restricted",code}:{state:"restricted"};}
 if(response.status===409&&action.startsWith("dialogue_"))return {state:"dialogue-conflict"};
 if(response.status===429)return {state:"limited"};
 if(response.status===404&&action==="uhi_wallet")return {state:"wallet-closed"};
 if(response.status===404&&action==="unified_turn")return {state:"unified-closed"};
 if(response.status!==200)return {state:"unavailable"};
 const data=await response.json();
 if(signal?.aborted)return {state:"cancelled"};
 if(!data||typeof data!=="object"||Array.isArray(data))return {state:"unavailable"};
 return {state:"received",data};
 })}catch{return {state:signal?.aborted?"cancelled":"unavailable"}}
}
