#!/usr/bin/env node
/**
 * Live read-only smoke test for the already-deployed VETO public MCP server.
 * No auth, exchange keys, trade execution, external dependencies, or accounts.
 *
 * node scripts/veto-mcp-smoke.mjs https://veto-decision-command.vercel.app/mcp
 */
const EXPECTED_URL="https://veto-decision-command.vercel.app/mcp";
const URL_INPUT=process.argv[2]??EXPECTED_URL;
if(URL_INPUT!==EXPECTED_URL){
 console.error("Refusing unapproved MCP URL. Expected:",EXPECTED_URL);
 process.exit(2);
}
const expectedTools=[
 "veto_public_briefings","veto_historical_data_archive","veto_supported_crypto_assets",
 "veto_public_market_state_health","veto_public_model_readout",
 "veto_trade_risk_preview","veto_risk_budget_preview","veto_portfolio_risk_preview",
 "veto_scenario_stress_preview","veto_trade_journal_preview","veto_perpetual_risk_preview"
];
const result={url:EXPECTED_URL,checkedAt:new Date().toISOString(),
 protocol:false,toolsListed:0,riskMath:false,btcEvidence:"NOT_CHECKED",
 btcAsOf:null,btcReason:null,errors:[]};
let id=0;
async function call(method,params){
 const n=++id;
 const controller=new AbortController();
 const timeout=setTimeout(()=>controller.abort(),9000);
 try{
  const r=await fetch(EXPECTED_URL,{
    method:"POST",cache:"no-store",redirect:"error",
    headers:{"Content-Type":"application/json","Accept":"application/json, text/event-stream"},
    body:JSON.stringify({jsonrpc:"2.0",id:n,method,...(params?{params}:{})}),signal:controller.signal
  });
  if(!r.ok)throw Error(`HTTP_${r.status}`);
  const text=await r.text();
  if(text.length>90_000)throw Error("OVERSIZED_RESPONSE");
  let envelope;
  try{envelope=JSON.parse(text)}catch{throw Error("INVALID_JSON")}
  if(envelope?.jsonrpc!=="2.0"||envelope.id!==n||envelope.error||!envelope.result)throw Error("INVALID_MCP_ENVELOPE");
  return envelope.result;
 }finally{clearTimeout(timeout)}
}
function object(x){return x!==null&&typeof x==="object"&&!Array.isArray(x)}
function unpack(result){
 if(!Array.isArray(result.content)||!object(result.content[0])||typeof result.content[0].text!=="string")throw Error("INVALID_TOOL_ENVELOPE");
 const json=JSON.parse(result.content[0].text);
 if(!object(json))throw Error("INVALID_TOOL_PACKET");
 return {data:json,isError:result.isError===true};
}
try{
 const init=await call("initialize",{
  protocolVersion:"2025-06-18",capabilities:{},clientInfo:{name:"veto-production-smoke",version:"1.0.0"}
 });
 if(init.serverInfo?.name!=="veto-public-intelligence"||init.protocolVersion!=="2025-06-18")throw Error("INVALID_SERVER_ID");
 result.protocol=true;
 const listing=await call("tools/list");
 if(!Array.isArray(listing.tools))throw Error("NO_TOOLS");
 const byName=new Map(listing.tools.map(t=>[t.name,t]));
 result.toolsListed=byName.size;
 const missing=expectedTools.filter(name=>!byName.has(name));
 if(missing.length)throw Error("MISSING_TOOLS:"+missing.join(","));
 const untrusted=expectedTools.filter(name=>{
  const t=byName.get(name);
  return t.annotations?.readOnlyHint!==true||t.annotations?.destructiveHint!==false;
 });
 if(untrusted.length)throw Error("NON_READONLY_TOOLS:"+untrusted.join(","));
 const risk=unpack(await call("tools/call",{name:"veto_trade_risk_preview",arguments:{
  side:"LONG",entry:100,stop:95,positionUsd:1000
 }}));
 if(risk.isError||risk.data.isLive!==false||risk.data.authorizesTrade!==false||risk.data.estimatedStopLossUsd!==50)
  throw Error("RISK_SAMPLE_MISMATCH");
 result.riskMath=true;
 const evidence=unpack(await call("tools/call",{name:"veto_public_model_readout",arguments:{symbol:"BTC"}}));
 const p=evidence.data;
 if(p.authorizesTrade!==false||p.liveExchangeQuoteVerified!==false||p.verifiedLiveTradeDecisionAvailable!==false)
  throw Error("READOUT_AUTHORITY_FLAGS_INVALID");
 if(p.kind!=="VETO_PUBLIC_READOUT_V1"||p.requestedSymbol!=="BTC")
  throw Error("READOUT_IDENTITY_MISMATCH");
 result.btcAsOf=typeof p.checkedAt==="string"&&Number.isFinite(Date.parse(p.checkedAt))?p.checkedAt:null;
 result.btcReason=typeof p.reason==="string"?p.reason:null;
 const recent=result.btcAsOf!==null && Math.abs(Date.now()-Date.parse(result.btcAsOf))<30_000;
 if(evidence.isError||p.sourceVerified!==true||!recent){
  result.btcEvidence="UNVERIFIED_OR_UNAVAILABLE";
 }else{
  result.btcEvidence="SOURCE_VERIFIED_AT_REQUEST_TIME";
 }
}catch(e){
 result.errors.push(e instanceof Error?e.message:"UNKNOWN_ERROR");
}
console.log(JSON.stringify(result,null,2));
if(!result.protocol||!result.riskMath||result.toolsListed<11||result.errors.length)process.exitCode=1;
