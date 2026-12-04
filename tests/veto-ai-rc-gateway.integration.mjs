import {MOBILE_PREVIEW_ORIGIN,isMobilePreview,mobileOrigin,mobilePreflight} from '../src/lib/veto-mobile-preview-origin.server.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import ts from 'typescript';
import {v3RightsAdmission} from '../src/domain/veto-ai-v3-data-rights.ts';
import {parseSynapseEnvelope,publicDialogueAdmission} from '../src/domain/veto-synapse-request.ts';
const owner='11111111-1111-4111-8111-111111111111',visitor='22222222-2222-4222-8222-222222222222';
const key='s'.repeat(48),host='http://veto-intelligence-private-api.internal';
const compiled=ts.transpileModule(readFileSync(new URL('../src/routes/api.veto-synapse.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
assert.equal(compiled.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
function fixture(extra={},reply=()=>Response.json({ok:true}),paidStatus='PLAN_REQUIRED'){
  const calls=[],sources=[],exports={};
  const modules={
    '@/domain/veto-synapse-request':{parseSynapseEnvelope,publicDialogueAdmission},
    '@/domain/veto-ai-v3-data-rights':{v3RightsAdmission},
    '@/lib/veto-mobile-preview-origin.server':{isMobilePreview,mobileOrigin:(r,scope,handler)=>mobileOrigin(r,scope,handler,env.VETO_MOBILE_PREVIEW_CORS_ENABLED==='true'),mobilePreflight:(r,scope)=>mobilePreflight(r,scope,env.VETO_MOBILE_PREVIEW_CORS_ENABLED==='true')},
    '@tanstack/react-router':{createFileRoute:()=>x=>x},
    '@/lib/veto-charts-auth.server':{verifyVetoChartsUser:async r=>r.headers.get('Authorization')==='Bearer operator'?{id:owner}:r.headers.get('Authorization')==='Bearer visitor'?{id:visitor}:null},
    '@/lib/veto-synapse-evidence.server':{readHelixPaperEvidence:async(_r,id,symbol,interval,run)=>{assert.deepEqual([id,symbol,interval,run],[owner,'ETHUSDT','4h',visitor]);return [{verdict:'WAIT'}];}},
    '@/lib/veto-world-macro.server':{worldMacroResearch:async()=>{sources.push('macro');return 1;}},
    '@/lib/veto-us-treasury-rates.server':{treasuryRateResearch:async()=>{sources.push('rates');return 2;}},
    '@/lib/veto-global-market-data.server':{getMultiAssetResearch:async()=>{sources.push('fx');return 3;}},
    '@/domain/eye-research-run':{readEyeWorkerReceipt:(id,value)=>({id,value})},
    '@/lib/eye-lite-context.server':{readEyeLiteContext:async()=>{sources.push('general-eye');return {fixture:true};},readEyeOfficialV3Context:async()=>{sources.push('eye');return {fixture:true};}},
    '@/domain/veto-eye-world-context':{projectEyeWorld:(symbol,context,cutoff)=>{assert.equal(context.fixture,true);assert.ok(Number.isSafeInteger(cutoff));return {version:'eye-world-context-v1',symbol,authorizesTrade:false};}},
    '@/lib/veto-invest-filings.server':{secV3CurrentContext:async symbol=>{sources.push('sec:'+symbol);return {version:'invest-current-context-v1',archiveState:'NOT_PERSISTED',authorizesTrade:false};}},
    '@/lib/veto-charts-tier-access.server':{checkChartsPaidCapability:async(id,capability)=>{sources.push(['membership',id,capability]);return {status:paidStatus,requiredPlan:'PRO'};}},
    'node:crypto':{createHash},
  };
  const env={VETO_SYNAPSE_OPERATOR_ENABLED:'true',VETO_RESEARCH_PRIVATE_ORIGIN:host,VETO_RESEARCH_GATEWAY_TOKEN:key,VETO_SYNAPSE_OPERATOR_IDS:owner,NODE_ENV:'production',...extra};
  new Function('exports','require','process','fetch',compiled.outputText)(exports,name=>{assert.ok(Object.hasOwn(modules,name),'Unexpected module '+name);return modules[name];},{env},async(url,init)=>{calls.push({path:url.pathname+url.search,method:init.method,headers:init.headers,body:init.body?JSON.parse(init.body):null});return reply(url,init);});
  async function send({auth='operator',query='',body,raw,method=body===undefined&&raw===undefined?'GET':'POST',contentType='application/json',origin,extraHeaders={}}={}){
    const request=new Request('https://fixture.invalid/api/veto-synapse'+query,{method,headers:{...(auth?{Authorization:'Bearer '+auth}:{}),'Content-Type':contentType,...(origin?{Origin:origin}:{}),...extraHeaders},...(method==='POST'?{body:raw??JSON.stringify(body)}:{})});
    return exports.Route.server.handlers[method]({request});
  }
  return {calls,sources,send};
}
const post=(action,payload)=>({body:{action,payload}});
const council={country:'USA',pair:'EURUSD',locale:'en',requestKey:'12345678-1234-4234-8234-123456789abc'};
test('disabled and unauthorized are closed before upstream',async()=>{
  const disabled=fixture({VETO_SYNAPSE_OPERATOR_ENABLED:'false'});assert.equal((await disabled.send()).status,404);assert.equal(disabled.calls.length,0);
  const f=fixture();for(const [auth,status] of [['',401],['visitor',403]])assert.equal((await f.send({auth,query:'?view=market_brief&symbol=BTCUSDT'})).status,status);assert.equal(f.calls.length,0);
});
test('access and all read routes are scoped and no-store',async()=>{
  const f=fixture();assert.equal((await f.send({query:'?access=1'})).status,200);assert.equal(f.calls.length,0);
  for(const [query,path] of [['','/v1/workspace'],['?view=model_lab','/v1/model-lab'],['?view=observatory','/v1/observatory'],['?view=market_brief&symbol=BTCUSDT','/v1/market-brief?symbol=BTCUSDT'],['?view=sentinel&symbol=ETHUSDT','/v1/sentinel?symbol=ETHUSDT'],['?view=hypothesis_outcome&symbol=SOLUSDT','/v1/hypothesis-outcome?symbol=SOLUSDT']]){
    const r=await f.send({query});assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'private, no-store');const call=f.calls.at(-1);assert.equal(call.path,path);assert.equal(call.method,'GET');assert.equal(call.headers['X-Veto-Actor'],owner);assert.equal(call.headers.Authorization,'Bearer '+key);
  }
});
test('ambiguous query and unsupported symbols fail closed',async()=>{
  const f=fixture();for(const query of ['?access=1&view=sentinel','?access=1&access=1','?view=model_lab&view=observatory','?view=unknown','?symbol=BTCUSDT','?view=market_brief','?view=sentinel&symbol=DOGEUSDT','?view=hypothesis_outcome&symbol=BTCUSDT&symbol=ETHUSDT','?view=model_lab&symbol=BTCUSDT'])assert.equal((await f.send({query})).status,400,query);
  assert.equal((await f.send({...post('queue',{}),query:'?view=model_lab'})).status,400);assert.equal(f.calls.length,0);
});
test('all five AI write-shaped research routes preserve actor boundary',async()=>{
  const f=fixture();for(const [action,path] of [['sentinel_create','/v1/sentinel/create'],['sentinel_cancel','/v1/sentinel/cancel'],['contextual_ask','/v1/contextual-agent'],['chart_intelligence','/v1/chart-intelligence'],['microstructure_refresh','/v1/microstructure/refresh']]){
    const req=post(action,{symbol:'SOLUSDT'});assert.equal((await f.send({...req,auth:'visitor'})).status,403);assert.equal((await f.send(req)).status,200);assert.equal(f.calls.at(-1).path,path);assert.equal(f.calls.at(-1).headers['X-Veto-Actor'],owner);
  }assert.equal(f.calls.length,5);
});
test('paper receipt projection ignores forged browser actor and receipts',async()=>{
  const f=fixture();const context={symbol:'ETHUSDT',interval:'4h',mode:'paper',locale:'en'};assert.equal((await f.send(post('ask',{context,question:'why wait?',paperRunId:visitor,actor:visitor,paper_receipts:[{verdict:'BUY'}]}))).status,200);assert.deepEqual(f.calls[0].body,{context,question:'why wait?',paper_receipts:[{verdict:'WAIT'}]});assert.equal(f.calls[0].headers['X-Veto-Actor'],owner);
});
test('invalid envelopes and request size rejected',async()=>{
  const f=fixture();for(const body of [{action:['council'],payload:{}},{action:'send_order',payload:{}},{action:'queue',payload:[]},{action:'queue',payload:{},actor:visitor},{action:'__proto__',payload:{}}])assert.equal((await f.send({body})).status,400);
  for(const extra of [{raw:'{bad'},{raw:'x'.repeat(8193)},{body:{action:'queue',payload:{}},contentType:'text/plain'}])assert.equal((await f.send(extra)).status,400);assert.equal(f.calls.length,0);
});
test('disabled Council and history cannot invoke provider or gateway',async()=>{
  const f=fixture();for(const action of ['council','council_history'])assert.equal((await f.send(post(action,{}))).status,503);assert.deepEqual(f.calls,[]);assert.deepEqual(f.sources,[]);
});
test('enabled Council projects server receipts, not client facts',async()=>{
  const f=fixture({VETO_GLOBAL_COUNCIL_ENABLED:'true'});assert.equal((await f.send(post('council',{...council,observations:[{value:999}]}))).status,400);assert.equal(f.sources.length,0);
  assert.equal((await f.send(post('council',council))).status,200);assert.equal(f.calls[0].path,'/v1/global-council');assert.deepEqual(f.calls[0].body.observations,[{id:'MACRO',value:1},{id:'RATES',value:2},{id:'FX',value:3}]);assert.match(f.calls[0].body.scope_hash,/^[0-9a-f]{64}$/);assert.equal(f.calls[0].body.request_key,council.requestKey);assert.equal(f.sources.length,3);
});
test('enabled Council history permits only run_id',async()=>{
  const f=fixture({VETO_GLOBAL_COUNCIL_MEMORY_ENABLED:'true'});assert.equal((await f.send(post('council_history',{actor:visitor}))).status,400);assert.equal((await f.send(post('council_history',{run_id:visitor}))).status,200);assert.deepEqual(f.calls[0].body,{run_id:visitor});assert.equal(f.calls[0].path,'/v1/council-history');assert.equal(f.calls[0].headers['X-Veto-Actor'],owner);assert.equal(f.sources.length,0);
});
test('invalid origins never receive credentials',async()=>{
  for(const origin of ['https://evil.example','http://localhost:8000','http://user:pass@service.internal','http://service.internal/path','http://service.internal?x=1','file://service.internal']){const f=fixture({VETO_RESEARCH_PRIVATE_ORIGIN:origin});assert.equal((await f.send()).status,503,origin);assert.equal(f.calls.length,0);}
});
test('upstream malformed, 422 and 500 responses fail closed',async()=>{
  for(const [response,status] of [[new Response('html'),503],[Response.json({}, {status:422}),400],[Response.json({}, {status:500}),503]]){const f=fixture({},()=>response);assert.equal((await f.send()).status,status);}
});

const rightsReview=scope=>JSON.stringify({version:'v3-rights-review-v1',scope,purpose:'OPERATOR_CURRENT_RESEARCH',reviewId:'test-review',expiresMs:Date.now()+60000});
test('V3 EYE context is local operator-only, explicitly rights-gated and bounded',async()=>{
 const query='?view=eye_world_context&symbol=BTCUSDT';
 for(const env of [{},{VETO_AI_V3_EYE_CONTEXT_ENABLED:'true'},{VETO_AI_V3_EYE_OFFICIAL_METADATA_APPROVED:'true'}]){
  const f=fixture(env);assert.equal((await f.send({query})).status,404);assert.deepEqual(f.sources,[]);assert.equal(f.calls.length,0);
 }
 const f=fixture({VETO_AI_V3_EYE_CONTEXT_ENABLED:'true',VETO_AI_V3_EYE_OFFICIAL_METADATA_APPROVED:'true',VETO_AI_V3_EYE_RIGHTS_REVIEW:rightsReview('EYE_OFFICIAL_METADATA'),VETO_AI_PUBLIC_DIALOGUE_ENABLED:'true'});
 assert.equal((await f.send({query,auth:'visitor'})).status,403);
 assert.equal((await f.send({query,auth:''})).status,401);
 for(const bad of ['?view=eye_world_context','?view=eye_world_context&symbol=DOGEUSDT',query+'&symbol=ETHUSDT',query+'&receipt=forged'])
  assert.equal((await f.send({query:bad})).status,400);
 assert.deepEqual(f.sources,[]);
 const r=await f.send({query});assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'private, no-store');
 assert.deepEqual(await r.json(),{version:'eye-world-context-v1',symbol:'BTCUSDT',authorizesTrade:false});
 assert.deepEqual(f.sources,['eye']);assert.equal(f.calls.length,0);
});

test('V3 Invest context is operator-only and current-capture rights gated',async()=>{
 const query='?view=invest_world_context&symbol=AAPL';
 for(const env of [{},{VETO_AI_V3_INVEST_CONTEXT_ENABLED:'true'},{VETO_AI_V3_SEC_METADATA_APPROVED:'true'}]){
  const f=fixture(env);assert.equal((await f.send({query})).status,404);assert.deepEqual(f.sources,[]);assert.equal(f.calls.length,0);
 }
 const f=fixture({VETO_AI_V3_INVEST_CONTEXT_ENABLED:'true',VETO_AI_V3_SEC_METADATA_APPROVED:'true',VETO_AI_V3_SEC_RIGHTS_REVIEW:rightsReview('SEC_NUMERIC_FACTS'),VETO_AI_PUBLIC_DIALOGUE_ENABLED:'true'});
 assert.equal((await f.send({query,auth:'visitor'})).status,403);
 assert.equal((await f.send({query,auth:''})).status,401);
 for(const bad of ['?view=invest_world_context','?view=invest_world_context&symbol=SPY',query+'&symbol=MSFT',query+'&cutoff=123'])
  assert.equal((await f.send({query:bad})).status,400);
 assert.deepEqual(f.sources,[]);
 const r=await f.send({query});assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'private, no-store');
 assert.deepEqual(await r.json(),{version:'invest-current-context-v1',archiveState:'NOT_PERSISTED',authorizesTrade:false});
 assert.deepEqual(f.sources,['sec:AAPL']);assert.equal(f.calls.length,0);
});

test('V3 data rights flags alone, wrong scope and expired review cannot fetch',async()=>{
 for(const [query,feature,approval,key,scope] of [
 ['?view=eye_world_context&symbol=BTCUSDT','VETO_AI_V3_EYE_CONTEXT_ENABLED','VETO_AI_V3_EYE_OFFICIAL_METADATA_APPROVED','VETO_AI_V3_EYE_RIGHTS_REVIEW','EYE_OFFICIAL_METADATA'],
 ['?view=invest_world_context&symbol=AAPL','VETO_AI_V3_INVEST_CONTEXT_ENABLED','VETO_AI_V3_SEC_METADATA_APPROVED','VETO_AI_V3_SEC_RIGHTS_REVIEW','SEC_NUMERIC_FACTS']]){
  for(const review of [undefined,'bad',rightsReview('OTHER'),JSON.stringify({...JSON.parse(rightsReview(scope)),expiresMs:Date.now()-1})]){
   const f=fixture({[feature]:'true',[approval]:'true',[key]:review});assert.equal((await f.send({query})).status,404);assert.deepEqual(f.sources,[]);assert.equal(f.calls.length,0);
  }
 }
});

test('V3 commercial status is read-only, actor-bound and distinct from AI activation',async()=>{
 const query='?access=research';
 const disabled=fixture();assert.equal((await disabled.send({query})).status,404);assert.deepEqual(disabled.sources,[]);
 const env={VETO_AI_V3_COMMERCIAL_STATUS_ENABLED:'true',VETO_AI_PUBLIC_DIALOGUE_ENABLED:'true'};
 for(const status of ['GRANTED','PLAN_REQUIRED','PLAN_UNAVAILABLE','UNAVAILABLE']){
  const f=fixture(env,()=>Response.json({ok:true}),status);
  const r=await f.send({query,auth:'visitor'});
  assert.equal(r.status,status==='UNAVAILABLE'?503:200);
  if(r.ok)assert.deepEqual(await r.json(),{version:'veto-ai-commercial-status-v1',researchMembership:status,requiredPlan:'PRO',paidAiActivation:'NOT_OPEN',quotaUpgrade:false,operatorPrivilegesGranted:false,executionAuthority:false});
  assert.deepEqual(f.sources,[['membership',visitor,'SERVER_RESEARCH']]);assert.equal(f.calls.length,0);
  assert.equal((await f.send({query:'?view=model_lab',auth:'visitor'})).status,403);
 }
 const f=fixture(env);for(const bad of [query+'&tier=PRO',query+'&actor='+owner,query+'&access=1'])assert.equal((await f.send({query:bad,auth:'visitor'})).status,400);
 assert.equal((await f.send({query,auth:''})).status,401);assert.deepEqual(f.sources,[]);assert.equal(f.calls.length,0);
 assert.deepEqual(await (await f.send({query:'?access=1',auth:'visitor'})).json(),{code:'AUTHORIZED',scope:'dialogue'});
});

test('public dialogue rejects actor injection, ambiguous consent and malformed payloads before private fetch',async()=>{
 const f=fixture({VETO_AI_PUBLIC_DIALOGUE_ENABLED:'true'});
 const q={symbol:'BTCUSDT',locale:'ru',question:'Проверь рынок'};
 const saved={...q,conversation_id:owner,request_id:visitor,include_previous:false,consent_to_store:true};
 for(const [action,payload] of [
 ['contextual_ask',{...q,external_planner:true}],['contextual_ask',{...q,external_planner:false,actor:owner}],
 ['contextual_ask',{...q,question:'  ',external_planner:false}],['contextual_ask',{...q,symbol:'DOGEUSDT',external_planner:false}],
 ['dialogue_ask',{...saved,consent_to_store:1}],['dialogue_ask',{...saved,consent_to_store:false}],['dialogue_ask',{...saved,include_previous:'false'}],
 ['dialogue_ask',{...saved,actor:owner}],['dialogue_ask',{...saved,external_planner:true}],['dialogue_ask',{...saved,request_id:'bad'}],
 ['dialogue_read',{conversation_id:owner,actor:owner}],['dialogue_delete',{conversation_id:'bad'}],['dialogue_list',{actor:owner}]
 ])assert.equal((await f.send({...post(action,payload),auth:'visitor'})).status,400,action);
 assert.deepEqual(f.calls,[]);assert.deepEqual(f.sources,[]);
 for(const [action,payload] of [['contextual_ask',{...q,external_planner:false}],['dialogue_ask',saved],['dialogue_list',{}],['dialogue_read',{conversation_id:owner}],['dialogue_delete',{conversation_id:owner}]]){
  assert.equal((await f.send({...post(action,payload),auth:'visitor'})).status,200);
  assert.equal(f.calls.at(-1).headers['X-Veto-Actor'],visitor);
  assert.deepEqual(f.calls.at(-1).body,payload);
 }
 for(const action of ['ask','queue','council','council_history','sentinel_create','sentinel_cancel','chart_intelligence','microstructure_refresh']){
  assert.equal((await f.send({...post(action,{}),auth:'visitor'})).status,403);
 }
 assert.equal(f.calls.length,5);
});

test('Unified mobile boundary prevents operator escalation even with every V3 flag enabled',async()=>{
 const flags={VETO_AI_PUBLIC_DIALOGUE_ENABLED:'true',VETO_MOBILE_PREVIEW_CORS_ENABLED:'true',VETO_AI_V3_EYE_CONTEXT_ENABLED:'true',VETO_AI_V3_EYE_OFFICIAL_METADATA_APPROVED:'true',VETO_AI_V3_INVEST_CONTEXT_ENABLED:'true',VETO_AI_V3_SEC_METADATA_APPROVED:'true',VETO_AI_V3_EYE_RIGHTS_REVIEW:rightsReview('EYE_OFFICIAL_METADATA'),VETO_AI_V3_SEC_RIGHTS_REVIEW:rightsReview('SEC_NUMERIC_FACTS')};
 const f=fixture(flags),origin=MOBILE_PREVIEW_ORIGIN;
 for(const query of ['?view=eye_world_context&symbol=BTCUSDT','?view=invest_world_context&symbol=AAPL','?view=sentinel&symbol=BTCUSDT']){
  assert.equal((await f.send({query,origin})).status,403);
  assert.equal((await f.send({query,origin,method:'OPTIONS',extraHeaders:{'Access-Control-Request-Method':'GET','Access-Control-Request-Headers':'authorization'}})).status,403);
 }
 assert.deepEqual(f.sources,[]);assert.deepEqual(f.calls,[]);
 const access=await f.send({query:'?access=1',origin});assert.equal(access.status,200);assert.deepEqual(await access.json(),{code:'AUTHORIZED',scope:'dialogue'});assert.equal(access.headers.get('access-control-allow-origin'),origin);
 const privateAction=await f.send({...post('sentinel_create',{symbol:'SOLUSDT'}),origin});assert.equal(privateAction.status,403);assert.deepEqual(f.calls,[]);
 const disabled=fixture({...flags,VETO_MOBILE_PREVIEW_CORS_ENABLED:'false'});assert.equal((await disabled.send({query:'?access=1',origin})).status,403);
});
test('V3 local research still requires validated private origin configuration',async()=>{
 const f=fixture({VETO_RESEARCH_PRIVATE_ORIGIN:'https://evil.example',VETO_AI_V3_EYE_CONTEXT_ENABLED:'true',VETO_AI_V3_EYE_OFFICIAL_METADATA_APPROVED:'true',VETO_AI_V3_INVEST_CONTEXT_ENABLED:'true',VETO_AI_V3_SEC_METADATA_APPROVED:'true'});
 for(const query of ['?view=eye_world_context&symbol=BTCUSDT','?view=invest_world_context&symbol=AAPL'])assert.equal((await f.send({query})).status,503);
 assert.deepEqual(f.sources,[]);assert.deepEqual(f.calls,[]);
});
