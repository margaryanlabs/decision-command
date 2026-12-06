import {parseServerContextReviewRequest,buildServerContextReview,parseServerContextReview} from "../src/domain/veto-ai-chart-integration.ts";
import {v3RightsAdmission} from "../src/domain/veto-ai-v3-data-rights.ts";
import {resolveCurrentScope,resolveCurrentBatch} from "../src/domain/veto-financial-dispatch.ts";
import {buildFinancialAnswer} from "../src/domain/veto-financial-answer.ts";
import {composeFinancialResearch} from "../src/domain/veto-financial-composition.ts";
import {parseSynapseEnvelope,publicDialogueAdmission,planFinancialScope} from "../src/domain/veto-synapse-request.ts";
import {isMobilePreview,mobileOrigin,mobilePreflight} from "../src/lib/veto-mobile-preview-origin.server.ts";
import {pilotSymbol} from "../src/domain/veto-ai-workspace.ts";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import ts from "typescript";

const owner="11111111-1111-4111-8111-111111111111";
const host="http://veto-intelligence-private-api.internal";
const secret="s".repeat(48);
const run="22222222-2222-4222-8222-222222222222";
const evidence={verdict:"WAIT",reason_code:"VOLATILITY_GUARD",evidence_hash:"a".repeat(64)};

function load(path,imports,env,transport){
  const source=readFileSync(new URL("../"+path,import.meta.url),"utf8");
  const compiled=ts.transpileModule(source,{compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}});
  const exports={};
  new Function("exports","require","process","fetch",compiled.outputText)(
    exports,key=>{
      assert.ok(Object.hasOwn(imports,key),key);
      return imports[key];
    },{env},transport);
  return exports;
}

function gateway(transport,extra={},readResearch=()=>assert.fail("unexpected research source")){
  const auth={verifyVetoChartsUser:async request=>{
    if(request.headers.get("authorization")==="Bearer operator")return {id:owner};
    if(request.headers.get("authorization")==="Bearer visitor")return {id:run};
    if(request.headers.get("authorization")==="Bearer visitorB")return {id:"33333333-3333-4333-8333-333333333333"};
    return null;
  }};
  const {Route}=load("src/routes/api.veto-synapse.ts",{
    "@tanstack/react-router":{createFileRoute:()=>options=>options},
    "@/lib/veto-charts-auth.server":auth,
    "@/lib/veto-uhi-wallet.server":{readUhiWallet:async(_request,actor,payload)=>{
      if(Object.keys(payload??{}).length||!payload)return Response.json({code:"INVALID_REQUEST"},{status:400});
      assert.equal(actor,run);
      return Response.json({version:"uhi-wallet-v1",state:"NOT_INITIALIZED",executionEnabled:false});
    }},
    "@/domain/veto-synapse-request":{parseSynapseEnvelope,publicDialogueAdmission,planFinancialScope},
    "@/domain/veto-ai-v3-data-rights":{v3RightsAdmission},
    "@/domain/veto-ai-chart-integration":{parseServerContextReviewRequest,buildServerContextReview},
    "@/domain/veto-financial-dispatch":{resolveCurrentScope,resolveCurrentBatch},
    "@/domain/veto-financial-answer":{buildFinancialAnswer},
    "@/domain/veto-financial-composition":{composeFinancialResearch},
    "@/lib/veto-financial-dispatch.server":{readCurrentFinancialResearch:readResearch},
    "@/lib/veto-mobile-preview-origin.server":{isMobilePreview,
      mobileOrigin:(r,scope,handler)=>mobileOrigin(r,scope,handler,extra.VETO_MOBILE_PREVIEW_CORS_ENABLED==="true"),
      mobilePreflight:(r,scope)=>mobilePreflight(r,scope,extra.VETO_MOBILE_PREVIEW_CORS_ENABLED==="true")},
    "@/lib/veto-synapse-evidence.server":{readHelixPaperEvidence:async(_request,actor,symbol,interval,id)=>{
      assert.deepEqual([actor,symbol,interval,id],[owner,"ETHUSDT","4h",run]);
      return [evidence];
    }},
  },{
    VETO_SYNAPSE_OPERATOR_ENABLED:"true",VETO_RESEARCH_PRIVATE_ORIGIN:host,VETO_RESEARCH_GATEWAY_TOKEN:secret,
    VETO_SYNAPSE_OPERATOR_IDS:owner,...extra,
  },transport);
  return Route.server.handlers;
}

const request=(auth,body,path="/api/veto-synapse")=>new Request("https://fixture.invalid"+path,{
  method:body?"POST":"GET",
  headers:{"Content-Type":"application/json",...(auth?{Authorization:"Bearer "+auth}:{})},
  ...(body?{body:JSON.stringify(body)}:{}),
});

test("operator gateway requires authenticated allowlist before contacting Research", async()=>{
  const route=gateway(()=>assert.fail("unexpected upstream request"));
  assert.equal((await route.GET({request:request(null)})).status,401);
  assert.equal((await route.GET({request:request("visitor")})).status,403);
  assert.equal((await route.GET({request:request("operator",null,"/api/veto-synapse?access=1")})).status,200);
  assert.equal((await route.POST({request:request("operator",{action:"send_order",payload:{}})})).status,400);
});

test("VETO AI BTC, ETH and SOL search normalization survives repeated router validation",async()=>{
  const {Route}=load("src/routes/veto-ai.tsx",{
    "@tanstack/react-router":{createFileRoute:()=>options=>options,notFound:()=>new Error("not found")},
    "@/components/ai/veto-synapse":{
      SynapsePanel:()=>null,synapseContext:()=>({}),synapseUiEnabled:true,
    },
    "@/components/ai/veto-ai-dialogue":{VetoAiDialogue:()=>null},
    "@/lib/i18n":{useI18n:()=>({locale:"en"})},
    "@/lib/veto-charts-public-seo":{chartsProductSite:true},
    "react":{useState:()=>["dark",()=>{}]},
    "@/domain/veto-ai-workspace":{pilotSymbol},
    "react/jsx-runtime":{jsx:()=>null,jsxs:()=>null},
  },{},()=>{});
  const initial=Route.validateSearch({symbol:"ETHUSDT",interval:"1h",mode:"paper"});
  const revalidated=Route.validateSearch(initial);
  assert.deepEqual(revalidated,initial);
  assert.equal(revalidated.symbol,"ETH");
  assert.equal(revalidated.mode,"paper");
  for(const [raw,normalized,asset] of [["BTCUSDT","BTC","BTCUSDT"],["ETHUSDT","ETH","ETHUSDT"],["SOLUSDT","SOL","SOLUSDT"]]){
    const value=Route.validateSearch({symbol:raw,interval:"4h",mode:"live"});
    assert.deepEqual(value,{symbol:normalized,interval:"4h",mode:"live"});
    assert.deepEqual(Route.validateSearch(value),value);
    assert.equal(pilotSymbol(value.symbol),asset);
  }
  assert.equal(Route.validateSearch({symbol:"DOGEUSDT"}).symbol,undefined);
  assert.equal(Route.validateSearch({}).symbol,undefined);
  const sol=Route.validateSearch({symbol:"SOLUSDT",interval:"1h"});
  assert.equal(sol.symbol,"SOL");
  assert.deepEqual(Route.validateSearch(sol),sol);
});

test("Model Lab uses the existing operator gate and read-only private route",async()=>{
  let reads=0;
  const route=gateway((url,init)=>{
    assert.equal(url.href,host+"/v1/model-lab");
    assert.equal(init.method,"GET");
    assert.equal(init.headers["X-Veto-Actor"],owner);
    assert.equal(init.headers.Authorization,"Bearer "+secret);
    reads++;
    return Response.json({status:"NO_REGISTERED_MODELS",candidate_count:0,
      models:[],quality_claim:"NOT_ESTABLISHED",grants_execution_authority:false,
      limitations:[]});
  });
  const path="/api/veto-synapse?view=model_lab";
  assert.equal((await route.GET({request:request(null,null,path)})).status,401);
  assert.equal((await route.GET({request:request("visitor",null,path)})).status,403);
  assert.equal((await route.POST({request:request("operator",
    {action:"model_lab",payload:{}},path)})).status,400);
  const response=await route.GET({request:request("operator",null,path)});
  assert.equal(response.status,200);
  assert.equal((await response.json()).candidate_count,0);
  assert.equal(reads,1);
});

test("operator identity and Paper evidence come from the server and never from the browser", async()=>{
  const route=gateway((url,init)=>{
    assert.equal(url.href,host+"/v1/copilot");
    assert.equal(init.headers.Authorization,"Bearer "+secret);
    assert.equal(init.headers["X-Veto-Actor"],owner);
    assert.deepEqual(JSON.parse(init.body),{
      context:{symbol:"ETHUSDT",interval:"4h",mode:"paper",locale:"en"},
      question:"Why did HELIX wait?",paper_receipts:[evidence],
    });
    return Response.json({answer:"WAIT",evidence:[]});
  });
  const payload={context:{symbol:"ETHUSDT",interval:"4h",mode:"paper",locale:"en"},
    question:"Why did HELIX wait?",paperRunId:run,actor:run,paper_receipts:[{verdict:"BUY"}]};
  const response=await route.POST({request:request("operator",{action:"ask",payload})});
  assert.equal(response.status,200);
  assert.equal((await response.json()).answer,"WAIT");
});

test("HELIX journal projection filters foreign runs and strips financial fields",async()=>{
  const timestamp="2025-01-01T00:00:00.000Z";
  const observed="2024-12-31T23:59:00.000Z";
  const adjacent="33333333-3333-4333-8333-333333333333";
  const {readHelixPaperEvidence}=load("src/lib/veto-synapse-evidence.server.ts",{
    "@tanstack/react-start/server-only":{},
    "@/lib/veto-charts-auth.server":{vetoChartsPublicServerConfig:()=>({url:"https://fixture.invalid",publishableKey:"fixture"})},
  },{},async(url,init)=>{
    assert.equal(init.headers.Authorization,"Bearer operator");
    if(url.pathname.endsWith("_runs")){
      assert.equal(url.searchParams.get("owner_user_id"),"eq."+owner);
      assert.equal(url.searchParams.get("id"),"eq."+run);
      return Response.json([{id:run,owner_user_id:owner},{id:adjacent,owner_user_id:adjacent}]);
    }
    assert.equal(url.searchParams.get("run_id"),"in.("+run+")");
    const record={run_id:run,captured_at:timestamp,exchange_at:observed,chain_hash:"a".repeat(64),
      event_jsonb:{action:"WAIT",reason:"VOLATILITY_GUARD",modeledFill:{cash:500}}};
    return Response.json([record,{...record,run_id:adjacent}]);
  });
  assert.deepEqual(await readHelixPaperEvidence(request("operator"),owner,"ETHUSDT","4h",run),
    [{...evidence,observed_at:observed,available_at:timestamp}]);
});

test("the configured Render private service accepts its dashboard hostname with suffix",async()=>{
  const privateOrigin="http://veto-intelligence-private-api-2j3e:10000";
  const route=gateway((url)=>{
    assert.equal(url.origin,privateOrigin);
    return Response.json({datasets:[],jobs:[]});
  },{VETO_RESEARCH_PRIVATE_ORIGIN:privateOrigin});
  assert.equal((await route.GET({request:request("operator")})).status,200);
});

test("HELIX recovery can read terminal status with new trading disabled",async()=>{
  const token="t".repeat(56);
  let reads=0;
  const {Route}=load("src/routes/api.charts-spot-automation.ts",{
    "@tanstack/react-router":{createFileRoute:()=>options=>options},
    "node:crypto":await import("node:crypto"),
    "@/lib/veto-charts-live-execution.server":{
      chartsSpotAutomationReady:()=>false,
      executeChartsSpotAutomationSignal:()=>assert.fail("dispatch is disabled"),
      reconcileHelixSpotDecision:async(accountId,decisionId)=>{
        reads++;
        assert.deepEqual([accountId,decisionId],[owner,run]);
        return {ok:true,terminal:true,state:"PARTIALLY_FILLED_CANCELLED"};
      },
    },
  },{NODE_ENV:"production",VETO_HELIX_SPOT_RECONCILIATION_ENABLED:"true",
     VETO_CHARTS_SPOT_AUTOMATION_WORKER_TOKEN:token},()=>assert.fail("unexpected network request"));
  const post=Route.server.handlers.POST;
  const body={accountId:owner,decisionId:run};
  const path="/api/charts-spot-automation?reconcile=1";
  assert.equal((await post({request:request("unauthorized",body,path)})).status,404);
  assert.equal((await post({request:request(token,body,"/api/charts-spot-automation")})).status,404);
  assert.equal((await post({request:request(token,{...body,side:"SELL"},path)})).status,400);
  const allowed=await post({request:request(token,body,path)});
  assert.equal((await allowed.json()).terminal,true);
  assert.equal(reads,1);
});

test("Market Brief strictly routes the three pilot instruments behind existing operator gate",async()=>{
  let calls=0;
  const route=gateway((url,init)=>{
    assert.equal(url.href,host+"/v1/market-brief?symbol=SOLUSDT");
    assert.equal(init.headers["X-Veto-Actor"],owner);
    assert.equal(init.method,"GET");calls++;
    return Response.json({mode:"RULE_BASED"});
  });
  const path="/api/veto-synapse?view=market_brief";
  assert.equal((await route.GET({request:request(null,null,path+"&symbol=SOLUSDT")})).status,401);
  assert.equal((await route.GET({request:request("visitor",null,path+"&symbol=SOLUSDT")})).status,403);
  for(const suffix of ["","&symbol=DOGEUSDT","&symbol=BTCUSDT&symbol=ETHUSDT"])
    assert.equal((await route.GET({request:request("operator",null,path+suffix)})).status,400);
  assert.equal((await route.GET({request:request("operator",null,path+"&symbol=SOLUSDT")})).status,200);
  assert.equal(calls,1);
});


test("Sentinel routes are operator-only, actor is server asserted, and reads are scoped",async()=>{
  let calls=0;
  const route=gateway((url,init)=>{
    assert.equal(init.headers["X-Veto-Actor"],owner);
    assert.equal(init.headers.Authorization,"Bearer "+secret);
    calls++;
    if(init.method==="GET")assert.equal(url.href,host+"/v1/sentinel?symbol=SOLUSDT");
    else {
      assert.equal(url.href,host+"/v1/sentinel/create");
      assert.equal(JSON.parse(init.body).symbol,"SOLUSDT");
    }
    return Response.json({version:"sentinel-watch-v1"});
  });
  const path="/api/veto-synapse?view=sentinel";
  assert.equal((await route.GET({request:request("visitor",null,path+"&symbol=SOLUSDT")})).status,403);
  assert.equal((await route.GET({request:request("operator",null,path+"&symbol=SOLUSDT&symbol=BTCUSDT")})).status,400);
  assert.equal((await route.GET({request:request("operator",null,path+"&symbol=SOLUSDT")})).status,200);
  assert.equal((await route.POST({request:request("visitor",{action:"sentinel_create",payload:{symbol:"SOLUSDT"}})})).status,403);
  assert.equal((await route.POST({request:request("operator",{action:"sentinel_create",payload:{symbol:"SOLUSDT"}})})).status,200);
  assert.equal(calls,2);
});


test("Contextual agent is operator-scoped and separate from order actions",async()=>{
  let calls=0;
  const route=gateway((url,init)=>{
    assert.equal(url.href,host+"/v1/contextual-agent");
    assert.equal(init.headers["X-Veto-Actor"],owner);
    assert.equal(JSON.parse(init.body).symbol,"SOLUSDT");
    calls++;return Response.json({decision:"WAIT",grants_execution_authority:false});
  });
  const payload={symbol:"SOLUSDT",locale:"en",question:"market",external_planner:false};
  assert.equal((await route.POST({request:request("visitor",{action:"contextual_ask",payload})})).status,403);
  assert.equal((await route.POST({request:request("operator",{action:"contextual_ask",payload})})).status,200);
  assert.equal(calls,1);
});


test("Chart intelligence uses explicit read-only research action and authenticated operator",async()=>{
  let calls=0;
  const route=gateway((url,init)=>{
    assert.equal(url.href,host+"/v1/chart-intelligence");
    assert.equal(init.headers["X-Veto-Actor"],owner);
    assert.equal(JSON.parse(init.body).intent,"REFERENCE");
    calls++;return Response.json({status:"REFERENCE_ONLY",can_overlay:false});
  });
  const payload={version:"chart-intelligence-v1",intent:"REFERENCE",venue:"hyperliquid"};
  assert.equal((await route.POST({request:request("visitor",{action:"chart_intelligence",payload})})).status,403);
  assert.equal((await route.POST({request:request("operator",{action:"chart_intelligence",payload})})).status,200);
  assert.equal(calls,1);
});


test("gateway rejects ambiguous queries, read-only view writes, and non-string actions",async()=>{
  const route=gateway(()=>assert.fail("ambiguous request reached upstream"));
  for(const suffix of ["?view=unknown","?view=model_lab&view=observatory","?symbol=BTCUSDT",
    "?access=1&view=sentinel","?access=1&access=1","?view=model_lab&symbol=BTCUSDT"])
    assert.equal((await route.GET({request:request("operator",null,"/api/veto-synapse"+suffix)})).status,400);
  assert.equal((await route.POST({request:request("operator",{action:"queue",payload:{}},"/api/veto-synapse?view=model_lab")})).status,400);
  assert.equal((await route.POST({request:request("operator",{action:["ask"],payload:{}})})).status,400);
});

test("coerced action arrays cannot bypass council or paper evidence projection",async()=>{
  let requests=0;
  const route=gateway(()=>{requests++;return Response.json({});});
  for(const action of [["ask"],["council"],["council_history"],["queue"]]){
    const r=await route.POST({request:request("operator",{action,payload:{observations:[{value:999}],paper_receipts:[{verdict:"BUY"}]}})});
    assert.equal(r.status,400);
  }
  assert.equal(requests,0);
});
test("disabled council and archive reject before contacting upstream",async()=>{
  const route=gateway(()=>assert.fail("unexpected upstream"));
  for(const action of ["council","council_history"]){
    const r=await route.POST({request:request("operator",{action,payload:{}})});
    assert.equal(r.status,503);
  }
});


test("integrated envelope is strict and both research surfaces are retained",()=>{
  for(const [action,path] of [["council","/v1/global-council"],["council_history","/v1/council-history"],["microstructure_refresh","/v1/microstructure/refresh"],["contextual_ask","/v1/contextual-agent"]]){
    assert.equal(parseSynapseEnvelope({action,payload:{}}).path,path);
    assert.equal(parseSynapseEnvelope({action,payload:{},actor:owner}),null);
  }
  assert.equal(parseSynapseEnvelope({action:"send_order",payload:{}}),null);
});
test("hypothesis archive remains operator-scoped in combined gateway",async()=>{
  let calls=0;
  const route=gateway((url,init)=>{
    assert.equal(url.href,host+"/v1/hypothesis-outcome?symbol=SOLUSDT");
    assert.equal(init.method,"GET");assert.equal(init.headers["X-Veto-Actor"],owner);
    calls++;return Response.json({status:"UNAVAILABLE"});
  });
  const path="/api/veto-synapse?view=hypothesis_outcome&symbol=SOLUSDT";
  assert.equal((await route.GET({request:request("visitor",null,path)})).status,403);
  assert.equal((await route.GET({request:request("operator",null,path)})).status,200);
  assert.equal(calls,1);
});


test("public dialogue entitlement is explicit, actor-bound and never grants operator or external planner access",async()=>{
  const calls=[];
  const route=gateway((url,init)=>{
    calls.push({path:url.pathname,actor:init.headers["X-Veto-Actor"],body:JSON.parse(init.body)});
    assert.equal(init.headers.Authorization,"Bearer "+secret);
    return Response.json({fixture:true});
  },{VETO_AI_PUBLIC_DIALOGUE_ENABLED:"true"});
  const access="/api/veto-synapse?access=1";
  assert.equal((await route.GET({request:request(null,null,access)})).status,401);
  assert.deepEqual(await (await route.GET({request:request("visitor",null,access)})).json(),{code:"AUTHORIZED",scope:"dialogue"});
  assert.deepEqual(await (await route.GET({request:request("operator",null,access)})).json(),{code:"AUTHORIZED",scope:"operator"});
  for(const view of ["","?view=model_lab","?view=observatory","?view=sentinel&symbol=BTCUSDT","?view=market_brief&symbol=BTCUSDT","?view=hypothesis_outcome&symbol=BTCUSDT"])
    assert.equal((await route.GET({request:request("visitor",null,"/api/veto-synapse"+view)})).status,403);
  for(const action of ["ask","queue","council","council_history","sentinel_create","sentinel_cancel","chart_intelligence","microstructure_refresh","pcc_decision_context"])
    assert.equal((await route.POST({request:request("visitor",{action,payload:{}})})).status,403,action);
  const payload={symbol:"BTCUSDT",locale:"en",question:"What changed?",external_planner:false};
  for(const bad of [{...payload,external_planner:true},{...payload,external_planner:0},{...payload,actor:owner}]){
    assert.equal((await route.POST({request:request("visitor",{action:"contextual_ask",payload:bad})})).status,400);
  }
  assert.equal(calls.length,0);
  assert.equal((await route.POST({request:request("visitor",{action:"contextual_ask",payload})})).status,200);
  assert.deepEqual(calls[0],{path:"/v1/contextual-agent",actor:run,body:payload});
  for(const action of ["dialogue_list","dialogue_read","dialogue_delete","dialogue_ask"]){
    const data=action==="dialogue_list"?{}:action==="dialogue_ask"?{conversation_id:owner,request_id:run,symbol:"BTCUSDT",locale:"en",question:"What changed?",include_previous:false,consent_to_store:true}:{conversation_id:owner};
    assert.equal((await route.POST({request:request("visitor",{action,payload:data})})).status,200);
    assert.equal(calls.at(-1).actor,run);
    assert.equal(calls.at(-1).path,"/v1/dialogue/"+action.slice(9));
  }
  const closed=gateway(()=>assert.fail("unexpected upstream"),{VETO_AI_PUBLIC_DIALOGUE_ENABLED:"false"});
  assert.equal((await closed.GET({request:request("visitor",null,access)})).status,403);
  const publicOnly=gateway(()=>assert.fail("unexpected upstream"),{VETO_AI_PUBLIC_DIALOGUE_ENABLED:"true",VETO_SYNAPSE_OPERATOR_ENABLED:"false"});
  assert.deepEqual(await (await publicOnly.GET({request:request("operator",null,access)})).json(),{code:"AUTHORIZED",scope:"dialogue"});
  assert.equal((await publicOnly.GET({request:request("operator",null,"/api/veto-synapse?view=model_lab")})).status,403);
});

test("CORE-07B two public actor identities remain distinct for identical conversation IDs",async()=>{
  const calls=[];
  const route=gateway((url,init)=>{
    calls.push({path:url.pathname,actor:init.headers["X-Veto-Actor"],body:JSON.parse(init.body)});
    return Response.json({fixture:true});
  },{VETO_AI_PUBLIC_DIALOGUE_ENABLED:"true",VETO_PCC_AI_CONTEXT_ENABLED:"true"});
  for(const auth of ["visitor","visitorB"]){
    assert.equal((await route.POST({request:request(auth,{action:"pcc_decision_context",payload:{}})})).status,403);
    for(const action of ["dialogue_read","dialogue_delete"]){
      assert.equal((await route.POST({request:request(auth,{action,payload:{conversation_id:owner}})})).status,200);
    }
  }
  assert.deepEqual(calls.map(c=>c.actor),[run,run,"33333333-3333-4333-8333-333333333333","33333333-3333-4333-8333-333333333333"]);
  assert.deepEqual(calls.map(c=>c.path),["/v1/dialogue/read","/v1/dialogue/delete","/v1/dialogue/read","/v1/dialogue/delete"]);
  assert.ok(calls.every(c=>c.body.conversation_id===owner));
});

test("CORE-07B upstream failure does not fabricate financial evidence",async()=>{
  const route=gateway(()=>Response.json({fixture:true},{status:500}),{VETO_AI_PUBLIC_DIALOGUE_ENABLED:"true"});
  const r=await route.POST({request:request("visitor",{action:"contextual_ask",payload:{symbol:"BTCUSDT",locale:"en",question:"market",external_planner:false}})});
  assert.equal(r.status,503);
  assert.deepEqual(await r.json(),{code:"RESEARCH_UNAVAILABLE"});
  assert.match(r.headers.get("cache-control"),/no-store/);
});

// QRE-010: production admission must not promise usable dialogue on an invalid gateway.
test("dialogue access fails closed for invalid private origin configuration",async()=>{
  for(const endpoint of ["not a URL","https://example.com","http://veto-intelligence-private-api.internal/path","http://user:secret@veto-intelligence-private-api.internal","http://veto-intelligence-private-api.internal?extra=1"]){
    const route=gateway(()=>assert.fail("unexpected upstream"),{VETO_AI_PUBLIC_DIALOGUE_ENABLED:"true",VETO_RESEARCH_PRIVATE_ORIGIN:endpoint});
    const r=await route.GET({request:request("visitor",null,"/api/veto-synapse?access=1")});
    assert.equal(r.status,503);assert.deepEqual(await r.json(),{code:"INVALID_RESEARCH_ORIGIN"});
    assert.match(r.headers.get("cache-control"),/no-store/);
  }
});
test("mobile preview keeps an operator on public dialogue and actor-scopes two users",async()=>{
 const origin="https://veto-mobile-pwa-preview.onrender.com",calls=[];
 const env={VETO_MOBILE_PREVIEW_CORS_ENABLED:"true",VETO_AI_PUBLIC_DIALOGUE_ENABLED:"true"};
 const route=gateway((url,init)=>{calls.push([url.pathname,init.headers["X-Veto-Actor"]]);return Response.json({fixture:true})},env);
 const mobile=(auth,body,path="/api/veto-synapse")=>{const r=request(auth,body,path);r.headers.set("Origin",origin);return r;};
 const access="/api/veto-synapse?access=1";
 const pre=await route.OPTIONS({request:new Request("https://fixture.invalid/api/veto-synapse",{method:"OPTIONS",headers:{Origin:origin,"Access-Control-Request-Method":"POST","Access-Control-Request-Headers":"authorization,content-type"}})});
 assert.equal(pre.status,204);assert.equal(pre.headers.get("access-control-allow-origin"),origin);
 for(const actor of ["operator","visitor","visitorB"]){
  const r=await route.GET({request:mobile(actor,null,access)});assert.equal(r.status,200);assert.deepEqual(await r.json(),{code:"AUTHORIZED",scope:"dialogue"});
  assert.equal(r.headers.get("access-control-allow-origin"),origin);assert.equal(r.headers.get("access-control-allow-credentials"),null);
  assert.equal((await route.POST({request:mobile(actor,{action:"sentinel_create",payload:{symbol:"BTCUSDT"}})})).status,403);
  assert.equal((await route.POST({request:mobile(actor,{action:"dialogue_read",payload:{conversation_id:owner}})})).status,200);
 }
 assert.deepEqual(calls,[["/v1/dialogue/read",owner],["/v1/dialogue/read",run],["/v1/dialogue/read","33333333-3333-4333-8333-333333333333"]]);
 assert.equal((await route.GET({request:mobile(null,null,access)})).status,403);
 const disabled=gateway(()=>assert.fail("unexpected upstream"),{...env,VETO_MOBILE_PREVIEW_CORS_ENABLED:"false"});
 assert.equal((await disabled.GET({request:mobile("visitor",null,access)})).status,403);
});

test("financial planning is opt-in, verified-account scoped, and never contacts an upstream",async()=>{
 const noFetch=()=>assert.fail("unexpected upstream request");
 const body={action:"financial_plan",payload:{task:"MARKET_OVERVIEW",symbols:["AAPL","EURUSD"]}};
 const disabled=gateway(noFetch,{VETO_AI_PUBLIC_DIALOGUE_ENABLED:"true"});
 assert.equal((await disabled.POST({request:request("visitor",body)})).status,404);
 const enabled=gateway(noFetch,{VETO_AI_PUBLIC_DIALOGUE_ENABLED:"true",VETO_AI_FINANCIAL_PLAN_ENABLED:"true"});
 assert.equal((await enabled.POST({request:request(null,body)})).status,401);
 const response=await enabled.POST({request:request("visitor",body)});
 assert.equal(response.status,200);const plan=await response.json();assert.equal(plan.canInvoke,false);assert.equal(plan.evidenceAvailable,false);
 assert.equal((await enabled.POST({request:request("visitor",{...body,payload:{...body.payload,actor:owner}})})).status,400);
 const operatorOnly=gateway(noFetch,{VETO_AI_FINANCIAL_PLAN_ENABLED:"true"});
 assert.equal((await operatorOnly.POST({request:request("visitor",body)})).status,403);
});

test("financial research keeps SEC rights and operator-only gates before source acquisition",async()=>{
 const body={action:"financial_research",payload:{task:"EARNINGS",symbols:["AAPL"]}};
 const route=gateway(()=>assert.fail("unexpected upstream"),{VETO_AI_PUBLIC_DIALOGUE_ENABLED:"true",VETO_AI_FINANCIAL_RESEARCH_ENABLED:"true"});
 assert.equal((await route.POST({request:request("visitor",body)})).status,403);
 assert.equal((await route.POST({request:request("operator",body)})).status,404);
 assert.equal((await route.POST({request:request("operator",{...body,payload:{task:"VALUATION",symbols:["AAPL"]}})})).status,400);
});

import "./veto-financial-sec-research.test.mjs";

import "./veto-financial-energy-research.test.mjs";
test("energy research rejects ordinary users and unapproved rights before retrieval",async()=>{
 const route=gateway(()=>assert.fail("unexpected upstream"),{VETO_AI_PUBLIC_DIALOGUE_ENABLED:"true",VETO_AI_FINANCIAL_RESEARCH_ENABLED:"true"});
 const body={action:"financial_research",payload:{task:"COMMODITY_RESEARCH",symbols:["WTI"]}};
 assert.equal((await route.POST({request:request("visitor",body)})).status,403);
 assert.equal((await route.POST({request:request("operator",body)})).status,404);
 assert.equal((await route.POST({request:request("operator",{...body,payload:{task:"COMMODITY_RESEARCH",symbols:["XAU"]}})})).status,400);
});

import "./veto-financial-rate-research.test.mjs";
test("FX and Treasury reject public access, missing rights and incorrect scope",async()=>{
 const route=gateway(()=>assert.fail("unexpected upstream"),{VETO_AI_PUBLIC_DIALOGUE_ENABLED:"true",VETO_AI_FINANCIAL_RESEARCH_ENABLED:"true"});
 for(const payload of [{task:"FX_RESEARCH",symbols:["EURUSD"]},{task:"TREASURY_CURVE",symbols:[]}]){
  const body={action:"financial_research",payload};
  assert.equal((await route.POST({request:request("visitor",body)})).status,403);
  assert.equal((await route.POST({request:request("operator",body)})).status,404);
 }
 assert.equal((await route.POST({request:request("operator",{action:"financial_research",payload:{task:"TREASURY_CURVE",symbols:["AAPL"]}})})).status,400);
});

import "./veto-financial-answer.test.mjs";
test("unified answer keeps operator, feature and rights boundaries",async()=>{
 const body={action:"financial_answer",payload:{task:"EARNINGS",symbols:["AAPL"]}};
 const noFetch=()=>assert.fail("unexpected upstream");
 const enabled={VETO_AI_PUBLIC_DIALOGUE_ENABLED:"true",VETO_AI_FINANCIAL_RESEARCH_ENABLED:"true",VETO_AI_FINANCIAL_ANSWER_ENABLED:"true"};
 assert.equal((await gateway(noFetch,enabled).POST({request:request("visitor",body)})).status,403);
 assert.equal((await gateway(noFetch,{...enabled,VETO_AI_FINANCIAL_ANSWER_ENABLED:"false"}).POST({request:request("operator",body)})).status,404);
 assert.equal((await gateway(noFetch,enabled).POST({request:request("operator",body)})).status,404);
});

import "./veto-financial-composition.test.mjs";

import "./veto-financial-dispatch.test.mjs";
test("batch gate validates every scope and right before source access; no public grants",async()=>{
 const body={action:"financial_composition",payload:{requests:[{task:"FX_RESEARCH",symbols:["EURUSD"]},{task:"TREASURY_CURVE",symbols:[]}]}};
 const env={VETO_AI_PUBLIC_DIALOGUE_ENABLED:"true",VETO_AI_FINANCIAL_RESEARCH_ENABLED:"true",VETO_AI_FINANCIAL_ANSWER_ENABLED:"true",VETO_AI_FINANCIAL_COMPOSITION_ENABLED:"true"};
 const noFetch=()=>assert.fail("unexpected upstream");
 assert.equal((await gateway(noFetch,env).POST({request:request("visitor",body)})).status,403);
 assert.equal((await gateway(noFetch,{...env,VETO_AI_FINANCIAL_COMPOSITION_ENABLED:"false"}).POST({request:request("operator",body)})).status,404);
 assert.equal((await gateway(noFetch,env).POST({request:request("operator",body)})).status,404);
 assert.equal((await gateway(noFetch,env).POST({request:request("operator",{...body,payload:{requests:[body.payload.requests[0],body.payload.requests[0]]}})})).status,400);
 const now=Date.now(),rights=(scope)=>JSON.stringify({version:"v3-rights-review-v1",scope,purpose:"OPERATOR_CURRENT_RESEARCH",reviewId:"fixture-"+scope,expiresMs:now+60000});
 const fxEnv={...env,VETO_AI_V3_FX_CONTEXT_ENABLED:"true",VETO_AI_V3_FX_METADATA_APPROVED:"true",VETO_AI_V3_FX_RIGHTS_REVIEW:rights("ECB_REFERENCE")};
 assert.equal((await gateway(noFetch,fxEnv).POST({request:request("operator",body)})).status,404);
 const full={...fxEnv,VETO_AI_V3_TREASURY_CONTEXT_ENABLED:"true",VETO_AI_V3_TREASURY_METADATA_APPROVED:"true",VETO_AI_V3_TREASURY_RIGHTS_REVIEW:rights("US_TREASURY_PAR")};
 const calls=[];
 const route=gateway(noFetch,full,async scope=>{
  calls.push(scope.task);
  if(scope.task==="TREASURY_CURVE")return null;
  return {version:"financial-fx-reference-v1",task:"FX_RESEARCH",symbol:"EURUSD",instrumentId:scope.instrumentId,source:"ECB_REFERENCE",captureMs:now,receiptId:"a".repeat(64),archiveState:"NOT_PERSISTED",receiptBasis:"NORMALIZED_CAPTURE",priceBasis:"ECB_DAILY_REFERENCE",date:new Date(now-86400000).toISOString().slice(0,10),baseCurrency:"EUR",quoteCurrency:"USD",rate:1.2,changePct:1,return20Pct:null,authorizesTrade:false};
 });
 const response=await route.POST({request:request("operator",body)});
 assert.equal(response.status,200);const result=await response.json();
 assert.equal(result.version,"financial-composition-v1");assert.equal(result.state,"PARTIAL");assert.equal(result.sections.length,1);assert.equal(result.unavailable[0].task,"TREASURY_CURVE");assert.deepEqual(calls,["FX_RESEARCH","TREASURY_CURVE"]);
 const {decodeFinancialComposition}=await import("../mobile/src/financial-composition-readout.mjs");
 const requested=[{task:"FX_RESEARCH",symbol:"EURUSD",instrumentId:"fx:otc:EUR-USD"},{task:"TREASURY_CURVE",symbol:null,instrumentId:null}];
 assert.deepEqual(decodeFinancialComposition(result,requested,Date.now()),result,"actual gateway response must satisfy Mobile decoder");
 assert.equal(decodeFinancialComposition({...result,synchronized:true},requested,Date.now()),null);
});

test("server context review fails closed and uses actor-scoped existing chart worker",async()=>{
 const now=Date.now(),anchor=Math.floor(now/3600000)*3600000;
 const scope={version:"chart-intelligence-v1",request_id:"12345678-1234-4123-8123-123456789abc",venue:"hyperliquid",market_type:"perp",instrument:"BTC",base:"BTC",quote:"USD",timeframe:"1h",anchor_close_ms:anchor,replay:false,intent:"REFERENCE"};
 const payload={...scope,consent_to_reference:true},body={action:"chart_context_review",payload};
 let calls=0;
 const transport=(url,init)=>{
  calls++;assert.equal(url.href,host+"/v1/chart-intelligence");assert.equal(init.headers["X-Veto-Actor"],owner);
  assert.deepEqual(JSON.parse(init.body),scope);
  const {request_id,version,replay,...requested_scope}=scope;
  return Response.json({version,request_id,status:"REFERENCE_ONLY",as_of_ms:Date.now(),decision:"WAIT",grants_execution_authority:false,can_create_watch:false,can_overlay:false,requested_scope,
   evidence:{scope:{instrument:"BTCUSDT",venue:"binance_us",market_type:"spot",timeframe:"1h",quote:"USDT"},id:"a".repeat(64),artifact_id:"b".repeat(64),observed_ms:anchor,available_ms:anchor},
   reference:{alignment:"ALIGNED",return_1h_pct:1,return_24h_pct:2},unrequested_private:"discard"});
 };
 const off=gateway(transport);
 assert.equal((await off.POST({request:request("operator",body)})).status,404);
 const on=gateway(transport,{VETO_AI_CHART_CONTEXT_REVIEW_ENABLED:"true",VETO_AI_PUBLIC_DIALOGUE_ENABLED:"true"});
 assert.equal((await on.POST({request:request(null,body)})).status,401);
 assert.equal((await on.POST({request:request("visitor",body)})).status,403);
 for(const change of [{consent_to_reference:false},{replay:true},{instrument:"ETH"},{anchor_close_ms:now+100000},{portfolio:[]},{actor:"forged"}]){
  assert.equal((await on.POST({request:request("operator",{...body,payload:{...payload,...change}})})).status,400);
 }
 assert.equal(calls,0);
 const result=await on.POST({request:request("operator",body)});
 assert.equal(result.status,200);
 const out=await result.json();
 assert.equal(calls,1);assert.equal(out.server_review.status,"PARTIAL");assert.equal(out.server_review.officialEyeCount,null);
 assert.equal(out.unrequested_private,undefined);assert.ok(parseServerContextReview(out.server_review));
 assert.equal(out.server_review.authorizesTrade,false);
});

test("UHI native gateway is opt-in and rejects client authority fields for both roles",async()=>{
 const payload={question:"analyze BTCUSDT",intent:"auto",symbol:"BTCUSDT",locale:"en",conversation_id:run,request_id:owner,consent_to_store:true};
 const input={action:"unified_turn",payload};
 const disabled=gateway(()=>assert.fail("disabled upstream"),{VETO_AI_PUBLIC_DIALOGUE_ENABLED:"true"});
 assert.equal((await disabled.POST({request:request("visitor",input)})).status,404);
 let calls=0;
 const enabled=gateway((url,init)=>{
  assert.equal(url.href,host+"/v1/unified-turn");
  assert.equal(init.headers["X-Veto-Actor"],run);
  assert.deepEqual(JSON.parse(init.body),payload);
  calls++;
  return Response.json({version:"unified-turn-v1",state:"NATIVE_RESPONSE"});
 },{VETO_AI_PUBLIC_DIALOGUE_ENABLED:"true",VETO_UHI_NATIVE_GATEWAY_ENABLED:"true"});
 assert.equal((await enabled.POST({request:request(null,input)})).status,401);
 for(const who of ["visitor","operator"]){
  for(const invalid of [{...payload,actor:owner},{...payload,provider:"vendor"},{...payload,consent_to_store:false}]){
   assert.equal((await enabled.POST({request:request(who,{action:"unified_turn",payload:invalid})})).status,400);
  }
 }
 assert.equal((await enabled.POST({request:request("visitor",input)})).status,200);
 assert.equal(calls,1);
});

test("UHI wallet action is gated and actor-scoped without research forwarding",async()=>{
 const body={action:"uhi_wallet",payload:{}};
 const disabled=gateway(()=>assert.fail("unexpected upstream"),{VETO_AI_PUBLIC_DIALOGUE_ENABLED:"true"});
 assert.equal((await disabled.POST({request:request("visitor",body)})).status,404);
 const enabled=gateway(()=>assert.fail("unexpected upstream"),{VETO_AI_PUBLIC_DIALOGUE_ENABLED:"true",VETO_UHI_WALLET_READ_ENABLED:"true"});
 assert.equal((await enabled.POST({request:request(null,body)})).status,401);
 assert.equal((await enabled.POST({request:request("visitor",{...body,actor:owner})})).status,400);
 assert.equal((await enabled.POST({request:request("visitor",{action:"uhi_wallet",payload:{actor:owner}})})).status,400);
 const response=await enabled.POST({request:request("visitor",body)});
 assert.equal(response.status,200);
 assert.equal((await response.json()).state,"NOT_INITIALIZED");
});

test("Groq pilot requires operator, server flag and explicit single-turn consent",async()=>{
 const payload={question:"Explain metaphors",locale:"en",consent_to_external:true};
 const body={action:"groq_dialogue",payload};
 const send=async (url,options)=>{assert.equal(new URL(url).pathname,"/v1/groq-dialogue");assert.deepEqual(JSON.parse(options.body),payload);return Response.json({state:"DIALOGUE"});};
 const reject=()=>assert.fail("unexpected external route");
 assert.equal((await gateway(reject).POST({request:request("operator",body)})).status,403);
 const flags={VETO_GROQ_GATEWAY_ENABLED:"true",VETO_AI_PUBLIC_DIALOGUE_ENABLED:"true"};
 assert.equal((await gateway(reject,flags).POST({request:request("visitor",body)})).status,403);
 assert.equal((await gateway(reject,flags).POST({request:request("operator",{...body,payload:{...payload,consent_to_external:false}})})).status,400);
 assert.equal((await gateway(reject,flags).POST({request:request("operator",{...body,payload:{...payload,symbol:"BTCUSDT"}})})).status,400);
 assert.equal((await gateway(send,flags).POST({request:request("operator",body)})).status,200);
});

test("VETO Personality voice uses the shared local-only engine and explicit consent",()=>{
 const source=readFileSync(new URL("../src/components/ai/veto-groq-dialogue.tsx",import.meta.url),"utf8");
 assert.ok(source.includes('from "../../../mobile/src/device-voice.mjs"'));
 assert.ok(source.includes("controller.stop(false)"));
 assert.ok(source.includes("setConsent(false);return true"));
 assert.ok(source.includes("next.length>1000"));
 assert.ok(source.includes('document.visibilityState!=="hidden"'));
 assert.ok(source.includes("epoch.current===scope&&voiceAllowed()"));
 assert.ok(!source.includes("MediaRecorder")&&!source.includes("dangerouslySetInnerHTML"));
});

test("mobile owner receives consumer scope, never operator tools; provider assertion is server owned",async()=>{
 const env={VETO_MOBILE_PREVIEW_CORS_ENABLED:"true",VETO_MOBILE_OWNER_DIALOGUE_ENABLED:"true",VETO_GROQ_GATEWAY_ENABLED:"true"};
 const calls=[];const g=gateway((url,init)=>{calls.push({path:url.pathname,headers:init.headers});return Response.json({state:"DIALOGUE"})},env);
 const mobile=(auth,body,path="/api/veto-synapse")=>{const r=request(auth,body,path);r.headers.set("Origin","https://veto-mobile-pwa-preview.onrender.com");r.headers.set("X-Veto-Owner-Dialogue","foreign");return r};
 const access="/api/veto-synapse?access=1";
 assert.deepEqual(await (await g.GET({request:mobile("operator",null,access)})).json(),{code:"AUTHORIZED",scope:"dialogue"});
 assert.equal((await g.GET({request:mobile("visitor",null,access)})).status,403);
 assert.equal((await g.POST({request:mobile("operator",{action:"sentinel_create",payload:{}})})).status,403);
 assert.equal((await g.POST({request:mobile("operator",{action:"groq_dialogue",payload:{question:"Hello",locale:"en",consent_to_external:true}})})).status,200);
 assert.equal(calls.length,1);assert.equal(calls[0].headers["X-Veto-Owner-Dialogue"],owner);
});

test("general Web dialogue retains bounded local transcript and sends only the current consented question",()=>{
 const source=readFileSync(new URL("../src/components/ai/veto-groq-dialogue.tsx",import.meta.url),"utf8");
 assert.ok(source.includes("setTurns(old=>[...old.slice(-19),{id,question:submitted,receipt:result}])"));
 assert.ok(source.includes("setTurns([]);sequence.current=0"));
 assert.ok(source.includes("turns.slice(0,-1).map"));
 assert.ok(source.includes("lastTurn.question"));
 assert.ok(source.includes('payload:{question:submitted,locale:ru?"ru":"en",consent_to_external:true}'));
 assert.ok(!source.includes("setAnswer(null)"));
});
