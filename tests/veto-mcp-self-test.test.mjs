import test from "node:test";
import assert from "node:assert/strict";
import {handleVetoPublicMcpRpc} from "../src/domain/veto-public-mcp.ts";
import {runVetoPublicMcpSelfTest,assessVetoPipelineMcpPacket} from "../src/domain/veto-mcp-self-test.ts";

const ASSETS=["BTC","ETH","SOL","BNB","XRP","DOGE","AVAX","LINK","SUI","AAVE"];
function packetAt(now,blocked="LINK"){
  const assets=ASSETS.map(symbol=>{
    const diagnosis=symbol===blocked?"SCORING_NOT_CURRENT":"CURRENT";
    return {symbol,diagnosis,authorizesTrade:false,
      stages:Object.fromEntries(["orderbook","features","market","decision"].map(stage=>
        [stage,{status:symbol===blocked&&stage==="features"?"DEGRADED":"LIVE",
          observedAt:new Date(now-1000).toISOString(),evidenceAgeMs:1000,projectionAgeMs:500}]))};
  });
  return {kind:"VETO_PUBLIC_PIPELINE_HEALTH_V1",
    source:"PUBLIC_VETO_DATA_HEALTH_LATEST",checkedAt:new Date(now-1000).toISOString(),
    status:blocked?"PARTIAL":"CURRENT",inspectedAssets:10,currentAssets:blocked?9:10,assets,
    authorizesTrade:false,liveExchangeQuoteVerified:false};
}

function mockFetch({health="PARTIAL",modify}={}) {
  const calls=[];
  const f=async(path,init)=>{
    calls.push({path,init});
    assert.equal(path,"/mcp");
    assert.equal(init.method,"POST");
    assert.equal(init.credentials,"omit");
    assert.equal(init.cache,"no-store");
    assert.match(init.headers.Accept,/application\/json/);
    const body=JSON.parse(init.body);
    assert.ok(["initialize","tools/list","tools/call"].includes(body.method));
    assert.doesNotMatch(init.body,/apikey|api_key|private_key|access_token|password|secret/i);
    const now=Date.now();
    const iso=ms=>new Date(now+ms).toISOString();
    const load=async target=>{
      if(target==="readout"){
        if(health==="UNAVAILABLE")throw Error("offline");
        return {
          kind:"VETO_PUBLIC_READOUT_V1",requestedSymbol:"BTC",checkedAt:iso(-2000),
          source:"VETO_PUBLIC_READ_MODELS",
          sourceVerified:true,liveExchangeQuoteVerified:false,
          verifiedLiveTradeDecisionAvailable:false,authorizesTrade:false,
          heartbeat:{verified:true,observedAt:iso(-2000)},
          marketState:{verified:true,asOf:iso(-2000),label:"OBSERVE",qualityScore:90},
          marketSafety:{verified:true,asOf:iso(-2000),verdict:"CLEAN",safetyScore:80},
          publishedModelAdmissions:[{
            direction:"long",publishedAction:"WAIT",asOf:iso(-2000),expiresAt:iso(7000),
            modelVersion:"research-1",confidenceOfModelPct:53,evidenceCoveragePct:83
          }],
        };
      }
      if(target==="pipeline"){
        if(health==="UNAVAILABLE")throw Error("pipeline backend offline");
        return packetAt(now);
      }
      if(target!=="health")throw Error("Unexpected loader");
      if(health==="UNAVAILABLE")throw Error("offline");
      if(health==="ALL_RECENT")return {heartbeats:[{heartbeat_at:iso(-3000),status:"HEALTHY"}],states:["BTC","ETH","SOL","BNB","XRP","DOGE","AVAX","LINK","SUI","AAVE"].map(symbol=>({symbol,event_ts:iso(-3000),market_state:"WAIT",data_quality_status:"GOOD",data_quality_score:95}))};
      return {
        heartbeats:[{heartbeat_at:iso(-3000),status:"HEALTHY",last_market_event_at:iso(-4000),last_signal_at:iso(-5000)}],
        states:[{
          symbol:"BTC",event_ts:iso(-3000),market_state:"WAIT",
          data_quality_status:"GOOD",data_quality_score:95,
        }],
      };
    };
    let packet=await handleVetoPublicMcpRpc(body,load,now);
    if(modify)packet=modify(packet,body);
    return Response.json(packet);
  };
  return {f,calls};
}

test("user-triggered live protocol check tests actual tools and separate market states",async()=>{
  const {f,calls}=mockFetch();
  const r=await runVetoPublicMcpSelfTest(f);
  assert.equal(r.status,"PASS");
  assert.equal(r.toolCount,12);
  assert.equal(r.protocolOk,true);
  assert.equal(r.riskMathOk,true);
  assert.equal(r.health,"PARTIAL");
  assert.equal(calls.length,6);
  assert.equal(r.pipeline,"PARTIAL");
  assert.equal(r.pipelineCurrentAssets,9);
  assert.equal(r.pipelineTotalAssets,10);
  assert.ok(r.pipelineCheckedAt);
  assert.deepEqual(r.pipelineIssues,[{symbol:"LINK",stage:"SCORING_NOT_CURRENT"}]);
  assert.equal(r.readout,"RECENT");
  assert.ok(r.readoutAsOf);
  assert.ok(r.readoutExpiresAt);
  assert.equal(r.readoutObservationCount,1);
  assert.equal(calls[0].path,"/mcp");
  assert.ok(calls.every(call=>call.init.signal instanceof AbortSignal));
});
test("unavailable market states do not erase independently verified deterministic risk tools",async()=>{
  const {f}=mockFetch({health:"UNAVAILABLE"});
  const r=await runVetoPublicMcpSelfTest(f);
  assert.equal(r.status,"PASS");
  assert.equal(r.riskMathOk,true);
  assert.equal(r.health,"UNAVAILABLE");
  assert.equal(r.readout,"UNAVAILABLE");
  assert.equal(r.pipeline,"UNAVAILABLE");
  assert.equal(r.message,"MCP_READY_SOURCE_UNAVAILABLE");
});
test("missing tool cannot be called ready",async()=>{
  const {f}=mockFetch({modify:(data,req)=>{
    if(req.method==="tools/list"){
      return {...data,result:{tools:data.result.tools.slice(0,11)}};
    }
    return data;
  }});
  const r=await runVetoPublicMcpSelfTest(f);
  assert.equal(r.status,"FAIL");
  assert.equal(r.toolCount,11);
  assert.equal(r.riskMathOk,false);
  assert.equal(r.message,"MCP_EXPECTED_TOOLS_MISSING");
  assert.equal(r.health,"NOT_CHECKED");
});
test("fake risk math cannot be called ready",async()=>{
  const {f}=mockFetch({modify:(data,req)=>{
    if(req.params?.name==="veto_trade_risk_preview"){
      const payload=JSON.parse(data.result.content[0].text);
      payload.estimatedStopLossUsd=0;
      return {...data,result:{...data.result,content:[{type:"text",text:JSON.stringify(payload)}]}};
    }
    return data;
  }});
  const r=await runVetoPublicMcpSelfTest(f);
  assert.equal(r.status,"FAIL");
  assert.equal(r.message,"MCP_SAMPLE_RISK_MISMATCH");
  assert.equal(r.health,"NOT_CHECKED");
});
test("missing VETO server, 405, HTML or malformed JSON fails closed",async()=>{
  for(const response of [
    new Response("MCP server accepts POST only",{status:405}),
    new Response("<html>login</html>",{status:200,headers:{"Content-Type":"text/html"}}),
    new Response('{"jsonrpc":"2.0","id":99,"result":{}}',{status:200}),
  ]){
    const r=await runVetoPublicMcpSelfTest(async()=>response.clone());
    assert.equal(r.status,"FAIL");
    assert.equal(r.health,"NOT_CHECKED");
    assert.equal(r.protocolOk,false);
  }
});

test("ALL_RECENT public market-state health is recognized as CURRENT without trade authorization",async()=>{
  const {f}=mockFetch({health:"ALL_RECENT"});
  const result=await runVetoPublicMcpSelfTest(f);
  assert.equal(result.status,"PASS");
  assert.equal(result.health,"CURRENT");
  assert.equal(result.message,"MCP_READY_SOURCE_CURRENT");
});

test("MCP check separates source snapshot from public readout and suppresses broken model evidence",async()=>{
 const {f}=mockFetch({modify:(data,body)=>{
   if(body.params?.name==="veto_public_model_readout"){
     const packet=JSON.parse(data.result.content[0].text);
     packet.authorizesTrade=true;
     return {...data,result:{...data.result,content:[{type:"text",text:JSON.stringify(packet)}]}};
   }
   return data;
 }});
 const result=await runVetoPublicMcpSelfTest(f);
 assert.equal(result.status,"PASS");
 assert.equal(result.protocolOk,true);
 assert.equal(result.riskMathOk,true);
 assert.equal(result.readout,"UNAVAILABLE");
});

test("MCP health packet rejects future/expired, manipulated counts and fake stage health",()=>{
 const now=Date.now();
 const valid=packetAt(now);
 assert.equal(assessVetoPipelineMcpPacket(valid,now)?.currentAssets,9);
 assert.deepEqual(assessVetoPipelineMcpPacket(valid,now)?.issues,
   [{symbol:"LINK",stage:"SCORING_NOT_CURRENT"}]);
 assert.equal(assessVetoPipelineMcpPacket(packetAt(now,undefined),now)?.currentAssets,9);
 assert.equal(assessVetoPipelineMcpPacket({...valid,checkedAt:new Date(now-17_000).toISOString()},now),null);
 assert.equal(assessVetoPipelineMcpPacket({...valid,checkedAt:new Date(now+2000).toISOString()},now),null);
 assert.equal(assessVetoPipelineMcpPacket({...valid,currentAssets:10,status:"CURRENT"},now),null);
 assert.equal(assessVetoPipelineMcpPacket({...valid,assets:valid.assets.slice(0,9)},now),null);
 assert.equal(assessVetoPipelineMcpPacket({...valid,assets:[valid.assets[0],...valid.assets.slice(0,9)]},now),null);
 const fake={...valid,assets:valid.assets.map(x=>({...x,stages:{...x.stages,
   features:{...x.stages.features,status:"LIVE"}}}))};
 assert.equal(assessVetoPipelineMcpPacket(fake,now),null);
 assert.equal(assessVetoPipelineMcpPacket({...valid,authorizesTrade:true},now),null);
});
test("healthy 10/10 must contain all ten distinct LIVE assets",()=>{
 const now=Date.now();
 const packet=packetAt(now,"");
 assert.equal(packet.status,"CURRENT");
 assert.equal(assessVetoPipelineMcpPacket(packet,now)?.pipeline,"CURRENT");
 assert.deepEqual(assessVetoPipelineMcpPacket(packet,now)?.issues,[]);
});
