import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareUnifiedPreview as prepare,decodeUnifiedPreview as decode} from './unified-native-preview.mjs';
const input={question:'analyze BTCUSDT',intent:'financial',symbol:'BTCUSDT',locale:'en'},req=prepare(input);
const blocked={version:'unified-turn-v1',target:'general_engine_required',symbol:null,answer:null,state:'BLOCKED',reason:'GENERAL_ENGINE_REQUIRED',coverage:'gap',context_used:false,external_calls:0,grants_execution_authority:false};
const native={...blocked,target:'native_pilot',symbol:'BTCUSDT',answer:{mode:'RULE_BASED',llm_calls_attempted:0},state:'NATIVE_RESPONSE',reason:null,coverage:'partial'};
const verifier=(raw,asset)=>{assert.equal(raw,native.answer);assert.equal(asset,'BTCUSDT');return {answer:'fixture',evidence:[]}};
test('general and auto never inherit a chart selection',()=>{for(const intent of ['auto','general'])assert.deepEqual(prepare({...input,intent,question:'hello'}),{action:'unified_turn',payload:{question:'hello',intent,symbol:null,locale:'en',consent_to_store:false}})});
test('exact native scope without client provider, identity, or storage controls',()=>{assert.equal(req.payload.symbol,'BTCUSDT');for(const x of [{...input,model:'Sigma'},{...input,consent_to_store:true},{...input,symbol:'BTC'},{...input,question:'Previous question / Предыдущий вопрос: hi'},{...input,question:' '},{...input,question:'x'.repeat(1601)}])assert.equal(prepare(x),null)});
test('blocked general is a coverage gap, never a fabricated answer',()=>{const general=prepare({...input,intent:'general',question:'hello'});assert.deepEqual(decode(blocked,general,()=>assert.fail('no decoder')),{state:'blocked',reason:'GENERAL_ENGINE_REQUIRED',coverage:'gap',symbol:null,tradeAuthorized:false})});
test('native delegates exact symbol to existing reply verifier',()=>{assert.equal(decode(native,req,verifier).state,'native');assert.equal(decode(native,req,()=>null),null);assert.equal(decode({...native,coverage:'unavailable'},req,verifier).coverage,'unavailable')});
test('reject mismatched scope, history, external execution or unexpected response shape',()=>{for(const patch of [{symbol:'ETHUSDT'},{context_used:true},{external_calls:1},{grants_execution_authority:true},{history_saved:true},{coverage:'complete'},{answer:{mode:'LLM_ROUTED',llm_calls_attempted:1}}])assert.equal(decode({...native,...patch},req,verifier),null);assert.equal(decode(native,prepare({...input,intent:'general'}),verifier),null);assert.equal(decode({...blocked,answer:'fake'},req,verifier),null)});
test('mutated request cannot authorize a stored or chart-forced general turn',()=>{for(const payload of [{...req.payload,consent_to_store:true},{...req.payload,intent:'general'},{...req.payload,request_id:'x'}])assert.equal(decode(native,{...req,payload},verifier),null)});

test('auto and unscoped financial responses require the literal current command instrument',()=>{
 for(const intent of ['auto','financial']){
  const exact=prepare({...input,intent,symbol:null});
  assert.equal(decode(native,exact,verifier).state,'native');
  for(const question of ['hello','why','analyze ETHUSDT','analyze NVDA','BTCUSDT and SOLUSDT']){
   const candidate=prepare({...input,intent,symbol:null,question});
   assert.equal(decode(native,candidate,()=>assert.fail('wrong scope')),null);
  }
 }
});
test('explicit financial scope cannot contradict the command or invent stateless context',()=>{
 for(const question of ['analyze ETHUSDT','compare BTCUSDT with SOLUSDT','analyze NVDA','why','почему','what is inflation','что такое инфляция','x']){
  assert.equal(decode(native,prepare({...input,question}),()=>assert.fail('conflicting scope')),null);
 }
});
test('general cannot present a financial routing gap and code point limit matches server',()=>{
 const general=prepare({...input,intent:'general',question:'hello'});
 assert.equal(decode({...blocked,target:'needs_instrument',reason:'NEEDS_INSTRUMENT'},general,verifier),null);
 assert.ok(prepare({...input,question:'😀'.repeat(1600)}));
 assert.equal(prepare({...input,question:'😀'.repeat(1601)}),null);
});
