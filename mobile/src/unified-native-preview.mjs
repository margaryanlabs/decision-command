// R20A: stateless Native First candidate. No active transport or external model authority.
import {validUnifiedNativeRequest} from './shared/veto-uhi-native-request.ts';
const symbols=['BTCUSDT','ETHUSDT','SOLUSDT'];
const intents=['auto','general','financial'];
const keys=['version','target','symbol','answer','state','reason','coverage','context_used','external_calls','grants_execution_authority'];
const blocked=['needs_intent','general_engine_required','needs_instrument','financial_engine_required','scope_conflict','context_required'];
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,k)=>record(x)&&Object.keys(x).length===k.length&&k.every(v=>Object.hasOwn(x,v));
export function prepareUnifiedPreview(input){
 if(!exact(input,['question','intent','symbol','locale'])||!intents.includes(input.intent)||!['ru','en'].includes(input.locale)||typeof input.question!=='string'||input.question.length>1600||/Previous question \/ Предыдущий вопрос:|Current question \/ Текущий вопрос:/i.test(input.question))return null;
 if(input.symbol!==null&&!symbols.includes(input.symbol))return null;
 const payload={question:input.question.trim(),intent:input.intent,symbol:input.intent==='financial'?input.symbol:null,locale:input.locale,consent_to_store:false};
 return validUnifiedNativeRequest(payload)?{action:'unified_turn',payload}:null;
}
export function decodeUnifiedPreview(raw,request,decodeReply){
 if(!exact(request,['action','payload'])||request.action!=='unified_turn'||!exact(request.payload,['question','intent','symbol','locale','consent_to_store'])||request.payload.consent_to_store!==false)return null;
 const {question,intent,symbol,locale}=request.payload;
 const expected=prepareUnifiedPreview({question,intent,symbol,locale});
 if(!expected||expected.payload.symbol!==symbol||expected.payload.question!==question)return null;
 if(!exact(raw,keys)||raw.version!=='unified-turn-v1'||raw.external_calls!==0||raw.grants_execution_authority!==false||raw.context_used!==false)return null;
 if(raw.state==='BLOCKED'){
  if(!blocked.includes(raw.target)||raw.reason!==raw.target.toUpperCase()||raw.coverage!=='gap'||raw.answer!==null||raw.symbol!==null)return null;
  return {state:'blocked',reason:raw.reason,coverage:'gap',symbol:null,tradeAuthorized:false};
 }
 if(intent==='general'||raw.state!=='NATIVE_RESPONSE'||raw.target!=='native_pilot'||raw.reason!==null||!['partial','unavailable'].includes(raw.coverage)||!symbols.includes(raw.symbol)||(symbol!==null&&symbol!==raw.symbol)||typeof decodeReply!=='function'||raw.answer?.mode!=='RULE_BASED'||raw.answer?.llm_calls_attempted!==0)return null;
 let reply;try{reply=decodeReply(raw.answer,raw.symbol)}catch{return null}
 if(!reply)return null;
 return {state:'native',symbol:raw.symbol,coverage:raw.coverage,reply,tradeAuthorized:false};
}
