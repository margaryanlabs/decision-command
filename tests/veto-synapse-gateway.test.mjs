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
  const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  const exports={};
  new Function("exports","require","process","fetch",compiled.outputText)(
    exports,key=>{
      assert.ok(Object.hasOwn(imports,key),key);
      return imports[key];
    },{env},transport);
  return exports;
}

function gateway(transport,extra={}){
  const auth={verifyVetoChartsUser:async request=>{
    if(request.headers.get("authorization")==="Bearer operator")return {id:owner};
    if(request.headers.get("authorization")==="Bearer visitor")return {id:run};
    return null;
  }};
  const {Route}=load("src/routes/api.veto-synapse.ts",{
    "@tanstack/react-router":{createFileRoute:()=>options=>options},
    "@/lib/veto-charts-auth.server":auth,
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
