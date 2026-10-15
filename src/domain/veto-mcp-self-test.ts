/**
 * VETO public MCP self-test, executed ONLY on explicit user click.
 * The caller tests the deployed /mcp HTTP route with canned, non-personal
 * figures. Passing proves the public endpoint replied, NOT ChatGPT auth,
 * a live trading feed, account access, signal permission or future uptime.
 */
export type VetoSelfTestStatus = "PASS"|"FAIL";
import { assessVetoMcpReadout, type VetoMcpReadoutVerdict } from "./veto-mcp-readout-assessment.ts";
export type VetoSourceHealth = "CURRENT"|"PARTIAL"|"UNAVAILABLE"|"NOT_CHECKED";
export type VetoSelfTestResult = {
  status:VetoSelfTestStatus;
  checkedAt:string;
  toolCount:number|null;
  protocolOk:boolean;
  riskMathOk:boolean;
  health:VetoSourceHealth;
  healthAsOf:string|null;
  readout:VetoMcpReadoutVerdict|"NOT_CHECKED";
  readoutAsOf:string|null;
  readoutExpiresAt:string|null;
  readoutObservationCount:number;
  pipeline:"CURRENT"|"PARTIAL"|"UNAVAILABLE"|"NOT_CHECKED";
  pipelineCurrentAssets:number|null;
  pipelineTotalAssets:number|null;
  message:string;
};
const REQUIRED_TOOLS=[
  "veto_public_briefings",
  "veto_historical_data_archive",
  "veto_supported_crypto_assets",
  "veto_public_market_state_health",
  "veto_public_model_readout",
  "veto_public_pipeline_health",
  "veto_trade_risk_preview",
  "veto_risk_budget_preview",
  "veto_portfolio_risk_preview",
  "veto_scenario_stress_preview",
  "veto_trade_journal_preview",
  "veto_perpetual_risk_preview",
] as const;
type JsonObj = Record<string,unknown>;
const object=(value:unknown):value is JsonObj=>typeof value==="object"&&value!==null&&!Array.isArray(value);
function extractToolPacket(response:JsonObj):{packet:JsonObj;isError:boolean} {
  const result=response["result"];
  if(!object(result)||!Array.isArray(result["content"])||!object(result["content"][0]))throw Error("INVALID_MCP_TOOL_RESPONSE");
  const content=result["content"][0] as JsonObj;
  if(typeof content["text"]!=="string")throw Error("MISSING_MCP_TOOL_TEXT");
  let data:unknown;
  try{data=JSON.parse(content["text"])}catch{throw Error("INVALID_MCP_TOOL_JSON")}
  if(!object(data))throw Error("INVALID_MCP_TOOL_PACKET");
  return {packet:data,isError:result["isError"]===true};
}
export async function runVetoPublicMcpSelfTest(
  request:typeof fetch=fetch,
):Promise<VetoSelfTestResult> {
  const checkedAt=new Date().toISOString();
  const fail=(message:string,protocolOk=false,toolCount:number|null=null):VetoSelfTestResult=>({
    status:"FAIL",checkedAt,toolCount,protocolOk,riskMathOk:false,health:"NOT_CHECKED",healthAsOf:null,readout:"NOT_CHECKED",readoutAsOf:null,readoutExpiresAt:null,readoutObservationCount:0,pipeline:"NOT_CHECKED",pipelineCurrentAssets:null,pipelineTotalAssets:null,message,
  });
  let id=0;
  async function rpc(method:string,params?:JsonObj):Promise<JsonObj> {
    const payload={jsonrpc:"2.0",id:++id,method,...(params===undefined?{}:{params})};
    const response=await request("/mcp",{
      method:"POST",
      headers:{"Content-Type":"application/json","Accept":"application/json, text/event-stream"},
      credentials:"omit",cache:"no-store",
      signal:AbortSignal.timeout(7_000),
      body:JSON.stringify(payload),
    });
    if(!response.ok)throw Error("MCP_HTTP_"+response.status);
    const raw=await response.text();
    if(raw.length>80_000)throw Error("OVERSIZED_MCP_RESPONSE");
    let data:unknown;
    try{data=JSON.parse(raw)}catch{throw Error("NON_JSON_MCP_RESPONSE")}
    if(!object(data)||data["jsonrpc"]!=="2.0"||data["id"]!==id)throw Error("INVALID_MCP_ENVELOPE");
    if(object(data["error"]))throw Error("MCP_RPC_ERROR");
    return data;
  }
  let toolCount:number|null=null;
  let protocolOk=false;
  try {
    const init=await rpc("initialize",{protocolVersion:"2025-06-18",capabilities:{},
      clientInfo:{name:"veto-public-browser-self-check",version:"1.0"}});
    if(!object(init["result"])||!object(init["result"]["serverInfo"])||
      (init["result"]["serverInfo"] as JsonObj)["name"]!=="veto-public-intelligence")
      return fail("MCP_INITIALIZE_FAILED");
    protocolOk=true;
    const listing=await rpc("tools/list");
    const tools=object(listing["result"])?listing["result"]["tools"]:null;
    if(!Array.isArray(tools))return fail("MCP_CATALOG_MISSING",protocolOk);
    const names=new Set(tools.filter(object).map(t=>t["name"]).filter((v):v is string=>typeof v==="string"));
    toolCount=names.size;
    if(!REQUIRED_TOOLS.every(name=>names.has(name)))
      return fail("MCP_EXPECTED_TOOLS_MISSING",protocolOk,toolCount);
    const sample=await rpc("tools/call",{name:"veto_trade_risk_preview",arguments:{
      side:"LONG",entry:100,stop:95,positionUsd:1000,
    }});
    const {packet,isError}=extractToolPacket(sample);
    if(isError||packet["isLive"]!==false||packet["authorizesTrade"]!==false||
      packet["estimatedStopLossUsd"]!==50)
      return fail("MCP_SAMPLE_RISK_MISMATCH",protocolOk,toolCount);
  } catch(error) {
    const code=error instanceof Error?error.message:"MCP_CONNECTION_FAILED";
    const allowed=/^(MCP_HTTP_\d+|MCP_RPC_ERROR|NON_JSON_MCP_RESPONSE|INVALID_MCP_ENVELOPE|INVALID_MCP_TOOL_RESPONSE|MISSING_MCP_TOOL_TEXT|INVALID_MCP_TOOL_JSON|INVALID_MCP_TOOL_PACKET|OVERSIZED_MCP_RESPONSE)$/;
    return fail(allowed.test(code)?code:"MCP_CONNECTION_FAILED",protocolOk,toolCount);
  }
  // Health is purposefully separate: read-model unavailability does not erase
  // confirmed protocol and deterministic risk-tool availability.
  let health:VetoSourceHealth="NOT_CHECKED";
  let healthAsOf:string|null=null;
  try {
    const healthResponse=await rpc("tools/call",{name:"veto_public_market_state_health",arguments:{}});
    const {packet,isError}=extractToolPacket(healthResponse);
    if(typeof packet["checkedAt"]==="string"&&Number.isFinite(Date.parse(packet["checkedAt"])))
      healthAsOf=packet["checkedAt"];
    if(isError||packet["status"]==="UNAVAILABLE")health="UNAVAILABLE";
    else {
      const coverage=object(packet["coverage"])?packet["coverage"]:null;
      health=coverage?.["status"]==="ALL_RECENT"?"CURRENT":
        coverage?.["status"]==="PARTIAL"?"PARTIAL":"UNAVAILABLE";
    }
  } catch {
    health="UNAVAILABLE";
  }
  let readout:VetoSelfTestResult["readout"]="NOT_CHECKED";
  let readoutAsOf:string|null=null;
  let readoutExpiresAt:string|null=null;
  let readoutObservationCount=0;
  try {
    const readoutResponse=await rpc("tools/call",{name:"veto_public_model_readout",arguments:{symbol:"BTC"}});
    const {packet,isError}=extractToolPacket(readoutResponse);
    if(!isError){
      const assessment=assessVetoMcpReadout(packet,Date.now(),"BTC");
      readout=assessment.verdict;
      readoutAsOf=assessment.asOf;
      readoutExpiresAt=assessment.expiresAt;
      readoutObservationCount=assessment.publishedObservationCount;
    }else readout="UNAVAILABLE";
  } catch {
    readout="UNAVAILABLE";
  }
  let pipeline:VetoSelfTestResult["pipeline"]="NOT_CHECKED";
  let pipelineCurrentAssets:number|null=null;
  let pipelineTotalAssets:number|null=null;
  try{
    const response=await rpc("tools/call",{name:"veto_public_pipeline_health",arguments:{}});
    const {packet,isError}=extractToolPacket(response);
    if(isError||packet["kind"]!=="VETO_PUBLIC_PIPELINE_HEALTH_V1"||
       packet["authorizesTrade"]!==false||packet["liveExchangeQuoteVerified"]!==false||
       packet["inspectedAssets"]!==10||!Array.isArray(packet["assets"]))pipeline="UNAVAILABLE";
    else {
      pipeline=packet["status"]==="CURRENT"?"CURRENT":packet["status"]==="PARTIAL"?"PARTIAL":"UNAVAILABLE";
      pipelineCurrentAssets=typeof packet["currentAssets"]==="number"&&Number.isInteger(packet["currentAssets"])&&
        packet["currentAssets"]>=0&&packet["currentAssets"]<=10?packet["currentAssets"]:null;
      pipelineTotalAssets=10;
      if(pipelineCurrentAssets===null)pipeline="UNAVAILABLE";
    }
  }catch{pipeline="UNAVAILABLE";}
  return {
    status:"PASS",checkedAt,toolCount,protocolOk:true,riskMathOk:true,health,healthAsOf,readout,readoutAsOf,readoutExpiresAt,readoutObservationCount,pipeline,pipelineCurrentAssets,pipelineTotalAssets,
    message:health==="CURRENT"?"MCP_READY_SOURCE_CURRENT":
      health==="PARTIAL"?"MCP_READY_SOURCE_PARTIAL":
      health==="UNAVAILABLE"?"MCP_READY_SOURCE_UNAVAILABLE":"MCP_READY_SOURCE_NOT_CHECKED",
  };
}
