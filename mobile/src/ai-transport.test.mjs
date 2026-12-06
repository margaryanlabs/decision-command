import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mobileEnvelope,postMobileAi} from './ai-transport.mjs';
const ask={symbol:'ETHUSDT',locale:'ru',question:'Исследуй ETH',external_planner:false};
const id='12345678-1234-1234-1234-123456789abc';
const saved={symbol:'ETHUSDT',locale:'ru',question:'Исследуй ETH',conversation_id:id,request_id:id,include_previous:false,consent_to_store:true};
const response=(status,data={})=>({status,json:async()=>data});
test('public dialogue uses exact scoped fields and consent',()=>{
 assert.deepEqual(mobileEnvelope('contextual_ask',ask),{action:'contextual_ask',payload:ask});
 assert.deepEqual(mobileEnvelope('dialogue_ask',saved),{action:'dialogue_ask',payload:saved});
 for(const payload of [{...ask,actor:'foreign'},{...ask,external_planner:true},{...ask,symbol:'AAPL'},{...ask,question:''}])assert.equal(mobileEnvelope('contextual_ask',payload),null);
 assert.equal(mobileEnvelope('dialogue_ask',{...saved,consent_to_store:false}),null);
});
test('planning is separate from operator-only research and execution',()=>{
 assert.ok(mobileEnvelope('financial_plan',{task:'VALUATION',symbols:['AAPL']}));
 for(const action of ['financial_answer','financial_research','financial_composition','chart_intelligence','pcc_decision_context','send_order'])assert.equal(mobileEnvelope(action,{}),null);
});
test('transport uses one canonical authenticated POST, no credentials or retry',async()=>{
 let calls=0;
 const result=await postMobileAi(async(url,opts)=>{calls++;assert.equal(url,'https://vetointelligence.com/api/veto-synapse');assert.equal(opts.method,'POST');assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');assert.equal(opts.cache,'no-store');assert.equal(opts.headers.Authorization,'Bearer test-token');assert.deepEqual(JSON.parse(opts.body),{action:'contextual_ask',payload:ask});return response(200,{receipt:true})},'test-token','contextual_ask',ask);
 assert.deepEqual(result,{state:'received',data:{receipt:true}});assert.equal(calls,1);
});
test('known gateway failures are classified without exposing response details',async()=>{
 for(const [status,state] of [[400,'invalid-request'],[401,'signed-out'],[403,'restricted'],[409,'dialogue-conflict'],[429,'limited'],[503,'unavailable']]){
  let calls=0;const result=await postMobileAi(async()=>{calls++;return {status,json:async()=>{throw Error('invalid failure body')}}},'token','dialogue_ask',saved);
  assert.deepEqual(result,{state});assert.equal(calls,1);
 }
});
test('pre-abort and abort during response decoding cannot deliver a receipt',async()=>{
 const c=new AbortController();c.abort();let calls=0;
 assert.deepEqual(await postMobileAi(async()=>{calls++;return response(200)},'token','contextual_ask',ask,c.signal),{state:'cancelled'});assert.equal(calls,0);
 const d=new AbortController();
 assert.deepEqual(await postMobileAi(async()=>({status:200,json:async()=>{d.abort();return {receipt:true}}}),'token','contextual_ask',ask,d.signal),{state:'cancelled'});
});
test('invalid or forbidden request never contacts CORE',async()=>{
 let calls=0;assert.deepEqual(await postMobileAi(async()=>{calls++},'token','financial_answer',{}),{state:'rejected'});assert.equal(calls,0);
});

test('wallet is a read-only empty payload on canonical consumer gateway',async()=>{
 assert.deepEqual(mobileEnvelope('uhi_wallet',{}),{action:'uhi_wallet',payload:{}});
 for(const payload of [{actor:'foreign'},{amount:100},null,[]])assert.equal(mobileEnvelope('uhi_wallet',payload),null);
 assert.equal(mobileEnvelope('uhi_credit_grant',{}),null);
 const result=await postMobileAi(async(url,opts)=>{assert.equal(url,'https://vetointelligence.com/api/veto-synapse');assert.deepEqual(JSON.parse(opts.body),{action:'uhi_wallet',payload:{}});return response(200,{version:'uhi-wallet-v1',state:'READY',available:12,held:0,executionEnabled:false})},'token','uhi_wallet',{});
 assert.equal(result.state,'received');
});

test('closed wallet is distinct from research outage and never reads failure body',async()=>{const fetcher=async()=>({status:404,json:async()=>{throw Error('must not read')}});assert.deepEqual(await postMobileAi(fetcher,'token','uhi_wallet',{}),{state:'wallet-closed'});assert.deepEqual(await postMobileAi(fetcher,'token','contextual_ask',ask),{state:'unavailable'});});

test('POST denial retains only allowlisted machine code, not private text',async()=>{
 for(const [body,expected] of [[{code:'OPERATOR_REQUIRED',message:'private'},{state:'restricted',code:'OPERATOR_REQUIRED'}],[{code:'MOBILE_ORIGIN_RESTRICTED',token:'private'},{state:'restricted',code:'MOBILE_ORIGIN_RESTRICTED'}],[{code:'unknown',message:'private'},{state:'restricted'}]]){
  assert.deepEqual(await postMobileAi(async()=>response(403,body),'token','contextual_ask',ask),expected);
 }
});
test('cancel during denial decoding discards diagnostic',async()=>{
 const c=new AbortController();
 const result=await postMobileAi(async()=>({status:403,json:async()=>{c.abort();return {code:'OPERATOR_REQUIRED'}}}),'token','contextual_ask',ask,c.signal);
 assert.deepEqual(result,{state:'cancelled'});
});

test("general chat sends only explicitly consented question and locale",()=>{const p={question:"Hello",locale:"en",consent_to_external:true};assert.deepEqual(mobileEnvelope("groq_dialogue",p),{action:"groq_dialogue",payload:p});for(const bad of [{...p,consent_to_external:false},{...p,actor:"foreign"},{...p,question:"x".repeat(1001)}])assert.equal(mobileEnvelope("groq_dialogue",bad),null)});
