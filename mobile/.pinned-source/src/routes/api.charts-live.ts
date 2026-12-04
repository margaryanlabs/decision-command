import {createFileRoute} from "@tanstack/react-router";
import {verifyVetoChartsUser} from "@/lib/veto-charts-auth.server";
import {
 connectChartsExchange,connectChartsMainnetReadOnly,listChartsExchanges,pauseChartsExchange,
 previewChartsSpotIntent,submitChartsSpotIntent,reconcileChartsSpotIntent,
 quoteChartsSpot,chartsSpotBalance,revokeChartsExchange,
 limitChartsExchangeAction,chartsTestnetOperatorAccess,
 previewChartsApprovedSpotPilot,executeChartsApprovedSpotPilot,
 enrollChartsSpotAutomation,readChartsSpotAutomation,stopChartsSpotAutomation,previewChartsPerpetual,
 controlChartsBot,readChartsBotRuns,readChartsBotReleases,readChartsFuturesLedger,readChartsFuturesPositionSnapshot,
 connectChartsBinanceFutures,verifyChartsBotTradePermission,
} from "@/lib/veto-charts-live-execution.server";
import type {LiveVenue,LiveMode} from "@/domain/veto-charts-live-policy";

/**
 * VETO Charts SAME-ORIGIN SSR route. Never import into a static SPA bundle.
 * TESTNET first; LIVE requires two independent server-only feature gates,
 * manually approved owner account and atomic DB reservation.
 */
const HEADERS={
 "Cache-Control":"private, no-store, max-age=0",
 "Pragma":"no-cache",
 "Vary":"Authorization, Origin",
 "X-Content-Type-Options":"nosniff",
 "Referrer-Policy":"no-referrer",
};
const reply=(data:object,status:number)=>Response.json(data,{status,headers:HEADERS});
function sameOrigin(request:Request):boolean{
 const origin=request.headers.get("origin");
 if(request.headers.get("sec-fetch-site")==="cross-site")return false;
 const url=new URL(request.url);
 if(url.protocol==="https:"||process.env["NODE_ENV"]!=="production"&&url.hostname==="localhost")
  return !origin||origin===url.origin;
 return url.protocol==="http:"&&process.env["RENDER_SERVICE_ID"]==="srv-dbqctpl6e07s73eri20g"&&
  ["vetointelligence.com","veto-charts-live.onrender.com"].includes(url.host)&&
  origin==="https://"+url.host&&request.headers.get("x-forwarded-proto")==="https";
}
async function readSmallBody(request:Request){
 if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))
  return null;
 const reader=request.body?.getReader();if(!reader)return null;
 let length=0;const segments:Uint8Array[]=[];
 try{
  for(;;){
   const {done,value}=await reader.read();
   if(done)break;
   length+=value.length;
   if(length>2200){await reader.cancel();return null;}
   segments.push(value);
  }
  const full=new Uint8Array(length);let index=0;
  for(const x of segments){full.set(x,index);index+=x.length;}
  const decoded:unknown=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(full));
  return decoded&&typeof decoded==="object"&&!Array.isArray(decoded)
   ?decoded as Record<string,unknown>:null;
 }catch{return null;}
}
async function ownerId(request:Request){
 try{
  const owner=await verifyVetoChartsUser(request);
  return {id:owner?.id??null,unavailable:false};
 }catch{return {id:null,unavailable:true};}
}
export const Route=createFileRoute("/api/charts-live")({
 server:{handlers:{
  GET:async({request})=>{
   const owner=await ownerId(request);
   if(owner.unavailable)return reply({ok:false,code:"AUTH_UNAVAILABLE"},503);
   if(!owner.id)return reply({ok:false,code:"AUTH_REQUIRED"},401);
   const search=new URL(request.url).searchParams;
   if(search.get("view")==="futures-ledger"){
    const result=await readChartsFuturesLedger(owner.id);
    return reply(result,result.ok?200:503);
   }
   if(search.get("view")==="futures-position"){
    const allowed=await limitChartsExchangeAction(owner.id,"balance");
    if(allowed!=="ALLOW")return reply({ok:false,code:allowed==="RATE_LIMIT"?"RATE_LIMITED":"RATE_LIMIT_UNAVAILABLE"},
     allowed==="RATE_LIMIT"?429:503);
    const result=await readChartsFuturesPositionSnapshot(owner.id,search.get("accountId"),search.get("base"));
    return reply(result,result.ok?200:422);
   }
   if(search.get("view")==="bots"){
    const result=await readChartsBotRuns(owner.id);
    return reply(result,result.ok?200:503);
   }
   if(search.get("view")==="bot-releases"){
    const result=await readChartsBotReleases(owner.id,search.get("accountId"),search.get("market"));
    return reply(result,result.ok?200:503);
   }
   if(search.get("view")==="automation"){
    const result=await readChartsSpotAutomation(owner.id);
    return reply(result,result.ok?200:503);
   }
   const result=await listChartsExchanges(owner.id);
   return reply(result,result.ok?200:503);
  },
  POST:async({request})=>{
   if(!sameOrigin(request))return reply({ok:false,code:"BAD_ORIGIN"},403);
   const owner=await ownerId(request);
   if(owner.unavailable)return reply({ok:false,code:"AUTH_UNAVAILABLE"},503);
   if(!owner.id)return reply({ok:false,code:"AUTH_REQUIRED"},401);
   const body=await readSmallBody(request);
   if(!body)return reply({ok:false,code:"INVALID_REQUEST"},400);
   const action=body["action"];
   // Persistent owner-scoped throttles are REQUIRED for every action that
   // validates a key, fetches quotes or interacts with exchange orders.
   // Pause and revoke remain available even if limits are exhausted.
   const throttleAction=typeof action==="string"&&
    ["connect-mainnet-readonly","enroll-spot-automation","connect-binance-futures-trade","verify-bot-trade-permission"].includes(action)?"connect":
    action==="preview-perpetual"?"quote":action==="preview-mainnet-pilot"?"preview":action==="execute-mainnet-pilot"?"submit":action;
   if(typeof throttleAction==="string"&&
      ["connect","quote","balance","preview","submit","reconcile"].includes(throttleAction)){
    const allowed=await limitChartsExchangeAction(owner.id,throttleAction);
    if(allowed!=="ALLOW")return reply({ok:false,
     code:allowed==="RATE_LIMIT"?"RATE_LIMITED":"RATE_LIMIT_UNAVAILABLE"},
     allowed==="RATE_LIMIT"?429:503);
   }
   if(typeof action==="string"&&["bot-configure","bot-start","bot-pause","bot-stop","bot-emergency","bot-reset-emergency"].includes(action)){
    const result=await controlChartsBot(owner.id,action.slice(4),body);
    return reply(result,result.ok?200:result.code==="BOT_STORAGE_UNAVAILABLE"?503:409);
   }
   if(action==="verify-bot-trade-permission"){
    const result=await verifyChartsBotTradePermission(owner.id,body["accountId"],body["market"]);
    return reply(result,result.ok?200:422);
   }
   if(action==="connect-mainnet-readonly"){
    const venue=body["venue"],uid=body["accountUid"],key=body["apiKey"],
     secret=body["apiSecret"],passphrase=body["passphrase"];
    if(venue!=="binance"&&venue!=="bybit"&&venue!=="okx")
     return reply({ok:false,code:"MAINNET_VENUE_UNSUPPORTED"},400);
    if(typeof uid!=="string"||!/^[1-9][0-9]{0,19}$/.test(uid)||
       typeof key!=="string"||typeof secret!=="string"||
       !/^[!-~]{8,255}$/.test(key)||!/^[!-~]{8,255}$/.test(secret)||
       (venue==="okx"&&(typeof passphrase!=="string"||!/^[ -~]{4,255}$/.test(passphrase))))
     return reply({ok:false,code:"INVALID_CREDENTIALS"},400);
    const result=await connectChartsMainnetReadOnly(owner.id,venue,uid,{
     apiKey:key,apiSecret:secret,
     ...(venue==="okx"&&typeof passphrase==="string"?{passphrase}:{}),
    });
    const status=result.ok?201:result.code==="MAINNET_CONNECTION_EXISTS"?409:
     ["INVALID_INPUT","READ_ONLY_PERMISSION_REQUIRED","ACCOUNT_ID_MISMATCH"].includes(result.code)?422:503;
    return reply(result,status);
   }
   if(action==="enroll-spot-automation"||action==="connect-binance-futures-trade"){
    const {venue,accountUid,apiKey,apiSecret}=body;
    if(venue!=="binance"||typeof accountUid!=="string"||typeof apiKey!=="string"||
       typeof apiSecret!=="string"||!/^[!-~]{8,255}$/.test(apiKey)||!/^[!-~]{8,255}$/.test(apiSecret))
     return reply({ok:false,code:"INVALID_CREDENTIALS"},400);
    const credentials={
     apiKey,apiSecret,expectedAccountUid:accountUid,
    };
    const result=action==="enroll-spot-automation"
     ?await enrollChartsSpotAutomation(owner.id,credentials,body)
     :await connectChartsBinanceFutures(owner.id,credentials);
    return reply(result,result.ok?201:result.code==="MAINNET_CONNECTION_EXISTS"?409:
     result.code==="AUTOMATION_ENROLLMENT_UNAVAILABLE"?503:422);
   }
   if(action==="connect"){
    if(body["mode"]==="testnet"&&!chartsTestnetOperatorAccess(owner.id))
     return reply({ok:false,code:"TESTNET_OPERATOR_REQUIRED"},403);

    const venue=body["venue"],mode=body["mode"],c=body["credentials"];
    // This execution connection accepts Testnet keys only. Mainnet
    // has a separate read-only action which never enrolls a trading key.
    if(mode!=="testnet")
     return reply({ok:false,code:"LIVE_CONNECTION_REQUIRES_SERVER_AUTHORITY"},403);
    if((venue!=="binance"&&venue!=="bybit"&&venue!=="okx")||
       mode!=="testnet"||
       !c||typeof c!=="object"||Array.isArray(c))
      return reply({ok:false,code:"INVALID_CONNECTION"},400);
    const cred=c as Record<string,unknown>;
    if(typeof cred["apiKey"]!=="string"||typeof cred["apiSecret"]!=="string"||
       cred["apiKey"].length<8||cred["apiSecret"].length<8||
       cred["apiKey"].length>255||cred["apiSecret"].length>255||
       (venue==="okx"&&(typeof cred["passphrase"]!=="string"||
        cred["passphrase"].length<4||cred["passphrase"].length>255)))
      return reply({ok:false,code:"INVALID_CREDENTIALS"},400);
    const credentials={apiKey:cred["apiKey"],apiSecret:cred["apiSecret"],
     ...(typeof cred["passphrase"]==="string"?{passphrase:cred["passphrase"]}:{})};
    const result=await connectChartsExchange({
     ownerId:owner.id,venue:venue as LiveVenue,mode:mode as LiveMode,credentials});
    return reply(result,result.ok?201:503);
   }
   if(action==="preview-perpetual"){
    const result=await previewChartsPerpetual(owner.id,body);
    return reply(result,result.ok?200:result.code==="PERPETUAL_MARKET_UNAVAILABLE"?503:422);
   }
   const accountId=body["accountId"];
   if(typeof accountId!=="string")
    return reply({ok:false,code:"ACCOUNT_REQUIRED"},400);
   if(action==="preview-mainnet-pilot"||action==="execute-mainnet-pilot"){
    const approvalId=body["approvalId"];
    if(typeof approvalId!=="string"||Object.keys(body).some(key=>
     !["action","accountId","approvalId","confirmation"].includes(key)))
     return reply({ok:false,code:"SPOT_PILOT_APPROVAL_REQUIRED"},400);
    if(action==="preview-mainnet-pilot"){
     const result=await previewChartsApprovedSpotPilot(owner.id,accountId,approvalId);
     return reply(result,result.ok?200:409);
    }
    const confirmation=body["confirmation"];
    if(typeof confirmation!=="string")return reply({ok:false,code:"SPOT_PILOT_CONFIRMATION_REQUIRED"},400);
    const result=await executeChartsApprovedSpotPilot(owner.id,accountId,approvalId,confirmation);
    return reply(result,result.ok?200:result.code==="SUBMISSION_UNKNOWN_RECONCILE_FIRST"?202:409);
   }
   if(action==="stop-spot-automation"){
    const result=await stopChartsSpotAutomation(owner.id,accountId);
    return reply(result,result.ok?200:409);
   }
   if(action==="pause"){
    const result=await pauseChartsExchange(owner.id,accountId);
    return reply(result,result.ok?200:403);
   }
   if(action==="revoke"){
    const result=await revokeChartsExchange(owner.id,accountId);
    return reply(result,result.ok?200:409);
   }
   if((action==="quote"||action==="balance")&&!chartsTestnetOperatorAccess(owner.id))
    return reply({ok:false,code:"TESTNET_OPERATOR_REQUIRED"},403);
   if(action==="quote"){
    const result=await quoteChartsSpot(owner.id,accountId,body["symbol"],body["side"]);
    return reply(result,result.ok?200:503);
   }
   if(action==="balance"){
    const result=await chartsSpotBalance(owner.id,accountId,body["symbol"]);
    return reply(result,result.ok?200:503);
   }
   if(action==="preview"||action==="submit"){
    if(!body["intent"])
     return reply({ok:false,code:"INTENT_REQUIRED"},400);
    // Public user sessions can NEVER authorize real-money execution.
    // The separate bot-team's future server-authoritative decision path must
    // issue signed, risk-approved instructions; a browser UUID is not proof.
    const intent=body["intent"];
    if(!intent||typeof intent!=="object"||Array.isArray(intent)||
       (intent as Record<string,unknown>)["mode"]!=="testnet")
     return reply({ok:false,code:"LIVE_EXECUTION_REQUIRES_SERVER_AUTHORITY"},403);
    if(!chartsTestnetOperatorAccess(owner.id))return reply({ok:false,code:"TESTNET_OPERATOR_REQUIRED"},403);
    const result=action==="preview"?
     await previewChartsSpotIntent(owner.id,accountId,body["intent"]):
     await submitChartsSpotIntent(owner.id,accountId,body["intent"]);
    return reply(result,result.ok?200:
      result.code==="SUBMISSION_UNKNOWN_RECONCILE_FIRST"?202:409);
   }
   if(action==="reconcile"){
    const id=body["clientOrderId"];
    if(typeof id!=="string")return reply({ok:false,code:"ORDER_ID_REQUIRED"},400);
    const result=await reconcileChartsSpotIntent(owner.id,id);
    return reply(result,result.ok?200:503);
   }
   return reply({ok:false,code:"ACTION_NOT_ALLOWED"},400);
  },
 }},
});
