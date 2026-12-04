// R20A: stateless Native First candidate. No active transport or external model authority.
import {validUnifiedNativeRequest} from './shared/veto-uhi-native-request.ts';
const symbols=['BTCUSDT','ETHUSDT','SOLUSDT'];
const intents=['auto','general','financial'];
// Conservative stateless subset of the pinned server router; never infer from stale chart scope.
const marketCommand=/^(?:analyze|price of|market overview of|trend of|risk of|анализ|проанализируй|цена|обзор|тренд|риск) ([A-Za-z0-9]{1,20})[.!?]*$/iu;
const followup=/^(?:why|explain|what next|tell me more|почему|объясни|что дальше|подробнее)[.!?]*$/iu;
const concept=/^(?:what is (?:inflation|deflation|compound interest|diversification|a bond|an etf)|что такое (?:инфляция|дефляция|сложный процент|диверсификация|облигация|etf))[.!?]*$/iu;
function expectedNativeSymbol({question,intent,symbol}){
 if(intent==='general'||question.length<3||followup.test(question)||concept.test(question))return null;
 const mentioned=marketCommand.exec(question)?.[1].toUpperCase();
 if(symbol!==null){
  if(mentioned&&mentioned!==symbol)return null;
  const literalPilots=question.match(/(?<![\p{L}\p{N}_])(?:BTCUSDT|ETHUSDT|SOLUSDT)(?![\p{L}\p{N}_])/giu)||[];
  if(literalPilots.some(v=>v.toUpperCase()!==symbol))return null;
  return symbol;
 }
 return symbols.includes(mentioned)?mentioned:null;
}
const keys=['version','target','symbol','answer','state','reason','coverage','context_used','external_calls','grants_execution_authority'];
const blocked=['needs_intent','general_engine_required','needs_instrument','financial_engine_required','scope_conflict','context_required'];
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,k)=>record(x)&&Object.keys(x).length===k.length&&k.every(v=>Object.hasOwn(x,v));
export function prepareUnifiedPreview(input){
 if(!exact(input,['question','intent','symbol','locale'])||!intents.includes(input.intent)||!['ru','en'].includes(input.locale)||typeof input.question!=='string'||Array.from(input.question).length>1600||/Previous question \/ Предыдущий вопрос:|Current question \/ Текущий вопрос:/i.test(input.question))return null;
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
  if((intent==='general'&&raw.target!=='general_engine_required')||!blocked.includes(raw.target)||raw.reason!==raw.target.toUpperCase()||raw.coverage!=='gap'||raw.answer!==null||raw.symbol!==null)return null;
  return {state:'blocked',reason:raw.reason,coverage:'gap',symbol:null,tradeAuthorized:false};
 }
 if(intent==='general'||raw.state!=='NATIVE_RESPONSE'||raw.target!=='native_pilot'||raw.reason!==null||!['partial','unavailable'].includes(raw.coverage)||!symbols.includes(raw.symbol)||expectedNativeSymbol({question,intent,symbol})!==raw.symbol||typeof decodeReply!=='function'||raw.answer?.mode!=='RULE_BASED'||raw.answer?.llm_calls_attempted!==0)return null;
 let reply;try{reply=decodeReply(raw.answer,raw.symbol)}catch{return null}
 if(!reply)return null;
 return {state:'native',symbol:raw.symbol,coverage:raw.coverage,reply,tradeAuthorized:false};
}
