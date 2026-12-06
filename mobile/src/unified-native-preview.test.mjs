import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareUnifiedPreview as prepare,decodeUnifiedPreview as decode} from './unified-native-preview.mjs';
import {mobileEnvelope,postMobileAi} from './ai-transport.mjs';
import {requestUnifiedNative} from './unified-native-request.mjs';
import {independentNativeAvailable,nativeHomeSuggestions,independentNativeInput,nativeHomeResult} from './native-home.mjs';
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

test('unified transport is default off and strict stateless when explicitly admitted',()=>{
 assert.equal(mobileEnvelope('unified_turn',req.payload),null);
 assert.deepEqual(mobileEnvelope('unified_turn',req.payload,true),req);
 for(const payload of [{...req.payload,consent_to_store:true},{...req.payload,request_id:'id'},{...req.payload,intent:'auto'},{...req.payload,question:' '+req.payload.question},{...req.payload,model:'Sigma'}])assert.equal(mobileEnvelope('unified_turn',payload,true),null);
});
test('unified transport uses existing authenticated endpoint once, never retries or falls back',async()=>{
 let calls=0;const fetcher=async(url,opts)=>{calls++;assert.equal(url,'https://vetointelligence.com/api/veto-synapse');assert.equal(opts.headers.Authorization,'Bearer test-token');assert.equal(opts.redirect,'error');assert.equal(opts.cache,'no-store');assert.equal(opts.credentials,'omit');assert.deepEqual(JSON.parse(opts.body),req);return {status:404,json:async()=>assert.fail('failure body')}};
 assert.deepEqual(await postMobileAi(fetcher,'test-token','unified_turn',req.payload),{state:'rejected'});assert.equal(calls,0);
 assert.deepEqual(await postMobileAi(fetcher,'test-token','unified_turn',req.payload,undefined,true),{state:'unified-closed'});assert.equal(calls,1);
});
test('request boundary checks default-off, identity and cancellation before send',async()=>{
 let calls=0;const base={enabled:true,authorized:true,isCurrent:()=>true,send:async()=>{calls++},input,decodeReply:verifier};
 for(const [patch,state] of [[{enabled:false},'unified-closed'],[{authorized:false},'restricted'],[{isCurrent:()=>false},'restricted'],[{signal:{aborted:true}},'cancelled'],[{input:{...input,provider:'x'}},'rejected']])assert.deepEqual(await requestUnifiedNative({...base,...patch}),{state});
 assert.equal(calls,0);
});
test('current request returns only validated native or honest blocked receipt',async()=>{
 let calls=0;const base={enabled:true,authorized:true,isCurrent:()=>true,send:async(action,payload)=>{calls++;assert.equal(action,'unified_turn');assert.deepEqual(payload,req.payload);assert.ok(Object.isFrozen(payload));return {state:'received',data:native}},input,decodeReply:verifier};
 assert.equal((await requestUnifiedNative(base)).receipt.state,'native');assert.equal(calls,1);
 const denied=await requestUnifiedNative({...base,input:{...input,intent:'general',question:'hello'},send:async()=>({state:'received',data:blocked})});assert.equal(denied.receipt.state,'blocked');
 assert.deepEqual(await requestUnifiedNative({...base,send:async()=>({state:'received',data:{...native,external_calls:1}})}),{state:'invalid-receipt'});
});
test('late response after logout or abort cannot enter current conversation',async()=>{
 let current=true;const signal={aborted:false},base={enabled:true,authorized:true,isCurrent:()=>current,input,decodeReply:()=>assert.fail('stale decoder')};
 assert.deepEqual(await requestUnifiedNative({...base,send:async()=>{current=false;return {state:'received',data:native}}}),{state:'superseded'});
 current=true;
 assert.deepEqual(await requestUnifiedNative({...base,signal,send:async()=>{signal.aborted=true;return {state:'received',data:native}}}),{state:'cancelled'});
});

test('native Home is independent and unavailable with chart, history, guest or busy contexts',()=>{
 const base={enabled:true,authorized:true,active:true,busy:false,context:null,seed:null,requestedAsset:null,historyOpen:false,attachmentPending:false,listening:false};
 assert.equal(independentNativeAvailable(base),true);
 for(const patch of [{enabled:false},{authorized:false},{active:false},{busy:true},{context:{}},{seed:{}},{requestedAsset:'BTCUSDT'},{historyOpen:true},{attachmentPending:true},{listening:true}])assert.equal(independentNativeAvailable({...base,...patch}),false);
});
test('native Home suggestions are exact current commands without implicit context',()=>{
 for(const ru of [false,true])for(const question of nativeHomeSuggestions(ru)){const candidate=independentNativeInput(question,ru?'ru':'en');assert.equal(candidate.symbol,null);assert.equal(candidate.intent,'auto');assert.ok(prepare(candidate));}
 assert.equal(independentNativeInput('  ','en'),null);assert.equal(independentNativeInput('x'.repeat(1601),'en'),null);assert.equal(independentNativeInput('hello','xx'),null);
});
test('native Home preserves blocked, partial, unavailable and failure states without fake answers',()=>{
 const reply={answer:'fixture',evidence:[]};assert.deepEqual(nativeHomeResult({state:'received',receipt:{state:'native',coverage:'partial',symbol:'BTCUSDT',reply,tradeAuthorized:false}}),{state:'native',coverage:'partial',symbol:'BTCUSDT',reply});
 assert.deepEqual(nativeHomeResult({state:'received',receipt:{state:'blocked',coverage:'gap',reason:'GENERAL_ENGINE_REQUIRED',tradeAuthorized:false}}),{state:'blocked',reason:'GENERAL_ENGINE_REQUIRED'});
 assert.deepEqual(nativeHomeResult({state:'unified-closed'}),{state:'error',reason:'unified-closed'});
 assert.deepEqual(nativeHomeResult({state:'received',receipt:{state:'native',coverage:'partial',reply,tradeAuthorized:true}}),{state:'error',reason:'invalid-receipt'});
});
