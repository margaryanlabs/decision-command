import "@tanstack/react-start/server-only";
import {createCipheriv,createDecipheriv,createHash,createHmac,randomBytes,timingSafeEqual} from "node:crypto";
import {chartsServiceClient,chartsServiceReady} from "./veto-charts-billing.server";
import {vetoChartsOwnerStorageConfig} from "./veto-charts-auth.server";
import {admitSpotLimitOrder,DEFAULT_LIVE_RISK_CAPS,liveTradingHostEnabled,liveSpotAutomationHostEnabled,managedLiveTradingHostEnabled,
 type SpotIntent,type LiveVenue,type LiveMode} from "../domain/veto-charts-live-policy";
import {fetchSpotQuote,fetchSpotVenueRules,fetchSpotAvailableFunds,submitSpotIocLimit,querySpotOrder,verifySpotCredentials,verifyBinanceFuturesCredentials,probeMainnetReadOnlyAccount,submitClaimedBinanceSpotPilot,
 type ExchangeCredentials} from "./veto-charts-spot-venues.server";
import {assessSpotVenueRules} from "../domain/veto-charts-spot-venue-rules";
import {assessSpotAvailableFunds} from "../domain/veto-charts-spot-funds";
import {sameSpotExecutionQuantity} from "../domain/veto-charts-spot-order-state";
import {suggestManualSpotOrder} from "../domain/veto-charts-spot-order-suggestion";
import {isStaleSpotObservation,normalizeSpotIncidentCode,
 spotLedgerObservationError} from "../domain/veto-charts-ledger-observation";
import {mergeExchangeLedgerForDisplay,PENDING_EXCHANGE_STATES} from "../domain/veto-charts-pending-ledger";

type AccountRow={
 id:string;owner_id:string;venue:LiveVenue;mode:LiveMode;status:string;
 encrypted_credentials:string;credential_fingerprint:string;created_at:string;
};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const safeId=(v:unknown):v is string=>typeof v==="string"&&UUID.test(v);
const db=()=>chartsServiceClient();
function available(){
 const ownerConfig=vetoChartsOwnerStorageConfig();
 // Billing and Charts Auth historically supported two Supabase secret env
 // names. Refuse exchange access if they resolve to different credentials.
 // This prevents accidental mixing of identity and service-role boundaries.
 const effectiveSecret=process.env["VETO_CHARTS_SUPABASE_SECRET_KEY"]||
  process.env["VETO_CHARTS_SUPABASE_SERVICE_ROLE_KEY"]||"";
 return chartsServiceReady()&&!!ownerConfig&&
  effectiveSecret.length>=24&&effectiveSecret===ownerConfig.secret&&
  !!vaultKey();
}
/** Internal service check used by the passive reconciliation worker. */
export function chartsExchangeBackendReady(){return available();}
function vaultKey():Buffer|null{
 const raw=process.env["VETO_CHARTS_EXCHANGE_VAULT_KEY_B64"];
 if(!raw||!/^[A-Za-z0-9+/]{43}=$/.test(raw))return null;
 const key=Buffer.from(raw,"base64");
 return key.length===32?key:null;
}
function aad(ownerId:string,venue:LiveVenue,mode:LiveMode){
 return Buffer.from("VETO_CHARTS_SPOT_V1:"+ownerId+":"+venue+":"+mode);
}
/** AES-256-GCM envelope per Charts owner/venue/mode; never sent to browser. */
function encrypt(ownerId:string,venue:LiveVenue,mode:LiveMode,value:ExchangeCredentials){
 const key=vaultKey();if(!key)throw Error("VAULT_UNAVAILABLE");
 const nonce=randomBytes(12),cipher=createCipheriv("aes-256-gcm",key,nonce);
 cipher.setAAD(aad(ownerId,venue,mode));
 const encoded=Buffer.concat([cipher.update(JSON.stringify(value),"utf8"),cipher.final()]);
 return Buffer.concat([Buffer.from([1]),nonce,cipher.getAuthTag(),encoded]).toString("base64");
}
function decrypt(account:AccountRow):ExchangeCredentials{
 const key=vaultKey();if(!key)throw Error("VAULT_UNAVAILABLE");
 const raw=Buffer.from(account.encrypted_credentials,"base64");
 if(raw.length<45||raw[0]!==1)throw Error("VAULT_INVALID_ENVELOPE");
 const cipher=createDecipheriv("aes-256-gcm",key,raw.subarray(1,13));
 cipher.setAAD(aad(account.owner_id,account.venue,account.mode));
 cipher.setAuthTag(raw.subarray(13,29));
 let value:unknown;
 try{value=JSON.parse(Buffer.concat([
  cipher.update(raw.subarray(29)),cipher.final(),
 ]).toString("utf8"));}catch{throw Error("VAULT_DECRYPT_FAILED");}
 if(!value||typeof value!=="object"||Array.isArray(value))
  throw Error("VAULT_INVALID_CREDENTIALS");
 const c=value as ExchangeCredentials;
 if(typeof c.apiKey!=="string"||typeof c.apiSecret!=="string")
  throw Error("VAULT_INVALID_CREDENTIALS");
 return c;
}
export async function limitChartsExchangeAction(ownerId:string,action:string):
 Promise<"ALLOW"|"RATE_LIMIT"|"UNAVAILABLE">{
 if(!safeId(ownerId)||!available())return "UNAVAILABLE";
 if(!["connect","quote","balance","preview","submit","reconcile"].includes(action))
  return "UNAVAILABLE";
 try{
  const {data,error}=await db().rpc("vc_live_rate_limit",{
   p_owner_id:ownerId,p_action:action,
  });
  if(error)return "UNAVAILABLE";
  return data===true?"ALLOW":data===false?"RATE_LIMIT":"UNAVAILABLE";
 }catch{return "UNAVAILABLE";}
}
/** The customer rollout keeps the sandbox in an owner-allowlisted QA tool. */
export function chartsTestnetOperatorAccess(ownerId:string):boolean{
 return safeId(ownerId)&&liveTradingHostEnabled("testnet")&&
  (process.env["VETO_CHARTS_TESTNET_OPERATOR_IDS"]??"").split(",").some(id=>id.trim()===ownerId);
}
export function chartsTradingReady(mode:LiveMode){
 return available()&&liveTradingHostEnabled(mode);
}
export function chartsSpotAutomationReady(){
 return available()&&liveSpotAutomationHostEnabled();
}
function chartsTradeEnrollmentReady(){
 return available()&&(chartsSpotAutomationReady()||process.env["VETO_CHARTS_TRADE_ENROLLMENT_ENABLED"]==="true");
}
type BotMarket="spot"|"futures";
const isBotMarket=(x:unknown):x is BotMarket=>x==="spot"||x==="futures";
function venueIdentity(venue:LiveVenue,uid:string){
 const encoded=process.env["VETO_CHARTS_EXCHANGE_IDENTITY_KEY_B64"]??"";
 if(!/^[A-Za-z0-9+/]{43}=$/.test(encoded))throw Error("BOT_IDENTITY_KEY_UNAVAILABLE");
 return createHmac("sha256",Buffer.from(encoded,"base64")).update(venue+":"+uid).digest("hex");
}

export async function readChartsBotRuns(ownerId:string){
 if(!safeId(ownerId)||!available())return {ok:false,code:"BOT_STORAGE_UNAVAILABLE"} as const;
 const {data,error}=await db().rpc("vc_live_read_bot_runs",{p_owner:ownerId});
 if(error||!Array.isArray(data))return {ok:false,code:"BOT_STORAGE_UNAVAILABLE"} as const;
 return {ok:true,runs:data,hostDispatch:{
  spot:managedLiveTradingHostEnabled("spot"), futures:managedLiveTradingHostEnabled("futures"),
 }} as const;
}
export async function readChartsFuturesLedger(ownerId:string){
 if(!safeId(ownerId)||!available())return {ok:false,code:"BOT_STORAGE_UNAVAILABLE"} as const;
 const {data,error}=await db().rpc("vc_live_read_managed_futures_ledger",{p_owner:ownerId});
 return error||!Array.isArray(data)?{ok:false,code:"BOT_STORAGE_UNAVAILABLE"} as const:
  {ok:true,executions:data} as const;
}
export async function readChartsFuturesPositionSnapshot(ownerId:string,accountId:unknown,base:unknown){
 if(!safeId(ownerId)||!safeId(accountId)||typeof base!=="string"||!["BTC","ETH","SOL"].includes(base))
  return {ok:false,code:"FUTURES_POSITION_REQUEST_INVALID"} as const;
 try{
  const account=await readAccount(ownerId,accountId);
  if(!account||account.mode!=="live"||account.venue!=="binance"||account.status==="REVOKED")
   return {ok:false,code:"FUTURES_ACCOUNT_UNVERIFIED"} as const;
  const {readBinanceFuturesPositionSnapshot}=await import("./veto-binance-futures-fills.server.ts");
  const snapshot=await readBinanceFuturesPositionSnapshot({venue:account.venue,credentials:decrypt(account)},base+"USDT");
  return {ok:true,snapshot} as const;
 }catch{return {ok:false,code:"FUTURES_POSITION_UNAVAILABLE"} as const;}
}
export async function readChartsBotReleases(ownerId:string,accountId:unknown,market:unknown){
 if(!safeId(ownerId)||!safeId(accountId)||!isBotMarket(market)||!available())
  return {ok:false,code:"BOT_STORAGE_UNAVAILABLE"} as const;
 const {data,error}=await db().rpc("vc_live_read_bot_releases",{
  p_owner:ownerId,p_account:accountId,p_market:market,
 });
 return error||!Array.isArray(data)?{ok:false,code:"BOT_STORAGE_UNAVAILABLE"} as const:
  {ok:true,releases:data} as const;
}
export async function controlChartsBot(ownerId:string,operation:string,body:Record<string,unknown>){
 const {accountId,market,revision=operation==="emergency"?0:undefined}=body;
 if(!available())return {ok:false,code:"BOT_STORAGE_UNAVAILABLE"} as const;
 if(!safeId(ownerId)||!safeId(accountId)||!isBotMarket(market)||typeof revision!=="number"||
    !Number.isInteger(revision)||revision<0||revision>=2147483647)
  return {ok:false,code:"INVALID_BOT_REQUEST"} as const;
 if(operation==="start"&&(!managedLiveTradingHostEnabled(market)||body["consent"]!==true||!safeId(body["releaseId"])))
  return {ok:false,code:"BOT_START_NOT_AUTHORIZED"} as const;
 let helixAccess=false;
 if(operation==="start"||body["strategy"]==="HELIX"){
  try {helixAccess=await hasSpotAutomationProductAccess(ownerId,"helix");}
  catch { /* A failed entitlement check cannot grant HELIX access. */ }
 }
 const fields=operation==="configure"?["base","strategy","capital","maxNotional","maxRisk","maxDailyLoss",
  "maxDrawdown","leverage","stopBps","takeProfitBps"]:operation==="start"?["consent","releaseId"]:
  operation==="reset-emergency"?["settlementAcknowledged"]:[];
 const terms=Object.fromEntries(fields.map(field=>[field,body[field]]));
 const {data,error}=await db().rpc("vc_live_control_bot",{
  p_owner:ownerId,p_account:accountId,p_market:market,p_operation:operation,p_revision:revision,
  p_terms:{...terms,helixAccess},
 });
 if(error?.code==="23514"&&error.message==="FUTURES_POSITION_SETTLEMENT_REQUIRED")
  return {ok:false,code:"BOT_SETTLEMENT_REQUIRED"} as const;
 if(error||typeof data?.code!=="string")return {ok:false,code:"BOT_STORAGE_UNAVAILABLE"} as const;
 return data.code==="BOT_SAVED"?{ok:true,run:data.run} as const:{ok:false,code:data.code as string} as const;
}

export async function connectChartsBinanceFutures(ownerId:string,credentials:ExchangeCredentials){
 if(!safeId(ownerId)||!chartsTradeEnrollmentReady())
  return {ok:false,code:"AUTOMATION_ENROLLMENT_UNAVAILABLE"} as const;
 try{
  const uid=credentials.expectedAccountUid;
  if(!uid||!/^[1-9][0-9]{0,19}$/.test(uid)||!await verifyBinanceFuturesCredentials(credentials))
   return {ok:false,code:"MAINNET_TRADE_KEY_NOT_VERIFIED"} as const;
  const {readPerpetualAccountJson}=await import("./veto-charts-perpetual-markets.server.ts");
  const balance=await readPerpetualAccountJson({venue:"binance",credentials},"/fapi/v3/balance",{},fetch);
  if(!Array.isArray(balance)||balance.filter(row=>row?.asset==="USDT"&&
    typeof row.availableBalance==="string"&&/^-?\d+(?:\.\d+)?$/.test(row.availableBalance)).length!==1)
   return {ok:false,code:"FUTURES_ACCOUNT_UNVERIFIED"} as const;
  const {data,error}=await db().rpc("vc_live_store_binance_futures_key",{
   p_owner:ownerId,p_ciphertext:encrypt(ownerId,"binance","live",credentials),
   p_fingerprint:createHash("sha256").update(credentials.apiKey).digest("hex"),
   p_identity:venueIdentity("binance",uid),
  });
  if(error||typeof data?.code!=="string")return {ok:false,code:"AUTOMATION_ENROLLMENT_UNAVAILABLE"} as const;
  if(data.code!=="BOT_TRADE_KEY_VERIFIED"||!safeId(data.accountId))return {ok:false,code:data.code as string} as const;
  return {ok:true,accountId:data.accountId,market:"futures"} as const;
 }catch{return {ok:false,code:"AUTOMATION_ENROLLMENT_UNAVAILABLE"} as const;}
}
export async function verifyChartsBotTradePermission(ownerId:string,accountId:unknown,market:unknown){
 if(!safeId(ownerId)||!safeId(accountId)||!isBotMarket(market)||!chartsTradeEnrollmentReady())
  return {ok:false,code:"BOT_TRADE_PERMISSION_REQUIRED"} as const;
 try{
  const account=await readAccount(ownerId,accountId);
  if(!account||account.venue!=="binance"||account.mode!=="live"||
     !["LIVE_PENDING","LIVE_APPROVED"].includes(account.status))
   return {ok:false,code:"BOT_TRADE_PERMISSION_REQUIRED"} as const;
  const creds=decrypt(account),uid=creds.expectedAccountUid;
  if(!uid||!(market==="spot"?await verifySpotCredentials("binance","live",creds):
      await verifyBinanceFuturesCredentials(creds)))
   return {ok:false,code:"MAINNET_TRADE_KEY_NOT_VERIFIED"} as const;
  const {data,error}=await db().rpc("vc_live_issue_bot_trade_receipt",{
   p_owner:ownerId,p_account:accountId,p_market:market,
   p_expected_fingerprint:account.credential_fingerprint,p_identity:venueIdentity(account.venue,uid),
  });
  return !error&&data===true?{ok:true,market} as const:{ok:false,code:"BOT_TRADE_PERMISSION_REQUIRED"} as const;
 }catch{return {ok:false,code:"BOT_TRADE_PERMISSION_REQUIRED"} as const;}
}
async function hasSpotAutomationProductAccess(ownerId:string,product:unknown){
 if(product==="veto")return true;
 if(product!=="helix")return false;
 const {checkHelixPrivateAccess}=await import("./veto-helix-paid-access.server");
 return await checkHelixPrivateAccess(ownerId)==="GRANTED";
}
export async function enrollChartsSpotAutomation(
 ownerId:string,credentials:ExchangeCredentials,body:Record<string,unknown>,
){
 if(!safeId(ownerId)||!chartsTradeEnrollmentReady())
  return {ok:false,code:"AUTOMATION_ENROLLMENT_UNAVAILABLE"} as const;
 const {consent,product,symbol,maxNotional,dailyNotional}=body;
 if(consent!==true||(product!=="veto"&&product!=="helix")||
    typeof symbol!=="string"||!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol)||
    typeof maxNotional!=="number"||!Number.isInteger(maxNotional)||maxNotional<5||maxNotional>25||
    typeof dailyNotional!=="number"||!Number.isInteger(dailyNotional)||dailyNotional<maxNotional||dailyNotional>100||
    !credentials.expectedAccountUid||!/^[1-9][0-9]{0,19}$/.test(credentials.expectedAccountUid))
  return {ok:false,code:"INVALID_AUTOMATION_TERMS"} as const;
 try{
  if(!await hasSpotAutomationProductAccess(ownerId,product))
   return {ok:false,code:"AUTOMATION_PRODUCT_ACCESS_REQUIRED"} as const;
  if(!await verifySpotCredentials("binance","live",credentials))
   return {ok:false,code:"MAINNET_TRADE_KEY_NOT_VERIFIED"} as const;
  const {data,error}=await db().rpc("vc_live_enroll_binance_spot_automation",{
   p_owner_id:ownerId,p_ciphertext:encrypt(ownerId,"binance","live",credentials),
   p_fingerprint:createHash("sha256").update(credentials.apiKey).digest("hex"),
   p_product:product,p_symbol:symbol,p_max:maxNotional,p_daily:dailyNotional,
  });
  if(error||!data)return {ok:false,code:"AUTOMATION_ENROLLMENT_UNAVAILABLE"} as const;
  if(data.code==="MAINNET_CONNECTION_EXISTS")return {ok:false,code:data.code as "MAINNET_CONNECTION_EXISTS"} as const;
  if(data.code!=="CONSENT_RECORDED"||!safeId(data.accountId)||!safeId(data.mandateId))
   return {ok:false,code:"AUTOMATION_ENROLLMENT_UNAVAILABLE"} as const;
  return {ok:true,authorization:"CONSENT_RECORDED",accountId:data.accountId} as const;
 }catch{return {ok:false,code:"AUTOMATION_ENROLLMENT_UNAVAILABLE"} as const;}
}
export async function stopChartsSpotAutomation(ownerId:string,accountId:string){
 // Stop remains available even when release flags are disabled.
 if(!available()||!safeId(ownerId)||!safeId(accountId))
  return {ok:false,code:"AUTOMATION_STOP_UNAVAILABLE"} as const;
 try{
  const {data,error}=await db().rpc("vc_live_stop_binance_spot_automation",{
   p_owner_id:ownerId,p_account_id:accountId,
  });
  return !error&&data===true?{ok:true} as const:{ok:false,code:"AUTOMATION_STOP_UNAVAILABLE"} as const;
 }catch{return {ok:false,code:"AUTOMATION_STOP_UNAVAILABLE"} as const;}
}
export async function readChartsSpotAutomation(ownerId:string){
 if(!available()||!safeId(ownerId))return {ok:false,code:"AUTOMATION_STATUS_UNAVAILABLE"} as const;
 try{
  const {data,error}=await db().rpc("vc_live_read_binance_spot_automation",{p_owner_id:ownerId});
  return error?{ok:false,code:"AUTOMATION_STATUS_UNAVAILABLE"} as const:
   {ok:true,enrollmentAvailable:chartsTradeEnrollmentReady(),mandate:data??null} as const;
 }catch{return {ok:false,code:"AUTOMATION_STATUS_UNAVAILABLE"} as const;}
}
export async function connectChartsExchange(args:{
 ownerId:string;venue:LiveVenue;mode:LiveMode;credentials:ExchangeCredentials;
}){
 if(!safeId(args.ownerId)||!chartsTradingReady(args.mode))
  return {ok:false,code:"TRADING_DISABLED"} as const;
 // Rotating keys while an order is unresolved can permanently lose the
 // ability to reconcile it. Check before validating or replacing a key.
 const existing=await db().from("vc_live_exchange_accounts")
  .select("id,status,updated_at,credential_fingerprint").eq("owner_id",args.ownerId)
  .eq("venue",args.venue).eq("mode",args.mode).maybeSingle();
 if(existing.error)return {ok:false,code:"VAULT_STORE_UNAVAILABLE"} as const;
 if(existing.data){
  const pending=await db().from("vc_live_order_intents")
   .select("id",{count:"exact",head:true})
   .eq("owner_id",args.ownerId).eq("account_id",existing.data.id)
   .in("state",["RESERVED","DISPATCHING","ACKNOWLEDGED","UNKNOWN","OPEN","PARTIALLY_FILLED"]);
  if(pending.error)return {ok:false,code:"ORDER_STATE_UNAVAILABLE"} as const;
  if((pending.count??0)>0)
   return {ok:false,code:"KEY_ROTATION_BLOCKED_OPEN_ORDERS"} as const;
  const incident=await db().from("vc_live_exchange_incidents")
   .select("id",{count:"exact",head:true}).eq("owner_id",args.ownerId)
   .eq("account_id",existing.data.id).is("resolved_at",null);
  if(incident.error)return {ok:false,code:"INCIDENT_LEDGER_UNAVAILABLE"} as const;
  if((incident.count??0)>0)
   return {ok:false,code:"UNRESOLVED_EXCHANGE_INCIDENT"} as const;
 }
 if(!await verifySpotCredentials(args.venue,args.mode,args.credentials))
  return {ok:false,code:"EXCHANGE_CREDENTIALS_NOT_VERIFIED"} as const;
 const fingerprint=createHash("sha256").update(args.credentials.apiKey).digest("hex");
 const encrypted=encrypt(args.ownerId,args.venue,args.mode,args.credentials);
 const row={
  owner_id:args.ownerId,venue:args.venue,mode:args.mode,
  status:args.mode==="testnet"?"TESTNET_ACTIVE":"LIVE_PENDING",
  encrypted_credentials:encrypted,credential_fingerprint:fingerprint,
  updated_at:new Date().toISOString(),
 };
 // Key rotation must share the SAME account row lock as reservation,
 // dispatch, pause and revocation. A network credential check may take seconds:
 // the earlier pending-order query + updated_at CAS cannot prove that an
 // order wasn't reserved during the remote call.
 if(existing.data){
  const {data:rotation,error}=await db().rpc("vc_live_rotate_exchange_credentials",{
   p_owner_id:args.ownerId,
   p_account_id:existing.data.id,
   p_expected_status:existing.data.status,
   p_expected_updated_at:existing.data.updated_at,
   p_expected_fingerprint:existing.data.credential_fingerprint,
   p_encrypted_credentials:encrypted,
   p_fingerprint:fingerprint,
  });
  // A missing migration is a hard stop for rotation, not a fallback UPDATE.
  if(error)return {ok:false,code:"KEY_ROTATION_GATE_UNAVAILABLE"} as const;
  if(rotation!=="ROTATED"){
   const expected=new Set(["KEY_ROTATION_BLOCKED_OPEN_ORDERS",
    "UNRESOLVED_EXCHANGE_INCIDENT","CONNECTION_CHANGED",
    "ACCOUNT_NOT_FOUND","MODE_NOT_CERTIFIED"]);
   return {ok:false,code:typeof rotation==="string"&&expected.has(rotation)?
    rotation:"KEY_ROTATION_DENIED"} as const;
  }
  return {ok:true,account:{id:existing.data.id,venue:args.venue,
   mode:args.mode,status:"TESTNET_ACTIVE"}} as const;
 }
 // New-account insertion remains protected by the owner/venue/mode UNIQUE
 // constraint; it must never overwrite another connection or revoked key.
 const {data,error}=await db().from("vc_live_exchange_accounts")
  .insert(row).select("id,venue,mode,status").maybeSingle();
 if(error||!data)return {ok:false,code:"CONNECTION_CHANGED_OR_VAULT_UNAVAILABLE"} as const;
 return {ok:true,account:data} as const;
}
export async function listChartsExchanges(ownerId:string){
 if(!safeId(ownerId)||!available())return {ok:false,code:"VAULT_UNAVAILABLE"} as const;
 // Owner-scoped metadata only. No ciphertext, no API key fingerprints or
 // secret material. Durable order history enables reconciliation after refresh.
 const orderColumns="account_id,client_order_id,venue,mode,symbol,side,quantity,limit_price,state,executed_quantity,created_at,updated_at";
 // Old UNKNOWN/DISPATCHING orders must remain available for manual
 // reconciliation even after 50 newer terminal trades. All filters are
 // owner-scoped. An explicit truncation flag prevents a false "all clear".
 const [accounts,orders,pendingOrders,incidents]=await Promise.all([
  db().from("vc_live_exchange_accounts")
   .select("id,venue,mode,status,created_at,updated_at")
   .eq("owner_id",ownerId).order("created_at",{ascending:false}).limit(20),
  db().from("vc_live_order_intents")
   .select(orderColumns)
   .eq("owner_id",ownerId).order("created_at",{ascending:false}).limit(50),
  db().from("vc_live_order_intents")
   .select(orderColumns)
   .eq("owner_id",ownerId)
   .in("state",[...PENDING_EXCHANGE_STATES])
   .order("created_at",{ascending:true})
   .order("client_order_id",{ascending:true}).limit(200),
  db().from("vc_live_exchange_incidents")
   .select("account_id,client_order_id,code,occurrences,first_seen,last_seen")
   .eq("owner_id",ownerId).is("resolved_at",null)
   .order("last_seen",{ascending:false}).limit(20),
 ]);
 if(accounts.error||orders.error||pendingOrders.error||incidents.error)
  return {ok:false,code:"VAULT_UNAVAILABLE"} as const;
 const visible=mergeExchangeLedgerForDisplay(
  pendingOrders.data??[],orders.data??[],200);
 return {ok:true,testnetOperatorAccess:chartsTestnetOperatorAccess(ownerId),mainnetPilotEnabled:chartsTradingReady("live"),accounts:accounts.data??[],
  orders:visible.orders,
  pendingHistoryTruncated:visible.pendingHistoryTruncated,
  incidents:incidents.data??[]} as const;
}
/** A verified Mainnet read key cannot authorize orders. The browser flow
 * can create or re-enroll a pending exchange connection only. */
export async function connectChartsMainnetReadOnly(
 ownerId:string, venue:LiveVenue, accountUid:string, credentials:ExchangeCredentials,
){
 if(!safeId(ownerId)||!available())return {ok:false,code:"VAULT_UNAVAILABLE"} as const;
 const storage=db().from("vc_live_exchange_accounts");
 const existing=await storage.select("id,status,updated_at,credential_fingerprint")
  .eq("owner_id",ownerId).eq("venue",venue).eq("mode","live").maybeSingle();
 if(existing.error)return {ok:false,code:"VAULT_STORE_UNAVAILABLE"} as const;
 // Rotate only by revoking the old key first. The revocation RPC checks
 // pending orders and incidents with the same account row locked.
 if(existing.data&&existing.data.status!=="REVOKED")
  return {ok:false,code:"MAINNET_CONNECTION_EXISTS"} as const;
 const verified=await probeMainnetReadOnlyAccount(venue,credentials,accountUid);
 if(!verified.ok)return {ok:false,code:verified.code} as const;
 const row={
  owner_id:ownerId,venue,mode:"live",status:"LIVE_PENDING",
  encrypted_credentials:encrypt(ownerId,venue,"live",credentials),
  credential_fingerprint:createHash("sha256").update(credentials.apiKey).digest("hex"),
  updated_at:new Date().toISOString(),
 };
 const write=existing.data
  ?storage.update(row).eq("id",existing.data.id).eq("owner_id",ownerId)
    .eq("venue",venue).eq("mode","live").eq("status","REVOKED")
    .eq("updated_at",existing.data.updated_at)
    .eq("credential_fingerprint",existing.data.credential_fingerprint)
  :storage.insert(row);
 const {data,error}=await write.select("id,venue,mode,status").maybeSingle();
 if(error||!data)return {ok:false,code:"CONNECTION_CHANGED_OR_VAULT_UNAVAILABLE"} as const;
 return {ok:true,account:data} as const;
}
async function readAccount(ownerId:string,accountId:string):Promise<AccountRow|null>{
 if(!available()||!safeId(ownerId)||!safeId(accountId))return null;
 const {data,error}=await db().from("vc_live_exchange_accounts")
  .select("id,owner_id,venue,mode,status,encrypted_credentials,credential_fingerprint,created_at")
  .eq("owner_id",ownerId).eq("id",accountId).maybeSingle();
 return error?null:data as AccountRow|null;
}
export async function previewChartsPerpetual(
 ownerId:string,body:Record<string,unknown>,
){
 const {PERPETUAL_VENUES,PERPETUAL_BASES,PERPETUAL_MARKET_MAX_AGE_MS,PERPETUAL_FUNDING_MAX_AGE_MS,parsePerpetualDecimal,previewPerpetualPlan}=
  await import("../domain/veto-charts-perpetual-risk.ts");
 const {fetchPerpetualMarket,fetchPerpetualTakerFee,fetchPerpetualAccountSettings}=
  await import("./veto-charts-perpetual-markets.server.ts");
 type Market=Awaited<ReturnType<typeof fetchPerpetualMarket>>;
 const reject=(code:string)=>({ok:false,code,tradingAuthorized:false} as const);
 const {venue,base,side,availableMargin,lossBudget,stopPrice,leverage,exitSlippageBps,
  fundingSettlements,feeSource,accountId,wallet}=body;
 const validAmount=(x:unknown):x is string=>parsePerpetualDecimal(x)!==null;
 if(!safeId(ownerId)||!PERPETUAL_VENUES.includes(venue as Market["venue"])||
    !PERPETUAL_BASES.includes(base as Market["base"]))return reject("INVALID_PLAN");
 if(venue!=="hyperliquid"&&process.env["VETO_CHART_DERIVATIVES_MULTIVENUE_ENABLED"]!=="true")
  return reject("PERPETUAL_VENUE_DISABLED");
 const loadMarket=()=>fetchPerpetualMarket(venue as Market["venue"],base as Market["base"]);
 if(body["view"]==="market"){
  try{
   const market=await loadMarket();
   const now=Date.now();
   if(now-market.observedAt>PERPETUAL_MARKET_MAX_AGE_MS||
      now-market.fundingObservedAt>PERPETUAL_FUNDING_MAX_AGE_MS)return reject("STALE_MARKET");
   return {ok:true,tradingAuthorized:false,market} as const;
  }catch{return reject("PERPETUAL_MARKET_UNAVAILABLE");}
 }
 if((side!=="LONG"&&side!=="SHORT")||
    !validAmount(availableMargin)||!validAmount(lossBudget)||!validAmount(stopPrice)||
    !validAmount(leverage)||!validAmount(exitSlippageBps)||typeof fundingSettlements!=="number"||
    (feeSource!=="estimate"&&feeSource!=="connected"&&feeSource!=="wallet"))
  return reject("INVALID_PLAN");
 let feeAccount:Parameters<typeof fetchPerpetualTakerFee>[1]|undefined;
 let takerFeeBps=body["takerFeeBps"];
 if(feeSource==="estimate"&&!validAmount(takerFeeBps))return reject("INVALID_PLAN");
 if(feeSource==="wallet"){
  if(venue!=="hyperliquid"||typeof wallet!=="string"||!/^0x[0-9a-f]{40}$/i.test(wallet))
   return reject("INVALID_WALLET");
  feeAccount={venue,wallet};
 }else if(feeSource==="connected"){
  if(!safeId(accountId)||venue==="hyperliquid")return reject("PERPETUAL_ACCOUNT_UNAVAILABLE");
  try{
   const account=await readAccount(ownerId,accountId);
   if(!account||account.mode!=="live"||account.venue!==venue||
      !["LIVE_PENDING","LIVE_APPROVED"].includes(account.status))
    return reject("PERPETUAL_ACCOUNT_UNAVAILABLE");
   feeAccount={venue:account.venue,credentials:decrypt(account)};
  }catch{return reject("PERPETUAL_ACCOUNT_UNAVAILABLE");}
 }
 let market:Market;
 try{market=await loadMarket();}
 catch{return reject("PERPETUAL_MARKET_UNAVAILABLE");}
 let accountSettings:Awaited<ReturnType<typeof fetchPerpetualAccountSettings>>|null=null;
 if(feeAccount){
  try{
   [takerFeeBps,accountSettings]=await Promise.all([
    fetchPerpetualTakerFee(market,feeAccount),
    fetchPerpetualAccountSettings(market,feeAccount).catch(()=>null),
   ]);
  }
  catch{return reject("PERPETUAL_FEE_UNAVAILABLE");}
 }
 if(typeof takerFeeBps!=="string")return reject("INVALID_PLAN");
 const preview=previewPerpetualPlan({side,availableMargin,lossBudget,stopPrice,leverage,
  exitSlippageBps,fundingSettlements,takerFeeBps},market,Date.now());
 return {...preview,venue:market.venue,instrument:market.instrument,
  markPrice:market.markPrice,fundingRate:market.fundingRate,observedAt:market.observedAt,
  settlement:market.settlement,feeSource,takerFeeBps,accountSettings};
}
/** Only the authenticated scheduler calls this entry. */
async function tickChartsFuturesStrategies(){
 if(!managedLiveTradingHostEnabled("futures"))return "IDLE";
 const next=await db().rpc("vc_live_take_futures_strategy");
 if(next.error)throw Error("FUTURES_STRATEGY_QUEUE_UNAVAILABLE");
 if(!next.data)return "IDLE";
 const {generateBinanceFuturesDecision}=await import("./veto-binance-futures-strategy.server.ts");
 const work=next.data as import("./veto-binance-futures-strategy.server.ts").StrategyWork;
 let decision:Awaited<ReturnType<typeof generateBinanceFuturesDecision>>={
  barClosedAt:null,reason:"STRATEGY_SOURCE_UNAVAILABLE",
 };
 try{
  const account=await readAccount(work.ownerId,work.accountId);
  if(account?.venue==="binance"&&account.mode==="live"&&account.status==="LIVE_APPROVED"&&
     account.credential_fingerprint===work.fingerprint&&
     (work.strategy!=="HELIX"||await hasSpotAutomationProductAccess(work.ownerId,"helix")))
   decision=await generateBinanceFuturesDecision(work,{venue:account.venue,credentials:decrypt(account)});
 }catch{ /* No proposal when signed account or public market evidence fails. */ }
 const saved=await db().rpc("vc_live_save_futures_strategy",{
  p_run:work.runId,p_lease:work.lease,p_revision:work.revision,p_decision:decision,
 });
 if(saved.error)throw Error("FUTURES_STRATEGY_RECEIPT_UNAVAILABLE");
 return saved.data;
}

/** Read-only production connectivity check for the shadow worker. */
export async function inspectChartsPerpetualWorker(){
 if(!available())throw Error("EXCHANGE_STORAGE_UNAVAILABLE");
 const ownerProbe="00000000-0000-4000-8000-000000000000";
 const client=db();
 const [runs,ledger]=await Promise.all([
  client.rpc("vc_live_read_bot_runs",{p_owner:ownerProbe}),
  client.rpc("vc_live_read_managed_futures_ledger",{p_owner:ownerProbe}),
 ]);
 if(runs.error||ledger.error||!Array.isArray(runs.data)||!Array.isArray(ledger.data))
  throw Error("PERPETUAL_STORAGE_UNAVAILABLE");
 return managedLiveTradingHostEnabled("futures")?"LIVE_HOST_PERMISSION_SET":"READ_ONLY_READY";
}

export async function tickChartsPerpetualWorker(){
 if(!available())throw Error("PERPETUAL_QUEUE_UNAVAILABLE");
 const {runBinanceFuturesProtectionTick}=await import("./veto-binance-futures-protection.server.ts");
 const protection=await runBinanceFuturesProtectionTick({
  enabled:managedLiveTradingHostEnabled("futures"),
  queue:{
   async take(){
    const {data,error}=await db().rpc("vc_live_take_futures_protection");
    if(error)throw Error("FUTURES_PROTECTION_QUEUE_UNAVAILABLE");
    return data;
   },
   async update(work,step,payload){
    const {data,error}=await db().rpc("vc_live_update_futures_protection",{
     p_entry:work.id,p_lease:work.lease,p_step:step,p_data:payload,
    });
    if(error)throw Error("FUTURES_PROTECTION_UPDATE_UNKNOWN");
    return data===true;
   },
  },
  async account(work){
   const account=await readAccount(work.ownerId,work.accountId);
   if(!account||account.venue!=="binance"||account.mode!=="live"||account.status==="REVOKED"||
      account.credential_fingerprint!==work.fingerprint)return null;
   return {venue:account.venue,credentials:decrypt(account)};
  },
 });
 if(["PROTECTION_ACKNOWLEDGED","PROTECTION_RECONCILED","PROTECTION_CANCEL_SUBMITTED",
     "PROTECTION_CHILD_RECONCILED","PROTECTION_COMPLETE"].includes(protection))return protection;
 const {runPerpetualWorkerTick}=await import("./veto-charts-perpetual-worker.server.ts");
 type Job=import("./veto-charts-perpetual-worker.server.ts").PerpetualJob;
 const state=await runPerpetualWorkerTick({
  enabled:managedLiveTradingHostEnabled("futures"),
  queue:{
   async take(){
    const {data,error}=await db().rpc("vc_perp_take_job");
    if(error)throw Error("PERPETUAL_QUEUE_UNAVAILABLE");
    return (data??null) as Job|null;
   },
   async update(job,step,payload){
    const {data,error}=await db().rpc(step==="dispatch"||step==="unsent"?"vc_perp_update_managed_job":"vc_perp_update_job",{
     p_id:job.id,p_lease:job.leaseToken,p_step:step,p_observation:payload,
    });
    if(step==="dispatch"&&error?.code==="23514")return false;
    if(error)throw Error("PERPETUAL_QUEUE_UPDATE_UNKNOWN");
    return data===true;
   },
  },
  async account(job){
   const account=await readAccount(job.ownerId,job.accountId);
   if(!account||account.venue!==job.venue||account.mode!=="live"||account.credential_fingerprint!==job.fingerprint||
      (job.state==="CLAIMED"?!(account.status==="LIVE_PENDING"||account.status==="LIVE_APPROVED"):account.status==="REVOKED"))
    return null;
   return {venue:account.venue,credentials:decrypt(account)};
  },
 });
 if(state!=="IDLE")return state;
 const result=await db().rpc("vc_live_take_binance_futures_fills");
 if(result.error)throw Error("FUTURES_FILL_QUEUE_UNAVAILABLE");
 if(!result.data){
  const strategy=await tickChartsFuturesStrategies();
  return strategy==="IDLE"?protection:strategy;
 }
 const {readBinanceFuturesFills}=await import("./veto-binance-futures-fills.server.ts");
 const work=result.data as import("./veto-binance-futures-fills.server.ts").FuturesFillWork;
 const account=await readAccount(work.ownerId,work.accountId);
 if(!account||account.venue!=="binance"||account.mode!=="live"||account.status==="REVOKED"||
   account.credential_fingerprint!==work.fingerprint)return "FILL_EVIDENCE_PENDING";
 let fills;
 try{fills=await readBinanceFuturesFills({venue:account.venue,credentials:decrypt(account)},work);}
 catch{return "FILL_EVIDENCE_PENDING";}
 const saved=await db().rpc("vc_live_save_binance_futures_fills",{
  p_job:work.id,p_lease:work.lease,p_fills:fills,
 });
 if(saved.error)throw Error("FUTURES_FILL_RECEIPT_UNAVAILABLE");
 return saved.data===true?"FILL_EVIDENCE_VERIFIED":"FILL_EVIDENCE_PENDING";
}
export async function pauseChartsExchange(ownerId:string,accountId:string){
 if(!available()||!safeId(ownerId)||!safeId(accountId))
  return {ok:false,code:"VAULT_UNAVAILABLE"} as const;
 const {data,error}=await db().from("vc_live_exchange_accounts")
  .update({status:"PAUSED",updated_at:new Date().toISOString()})
  .eq("owner_id",ownerId).eq("id",accountId)
  .in("status",["TESTNET_ACTIVE","LIVE_APPROVED"])
  .select("id,status").maybeSingle();
 if(error||!data)return {ok:false,code:"ACCOUNT_UNAVAILABLE"} as const;
 return {ok:true,account:data} as const;
}
/** A server-fetched quote for the manual TESTNET price picker, never an execution authorization. */
export async function quoteChartsSpot(ownerId:string,accountId:string,
 symbol:unknown,side:unknown){
 if(typeof symbol!=="string"||!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol))
  return {ok:false,code:"SYMBOL_NOT_ALLOWED"} as const;
 if(side!=="BUY"&&side!=="SELL")
  return {ok:false,code:"SIDE_NOT_ALLOWED"} as const;
 const account=await readAccount(ownerId,accountId);
 if(!account||account.mode!=="testnet"||!chartsTradingReady("testnet")||
    account.status!=="TESTNET_ACTIVE")
  return {ok:false,code:"ACCOUNT_NOT_AVAILABLE"} as const;
 try{
  const [quote,rules]=await Promise.all([
   fetchSpotQuote(account.venue,"testnet",symbol),
   fetchSpotVenueRules(account.venue,"testnet",symbol),
  ]);
  const now=Date.now();
  const suggestion=quote.observedAt<=now&&
   now-quote.observedAt<=3000?
   suggestManualSpotOrder(rules,side,side==="BUY"?quote.ask:quote.bid,now):null;
  return {ok:true,quote:{symbol,bid:quote.bid,ask:quote.ask,
   observedAt:quote.observedAt},suggestion,
   note:"PUBLIC_TESTNET_QUOTE_NOT_EXECUTION"} as const;
 }catch{return {ok:false,code:"QUOTE_UNAVAILABLE"} as const;}
}
/** Owner-only signed account snapshot. Not a portfolio valuation or trading approval. */
export async function chartsSpotBalance(ownerId:string,accountId:string,symbol:unknown){
 if(typeof symbol!=="string"||!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol))
  return {ok:false,code:"SYMBOL_NOT_ALLOWED"} as const;
 const account=await readAccount(ownerId,accountId);
 if(!account||account.mode!=="testnet"||!chartsTradingReady("testnet")||
    account.status!=="TESTNET_ACTIVE")
  return {ok:false,code:"ACCOUNT_NOT_AVAILABLE"} as const;
 try{
  const snapshot=await fetchSpotAvailableFunds(account.venue,"testnet",symbol,decrypt(account));
  return {ok:true,balances:{venue:account.venue,symbol,
   freeBase:snapshot.freeBase,freeUsdt:snapshot.freeUsdt,
   observedAt:snapshot.observedAt},source:"SIGNED_ACCOUNT_SNAPSHOT_NOT_A_FILL"} as const;
 }catch{return {ok:false,code:"ACCOUNT_BALANCE_UNAVAILABLE"} as const;}
}
/** Account-scoped, transactionally safe credential deletion.
 * A pause becomes effective BEFORE erasure; the DB RPC then locks this exact
 * account and checks pending orders/incidents under that same row lock.
 * This cannot revoke the user's remote key; the user must revoke at the venue.
 */
export async function revokeChartsExchange(ownerId:string,accountId:string){
 if(!available()||!safeId(ownerId)||!safeId(accountId))
  return {ok:false,code:"VAULT_UNAVAILABLE"} as const;
 const current=await readAccount(ownerId,accountId);
 if(!current||current.status==="REVOKED")
  return {ok:false,code:"ACCOUNT_UNAVAILABLE"} as const;
 if(current.status==="TESTNET_ACTIVE"||current.status==="LIVE_APPROVED"){
  const stopped=await pauseChartsExchange(ownerId,accountId);
  if(!stopped.ok)return {ok:false,code:"PAUSE_BEFORE_REVOCATION_FAILED"} as const;
 }else if(current.status!=="PAUSED"&&current.status!=="LIVE_PENDING"){
  return {ok:false,code:"ACCOUNT_UNAVAILABLE"} as const;
 }
 // No unlocked read-then-update: pause, reservation, dispatch, incident
 // reporter and revocation all serialize on the same account row lock.
 const {data,error}=await db().rpc("vc_live_revoke_exchange_account",{
  p_owner_id:ownerId,p_account_id:accountId,
 });
 if(error)return {ok:false,code:"REVOCATION_UNAVAILABLE"} as const;
 if(data!=="KEY_ERASED_AUDIT_RETAINED")
  return {ok:false,code:String(data??"REVOCATION_UNAVAILABLE"),
   account:{id:accountId,status:"PAUSED"}} as const;
 return {ok:true,account:{id:accountId,status:"REVOKED"},
  warning:"REVOKE_KEY_ON_EXCHANGE_TOO"} as const;
}
export async function previewChartsSpotIntent(ownerId:string,accountId:string,raw:unknown){
 const account=await readAccount(ownerId,accountId);
 if(!account||!chartsTradingReady(account.mode))
  return {ok:false,code:"ACCOUNT_UNAVAILABLE"} as const;
 if(account.status!==(account.mode==="testnet"?"TESTNET_ACTIVE":"LIVE_APPROVED"))
  return {ok:false,code:"ACCOUNT_NOT_APPROVED"} as const;
 if(!raw||typeof raw!=="object"||Array.isArray(raw))
  return {ok:false,code:"INVALID_INTENT"} as const;
 const intent=raw as Partial<SpotIntent>;
 if(intent.venue!==account.venue||intent.mode!==account.mode)
  return {ok:false,code:"ACCOUNT_INTENT_MISMATCH"} as const;
 try{
  const quote=await fetchSpotQuote(account.venue,account.mode,String(intent.symbol??""));
  const admission=admitSpotLimitOrder(raw,quote,Date.now(),DEFAULT_LIVE_RISK_CAPS);
  if(!admission.ok)return {ok:false,code:admission.code} as const;
  const rules=await fetchSpotVenueRules(account.venue,account.mode,admission.intent.symbol);
  const filter=assessSpotVenueRules(admission.intent,rules,Date.now());
  if(!filter.ok)return {ok:false,code:filter.code} as const;
  return {ok:true,notionalUsdt:admission.notionalUsdt,venue:account.venue,
   mode:account.mode,side:admission.intent.side,symbol:admission.intent.symbol,
   quotedBid:quote.bid,quotedAsk:quote.ask,
   note:"PREVIEW_ONLY_NOT_EXECUTED"} as const;
 }catch{return {ok:false,code:"QUOTE_UNAVAILABLE"} as const;}
}
async function recordState(ownerId:string,clientOrderId:string,state:string,
 exchangeOrderId:string|null=null,executedQuantity:string|null=null){
 // Atomic DB transition: no stale ACK may overwrite a confirmed fill, no
 // cumulative fill may decrease, and no exchange order ID may change.
 const {data,error}=await db().rpc("vc_live_apply_order_observation",{
  p_owner_id:ownerId,p_client_order_id:clientOrderId,p_state:state,
  p_exchange_order_id:exchangeOrderId,
  p_executed_quantity:executedQuantity,
 });
 if(error)throw Error("LEDGER_UPDATE_UNAVAILABLE");
 if(data==="UPDATED"||data==="ALREADY_TERMINAL")
  return data as "UPDATED"|"ALREADY_TERMINAL";
 throw Error(spotLedgerObservationError(data));
}
/** A local pre-dispatch rejection is not complete until the ledger confirms it.
 * Never present it as safely released if a DB failure leaves RESERVED or
 * DISPATCHING behind. Returning the same immutable ID prevents blind retry.
 */
async function closeUnsentSpotReservation(ownerId:string,clientOrderId:string){
 try{return await recordState(ownerId,clientOrderId,"REJECTED")==="UPDATED";}
 catch{return false;}
}
/** Reserve a durable unique ID BEFORE touching exchange. Never auto-retry. */
export async function submitChartsSpotIntent(ownerId:string,accountId:string,raw:unknown){
 const account=await readAccount(ownerId,accountId);
 if(!account||!chartsTradingReady(account.mode))
  return {ok:false,code:"TRADING_DISABLED"} as const;
 if(account.status!==(account.mode==="testnet"?"TESTNET_ACTIVE":"LIVE_APPROVED"))
  return {ok:false,code:"ACCOUNT_NOT_APPROVED"} as const;
 if(!raw||typeof raw!=="object"||Array.isArray(raw))
  return {ok:false,code:"INVALID_INTENT"} as const;
 const partial=raw as Partial<SpotIntent>;
 if(partial.venue!==account.venue||partial.mode!==account.mode)
  return {ok:false,code:"ACCOUNT_INTENT_MISMATCH"} as const;
 let intent:SpotIntent,notionalDecimal:string;
 try{
  const quote=await fetchSpotQuote(account.venue,account.mode,String(partial.symbol??""));
  const validation=admitSpotLimitOrder(raw,quote,Date.now());
  if(!validation.ok)return {ok:false,code:validation.code} as const;
  const rules=await fetchSpotVenueRules(account.venue,account.mode,validation.intent.symbol);
  const check=assessSpotVenueRules(validation.intent,rules,Date.now());
  if(!check.ok)return {ok:false,code:check.code} as const;
  intent=validation.intent;notionalDecimal=validation.notionalDecimal;
 }catch{return {ok:false,code:"QUOTE_UNAVAILABLE"} as const;}
 // The V197 RPC lacks the mandatory per-owner pending-order gate.
 // V202 requires the new atomic variant. If its reviewed SQL is not yet
 // installed, no TESTNET order is reserved and there is NO fallback.
 const {data,error}=await db().rpc("vc_live_reserve_spot_order_v202",{
  p_owner_id:ownerId,p_account_id:accountId,
  p_client_order_id:intent.clientOrderId,p_decision_id:intent.decisionId,
  p_symbol:intent.symbol,p_side:intent.side,
  p_quantity:intent.quantity,p_limit_price:intent.limitPrice,
  p_notional_usdt:notionalDecimal,
 });
 if(error||data!=="RESERVED")
  return {ok:false,code:error?"PENDING_ORDER_GATE_UNAVAILABLE":
   String(data??"RESERVATION_DENIED")} as const;
 return dispatchPreparedChartsSpot(ownerId,accountId,account,intent);
}

type BinancePilot={approvalId:string;expiresAt:number;automation:boolean};
const managedRejections=[
 "BOT_CLIENT_CONSENT_REQUIRED","BOT_PLATFORM_RELEASE_REQUIRED","BOT_TRADE_PERMISSION_REQUIRED",
 "BOT_RISK_EVIDENCE_REQUIRED","BOT_EXIT_EXCEEDS_OWNED_POSITION","BOT_RISK_LIMIT_EXCEEDED",
];
async function dispatchPreparedChartsSpot(
 ownerId:string,accountId:string,account:AccountRow,intent:SpotIntent,pilot?:BinancePilot,
){
 // Re-evaluate exchange state and price AFTER DB latency. No stale quotes
 // and no accidental submit after a pause/kill switch during reservation.
 let guardCode="PRE_SUBMIT_PRICE_OR_ACCOUNT_GUARD";
 let checkedCredentials:ExchangeCredentials|null=null;
 let sourceTimes={quote:0,rules:0,funds:0};
 try{
  const current=await readAccount(ownerId,accountId);
  if(current&&current.status===account.status&&
     current.credential_fingerprint===account.credential_fingerprint&&
     (pilot?.automation?chartsSpotAutomationReady():chartsTradingReady(account.mode))){
   const credentials=decrypt(current);
   const [fresh,rules,funds]=await Promise.all([
    fetchSpotQuote(account.venue,account.mode,intent.symbol),
    fetchSpotVenueRules(account.venue,account.mode,intent.symbol),
    fetchSpotAvailableFunds(account.venue,account.mode,intent.symbol,credentials),
   ]);
   const market=admitSpotLimitOrder(intent,fresh,Date.now());
   const filters=assessSpotVenueRules(intent,rules,Date.now());
   const balance=assessSpotAvailableFunds(intent,funds,Date.now());
   guardCode=!market.ok?market.code:!filters.ok?filters.code:
    !balance.ok?balance.code:"OK";
   if(guardCode==="OK"){
    checkedCredentials=credentials;
    sourceTimes={quote:fresh.observedAt,rules:rules.observedAt,
     funds:funds.observedAt};
   }
  }
 }catch{guardCode="PRE_SUBMIT_FUNDS_OR_MARKET_UNAVAILABLE";}
 if(guardCode!=="OK"||!checkedCredentials){
  // No exchange POST was made. Release notional reservation but keep audit ID.
  const released=await closeUnsentSpotReservation(ownerId,intent.clientOrderId);
  return {ok:false,code:released?guardCode:"RESERVATION_RELEASE_UNCONFIRMED",
   clientOrderId:intent.clientOrderId} as const;
 }
 // This DB RPC linearizes PAUSE versus DISPATCH. A pause that wins the
 // account row lock prevents a new exchange request; a dispatch that wins
 // is recorded as in-flight. Neither can cancel an already-sent exchange POST.
 let claim:string;
 try{
  const result=pilot?await db().rpc(pilot.automation?"vc_live_claim_managed_spot":"vc_live_claim_binance_spot_pilot",{
   p_owner_id:ownerId,p_account_id:accountId,p_approval_id:pilot.approvalId,
   p_fingerprint:account.credential_fingerprint,p_intent:{...intent,expiresAt:pilot.expiresAt},
  }):await db().rpc("vc_live_claim_spot_dispatch",{
   p_owner_id:ownerId,p_account_id:accountId,
   p_client_order_id:intent.clientOrderId,
   p_credential_fingerprint:account.credential_fingerprint,
  });
  if(result.error){
   const code=result.error.message;
   if(result.error.code!=="23514"||
      !["AUTOMATION_NOT_AUTHORIZED","AUTOMATION_DAILY_LIMIT","AUTOMATION_POSITION_LIMIT",...managedRejections].includes(code))
    throw Error("DISPATCH_CLAIM_UNAVAILABLE");
   claim=code;
  }else claim=String(result.data??"DISPATCH_CLAIM_UNKNOWN");
 }catch{
  return {ok:false,code:"DISPATCH_CLAIM_UNKNOWN_RECONCILE",
   clientOrderId:intent.clientOrderId} as const;
 }
 if(claim!=="CLAIMED"){
  if(["ACCOUNT_PAUSED_OR_NOT_APPROVED","EXCHANGE_KEY_CHANGED","SPOT_PILOT_APPROVAL_INVALID",
      "UNRESOLVED_EXCHANGE_INCIDENT","PENDING_ORDER_RECONCILIATION_REQUIRED","DAILY_LIMIT",
      "AUTOMATION_NOT_AUTHORIZED","AUTOMATION_DAILY_LIMIT","AUTOMATION_POSITION_LIMIT",...managedRejections].includes(claim)){
   const released=await closeUnsentSpotReservation(ownerId,intent.clientOrderId);
   if(!released)return {ok:false,code:"RESERVATION_RELEASE_UNCONFIRMED",
    clientOrderId:intent.clientOrderId} as const;
  }
  return {ok:false,code:claim,clientOrderId:intent.clientOrderId} as const;
 }
 // The claim itself may have been delayed by DB locks. Do not send on
 // expired preflight evidence, even though the claim is already persisted.
 const finalNow=Date.now();
 if((pilot&&pilot.expiresAt<=finalNow+1000)||
    sourceTimes.quote>finalNow||sourceTimes.rules>finalNow||
    sourceTimes.funds>finalNow||
    finalNow-sourceTimes.quote>3000||
    finalNow-sourceTimes.rules>10000||
    finalNow-sourceTimes.funds>2000){
  const released=await closeUnsentSpotReservation(ownerId,intent.clientOrderId);
  return {ok:false,code:released?"PREFLIGHT_EXPIRED_AFTER_CLAIM":
   "RESERVATION_RELEASE_UNCONFIRMED",
   clientOrderId:intent.clientOrderId} as const;
 }
 try{
  const ack=pilot?await submitClaimedBinanceSpotPilot(intent,checkedCredentials,undefined,
   pilot.automation?"automation":"pilot"):
   await submitSpotIocLimit(intent,checkedCredentials);
  const state=ack.state==="ACCEPTED_NOT_FILLED"?"ACKNOWLEDGED":ack.state;
  const receipt=await recordState(ownerId,intent.clientOrderId,state,ack.exchangeOrderId);
  // Reconciliation may have persisted a terminal state while the venue ACK
  // was still in flight. Never report a stale acknowledgment as new progress.
  if(receipt==="ALREADY_TERMINAL")
   return {ok:false,code:"SUBMISSION_UNKNOWN_RECONCILE_FIRST",
    clientOrderId:intent.clientOrderId} as const;
  // A malformed or ambiguous venue ACK is an UNKNOWN outcome. It is never
  // a rejection confirmation and must not permit automatic resubmission.
  if(ack.state==="UNKNOWN")
   return {ok:false,code:"SUBMISSION_UNKNOWN_RECONCILE_FIRST",
    clientOrderId:intent.clientOrderId} as const;
  return {ok:ack.state==="ACCEPTED_NOT_FILLED",code:ack.state,
   clientOrderId:intent.clientOrderId,exchangeOrderId:ack.exchangeOrderId,
   filled:false,note:"ACKNOWLEDGEMENT_NOT_A_FILL"} as const;
 }catch(e){
  const message=e instanceof Error?e.message:"";
  const incidentCode=normalizeSpotIncidentCode(message);
  if(incidentCode){
   const halted=await haltOnExchangeIncident(ownerId,accountId,
    intent.clientOrderId,incidentCode);
   return {ok:false,code:halted?
    "EXECUTION_INCONSISTENCY_ACCOUNT_PAUSED":"INCIDENT_HALT_UNCONFIRMED",
    clientOrderId:intent.clientOrderId} as const;
  }
  // A stale ACK can race a newer reconciliation. Do not mark such a
  // previously advanced order as UNKNOWN and never send a second order.
  if(isStaleSpotObservation(message))
   return {ok:false,code:"SUBMISSION_UNKNOWN_RECONCILE_FIRST",
    clientOrderId:intent.clientOrderId} as const;
  // For upstream timeout, preserve the immutable order ID. If the UNKNOWN
  // ledger write itself fails, pause/report before allowing later orders.
  try{await recordState(ownerId,intent.clientOrderId,"UNKNOWN");}
  catch(ledgerError){
   const ledgerCode=normalizeSpotIncidentCode(
    ledgerError instanceof Error?ledgerError.message:"LEDGER_UPDATE_UNAVAILABLE"
   )??"LEDGER_OBSERVATION_REJECTED";
   const halted=await haltOnExchangeIncident(ownerId,accountId,
    intent.clientOrderId,ledgerCode);
   return {ok:false,code:halted?
    "EXECUTION_INCONSISTENCY_ACCOUNT_PAUSED":"INCIDENT_HALT_UNCONFIRMED",
    clientOrderId:intent.clientOrderId} as const;
  }
  return {ok:false,code:"SUBMISSION_UNKNOWN_RECONCILE_FIRST",
   clientOrderId:intent.clientOrderId} as const;
 }
}
async function readApprovedBinanceSpotPilot(ownerId:string,accountId:string,approvalId:string,automation=false){
 if(!safeId(ownerId)||!safeId(accountId)||!safeId(approvalId)||
    !(automation?chartsSpotAutomationReady():chartsTradingReady("live")))
  return {ok:false,code:"MAINNET_PILOT_DISABLED_OR_INVALID"} as const;
 try{
  const account=await readAccount(ownerId,accountId);
  if(!account||account.mode!=="live"||account.venue!=="binance"||account.status!=="LIVE_APPROVED")
   return {ok:false,code:"ACCOUNT_NOT_APPROVED"} as const;
  const {data,error}=await db().rpc("vc_live_read_binance_spot_pilot",{
   p_owner_id:ownerId,p_account_id:accountId,p_approval_id:approvalId,
  });
  if(error||!data||typeof data!=="object"||Array.isArray(data))
   return {ok:false,code:"SPOT_PILOT_APPROVAL_NOT_AVAILABLE"} as const;
  if(safeId(data.automationMandateId)!==automation)
   return {ok:false,code:"SPOT_PILOT_APPROVAL_NOT_AVAILABLE"} as const;
  const {venue,mode,symbol,side,quantity,limitPrice,clientOrderId,decisionId,expiresAt}=data;
  const expiry=typeof expiresAt==="string"?Date.parse(expiresAt):NaN;
  if(venue!=="binance"||mode!=="live"||typeof symbol!=="string"||
     !["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol)||!Number.isFinite(expiry)||expiry<=Date.now())
   return {ok:false,code:"SPOT_PILOT_APPROVAL_INVALID"} as const;
  const quote=await fetchSpotQuote("binance","live",symbol);
  const admission=admitSpotLimitOrder({
   venue,mode,symbol,side,quantity,limitPrice,clientOrderId,decisionId,
  },quote,Date.now());
  if(!admission.ok)return admission;
  const rules=await fetchSpotVenueRules("binance","live",symbol);
  const validated=assessSpotVenueRules(admission.intent,rules,Date.now());
  if(!validated.ok)return validated;
  return {ok:true,account,intent:admission.intent,expiresAt:expiry,
   quotedBid:quote.bid,quotedAsk:quote.ask,notionalUsdt:admission.notionalUsdt,automation} as const;
 }catch{return {ok:false,code:"MAINNET_PILOT_PREFLIGHT_UNAVAILABLE"} as const;}
}
function pilotConfirmationToken(account:AccountRow,approvalId:string,intent:SpotIntent,expiresAt:number){
 const key=vaultKey();
 if(!key)throw Error("VAULT_UNAVAILABLE");
 const confirmationKey=createHmac("sha256",key).update("VETO_BINANCE_SPOT_PILOT_CONFIRM_KEY_V1").digest();
 return createHmac("sha256",confirmationKey).update(JSON.stringify([
  "VETO_BINANCE_SPOT_PILOT_CONFIRM_V1",account.owner_id,account.id,
  account.credential_fingerprint,approvalId,intent,expiresAt,
 ])).digest("hex");
}
export async function previewChartsApprovedSpotPilot(ownerId:string,accountId:string,approvalId:string){
 const checked=await readApprovedBinanceSpotPilot(ownerId,accountId,approvalId);
 if(!checked.ok)return checked;
 const {symbol,side,quantity,limitPrice,clientOrderId}=checked.intent;
 return {ok:true,pilot:{symbol,side,quantity,limitPrice,clientOrderId,expiresAt:checked.expiresAt,
  notionalUsdt:checked.notionalUsdt,quotedBid:checked.quotedBid,quotedAsk:checked.quotedAsk,
  confirmation:pilotConfirmationToken(checked.account,approvalId,checked.intent,checked.expiresAt)}} as const;
}
export async function executeChartsApprovedSpotPilot(
 ownerId:string,accountId:string,approvalId:string,confirmation:string,
){
 const checked=await readApprovedBinanceSpotPilot(ownerId,accountId,approvalId);
 if(!checked.ok)return checked;
 const {account,intent,expiresAt}=checked;
 try{
  if(!/^[a-f0-9]{64}$/.test(confirmation)||!timingSafeEqual(
   Buffer.from(confirmation,"hex"),Buffer.from(pilotConfirmationToken(account,approvalId,intent,expiresAt),"hex"),
  ))return {ok:false,code:"SPOT_PILOT_CONFIRMATION_MISMATCH"} as const;
 }catch{return {ok:false,code:"SPOT_PILOT_CONFIRMATION_MISMATCH"} as const;}
 return executeCheckedBinanceSpotOrder(checked,approvalId);
}
async function executeCheckedBinanceSpotOrder(
 checked:Extract<Awaited<ReturnType<typeof readApprovedBinanceSpotPilot>>,{ok:true}>,approvalId:string,
){
 const {account,intent,expiresAt}=checked;
 const {owner_id:ownerId,id:accountId}=account;
 try{
  if(!await verifySpotCredentials("binance","live",decrypt(account)))
   return {ok:false,code:"MAINNET_TRADE_KEY_NOT_VERIFIED"} as const;
  const {data,error}=await db().rpc("vc_live_prepare_spot_pilot_order",{
   p_owner_id:ownerId,p_account_id:accountId,p_approval_id:approvalId,
  });
  if(error||data!=="RESERVED_FOR_PILOT")
   return {ok:false,code:"SPOT_PILOT_RESERVATION_NOT_CREATED",clientOrderId:intent.clientOrderId} as const;
 }catch{return {ok:false,code:"SPOT_PILOT_RESERVATION_NOT_CREATED",clientOrderId:intent.clientOrderId} as const;}
 return dispatchPreparedChartsSpot(ownerId,accountId,account,intent,{approvalId,expiresAt,automation:checked.automation});
}
export async function executeChartsSpotAutomationSignal(signal:Record<string,unknown>){
 if(!chartsSpotAutomationReady())return {ok:false,code:"AUTOMATION_DISABLED"} as const;
 const {accountId,strategyVersion,decisionId,observedAt,symbol,side,quantity,limitPrice}=signal;
 const decimal=/^(?:0|[1-9][0-9]{0,11})(?:[.][0-9]{1,8})?$/;
 if(!safeId(accountId)||!safeId(decisionId)||typeof strategyVersion!=="string"||
    !/^[A-Za-z0-9._-]{1,80}$/.test(strategyVersion)||
    typeof observedAt!=="number"||!Number.isSafeInteger(observedAt)||
    observedAt>Date.now()||Date.now()-observedAt>30_000||
    typeof symbol!=="string"||!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol)||
    (side!=="BUY"&&side!=="SELL")||typeof quantity!=="string"||!decimal.test(quantity)||
    typeof limitPrice!=="string"||!decimal.test(limitPrice))
  return {ok:false,code:"INVALID_AUTOMATION_SIGNAL"} as const;
 const {data,error}=await db().rpc("vc_live_authorize_binance_spot_automation",{
  p_account_id:accountId,p_strategy_version:strategyVersion,p_decision_id:decisionId,
  p_observed_at:new Date(observedAt).toISOString(),p_symbol:symbol,p_side:side,
  p_quantity:quantity,p_limit_price:limitPrice,
 });
 if(error||!data||!safeId(data.ownerId)||!safeId(data.approvalId))
  return {ok:false,code:"AUTOMATION_SIGNAL_NOT_ADMITTED"} as const;
 if(!await hasSpotAutomationProductAccess(data.ownerId,data.product))
  return {ok:false,code:"AUTOMATION_PRODUCT_ACCESS_REQUIRED"} as const;
 const checked=await readApprovedBinanceSpotPilot(data.ownerId,accountId,data.approvalId,true);
 if(!checked.ok)return checked;
 if(!decrypt(checked.account).expectedAccountUid)
  return {ok:false,code:"MAINNET_TRADE_KEY_NOT_VERIFIED"} as const;
 return executeCheckedBinanceSpotOrder(checked,data.approvalId);
}

/** Persist immutable reconciliation anomaly and atomically halt all new orders
 * for this account before returning to the user or passive worker.
 * This must never send any venue trade instruction.
 */
async function haltOnExchangeIncident(ownerId:string,accountId:string,
 clientOrderId:string,code:string){
 const allowed=new Set(["ORDER_ID_MISMATCH","EXCHANGE_ORDER_ID_MISMATCH",
  "INVALID_EXECUTED_QUANTITY","FILL_REGRESSION",
  "LEDGER_OBSERVATION_REJECTED","TERMINAL_FILL_CONFLICT",
  "INCONSISTENT_TERMINAL_RESULT","RECONCILIATION_ACCOUNT_MISMATCH"]);
 const safeCode=allowed.has(code)?code:"LEDGER_OBSERVATION_REJECTED";
 try{
  const {data,error}=await db().rpc("vc_live_report_exchange_incident",{
   p_owner_id:ownerId,p_account_id:accountId,
   p_client_order_id:clientOrderId,p_code:safeCode,
  });
  if(!error&&data==="INCIDENT_RECORDED_ACCOUNT_PAUSED")return true;
 }catch{/** invoke fallback stop; never assume the RPC succeeded */}
 // Break-glass path if the incident function is unavailable after a
 // deployment mismatch. First PAUSE; then persist the unresolved incident.
 // The normal path remains the single-transaction V197 server-only RPC.
 try{
  const stopped=await db().from("vc_live_exchange_accounts")
   .update({status:"PAUSED",updated_at:new Date().toISOString()})
   .eq("owner_id",ownerId).eq("id",accountId)
   .in("status",["TESTNET_ACTIVE","LIVE_APPROVED"]);
  if(stopped.error)return false;
  const existing=await db().from("vc_live_exchange_accounts")
   .select("status").eq("owner_id",ownerId).eq("id",accountId)
   .single();
  if(existing.error||existing.data?.status!=="PAUSED")return false;
  const stamp=new Date().toISOString();
  const incident=await db().from("vc_live_exchange_incidents").upsert({
   owner_id:ownerId,account_id:accountId,
   client_order_id:clientOrderId,code:safeCode,
   last_seen:stamp,resolved_at:null,
  },{onConflict:"owner_id,account_id,client_order_id,code"});
  return !incident.error;
 }catch{return false;}
}
export async function reconcileHelixSpotDecision(accountId:unknown,decisionId:unknown,observedAt?:unknown) {
 if(!available()||!safeId(accountId)||!safeId(decisionId))
  return {ok:false,code:"INVALID_RECONCILIATION_REQUEST"} as const;
 if(observedAt!==undefined&&(typeof observedAt!=="number"||!Number.isSafeInteger(observedAt)||
    observedAt<=0||observedAt>Date.now()))
  return {ok:false,code:"INVALID_RECONCILIATION_REQUEST"} as const;
 const identity={p_account_id:accountId,p_decision_id:decisionId};
 const target=typeof observedAt==="number"
  ?await db().rpc("vc_helix_spot_recover_decision",{
    ...identity,p_observed_at:new Date(observedAt).toISOString(),
   })
  :await db().rpc("vc_helix_spot_reconciliation_target",identity);
 if(!target.error&&target.data?.outcome==="NEVER_RESERVED")
  return {ok:true,terminal:true,state:"REJECTED",source:"NEVER_RESERVED_LOCALLY"} as const;
 if(target.error||!safeId(target.data?.ownerId)||
    typeof target.data?.clientOrderId!=="string")
  return {ok:false,code:"HELIX_RECONCILIATION_TARGET_UNAVAILABLE"} as const;
 const result=await reconcileChartsSpotIntent(target.data.ownerId,target.data.clientOrderId);
 if(!result.ok)return result;
 const terminal=["FILLED","CANCELLED","REJECTED","PARTIALLY_FILLED_CANCELLED"].includes(result.status.state);
 return {ok:true,terminal,state:result.status.state,source:result.source} as const;
}
export async function reconcileChartsSpotIntent(ownerId:string,clientOrderId:string){
 if(!available()||!safeId(ownerId)||!/^[A-Za-z0-9_-]{8,40}$/.test(clientOrderId))
  return {ok:false,code:"INVALID_REQUEST"} as const;
 const {data:order,error}=await db().from("vc_live_order_intents")
  .select("account_id,symbol,client_order_id,mode,venue,exchange_order_id,state")
  .eq("owner_id",ownerId).eq("client_order_id",clientOrderId).maybeSingle();
 if(error||!order)return {ok:false,code:"ORDER_UNAVAILABLE"} as const;
 if(order.state==="RESERVED"){
  // The only legal provider POST in V195 is AFTER a durable DISPATCHING
  // claim. A stale RESERVED row therefore proves this order was never
  // sent, and can be closed without a needless signed venue lookup.
  const expired=await db().rpc("vc_live_expire_unclaimed_reservation",{
   p_owner_id:ownerId,p_client_order_id:clientOrderId,
  });
  if(expired.error)return {ok:false,code:"RESERVATION_RECOVERY_UNAVAILABLE"} as const;
  if(expired.data==="UNSENT_RESERVATION_EXPIRED")
   return {ok:true,status:{
    venue:order.venue,clientOrderId,exchangeOrderId:null,
    state:"REJECTED",executedQuantity:"0",
   },source:"NEVER_DISPATCHED_LOCALLY"} as const;
  if(expired.data==="RESERVATION_TOO_RECENT")
   return {ok:false,code:"RESERVATION_AWAITING_DISPATCH_WINDOW"} as const;
  // The dispatch claimant may have won the same row lock; if it did,
  // continue with exchange reconciliation instead of marking unsent.
  if(expired.data!=="NOT_RESERVED")
   return {ok:false,code:"RESERVATION_RECOVERY_CONFLICT"} as const;
 }
 const account=await readAccount(ownerId,String(order.account_id));
 if(!account)return {ok:false,code:"ACCOUNT_UNAVAILABLE"} as const;
 // A ledger order must never be reconciled with a vault identity from a
 // different venue or execution environment, even if the DB FK survives.
 if(account.venue!==order.venue||account.mode!==order.mode){
  const halted=await haltOnExchangeIncident(ownerId,String(order.account_id),
   clientOrderId,"RECONCILIATION_ACCOUNT_MISMATCH");
  return {ok:false,code:halted?
   "EXECUTION_INCONSISTENCY_ACCOUNT_PAUSED":"INCIDENT_HALT_UNCONFIRMED"} as const;
 }
 try{
  const status=await querySpotOrder({
   venue:account.venue,mode:account.mode,symbol:String(order.symbol),
   clientOrderId,exchangeOrderId:typeof order.exchange_order_id==="string"?
    order.exchange_order_id:null,
  },decrypt(account));
  // Venue REST caches and replicas can briefly return an older order status
  // after a fill. Do not regress our persisted state nor falsely trip the
  // circuit breaker on a benign OPEN or UNKNOWN snapshot.
  if(status.state==="UNKNOWN"||status.state==="OPEN"){
   const prior=await db().from("vc_live_order_intents")
    .select("state,executed_quantity,exchange_order_id")
    .eq("owner_id",ownerId).eq("client_order_id",clientOrderId).single();
   if(prior.error||!prior.data)
    return {ok:false,code:"LEDGER_VERIFICATION_UNAVAILABLE"} as const;
   const previous=String(prior.data.state);
   if(["FILLED","CANCELLED","REJECTED","PARTIALLY_FILLED_CANCELLED"].includes(previous)||
      (previous==="PARTIALLY_FILLED"&&status.state==="OPEN")||
       (previous==="PARTIALLY_FILLED"&&status.state==="UNKNOWN")){
    // Stale venue states must not conceal a different immutable provider ID.
    // The initial order lookup can predate this newer persisted order ID.
    if(prior.data.exchange_order_id!==null&&status.exchangeOrderId!==null&&
       String(prior.data.exchange_order_id)!==status.exchangeOrderId){
     const halted=await haltOnExchangeIncident(ownerId,String(order.account_id),
      clientOrderId,"EXCHANGE_ORDER_ID_MISMATCH");
     return {ok:false,code:halted?
      "EXECUTION_INCONSISTENCY_ACCOUNT_PAUSED":"INCIDENT_HALT_UNCONFIRMED"} as const;
    }
    const savedQuantity=prior.data.executed_quantity===null?null:
     String(prior.data.executed_quantity);
    return {ok:true,status:{
     ...status,state:previous,executedQuantity:savedQuantity,
     exchangeOrderId:prior.data.exchange_order_id===null?null:
      String(prior.data.exchange_order_id),
    },source:"PERSISTED_NON_REGRESSING_OBSERVATION"} as const;
   }
  }
  if(status.state!=="UNKNOWN"){
   const result=await recordState(ownerId,clientOrderId,status.state,
    status.exchangeOrderId,status.executedQuantity);
   if(result==="ALREADY_TERMINAL"){
    // An older venue snapshot must never be displayed as newer than a
    // previously persisted terminal fill. The DB is our order-event ledger,
    // but only exchange evidence can originally establish terminal status.
    const persisted=await db().from("vc_live_order_intents")
     .select("state,executed_quantity,exchange_order_id")
     .eq("owner_id",ownerId).eq("client_order_id",clientOrderId).single();
    if(persisted.error||!persisted.data)
     return {ok:false,code:"LEDGER_VERIFICATION_UNAVAILABLE"} as const;
    const finalState=String(persisted.data.state);
    if(!["FILLED","CANCELLED","REJECTED","PARTIALLY_FILLED_CANCELLED"]
      .includes(finalState))
     return {ok:false,code:"LEDGER_TERMINAL_STATE_INVALID"} as const;
    const storedFill=persisted.data.executed_quantity===null?null:
     String(persisted.data.executed_quantity);
    const storedOrder=persisted.data.exchange_order_id===null?null:
     String(persisted.data.exchange_order_id);
    const terminalStates=new Set(["FILLED","CANCELLED",
     "REJECTED","PARTIALLY_FILLED_CANCELLED"]);
    const contradiction=(storedOrder!==null&&status.exchangeOrderId!==null&&
      storedOrder!==status.exchangeOrderId)||
      (terminalStates.has(status.state)&&status.state!==finalState)||
      (terminalStates.has(status.state)&&storedFill!==null&&
       status.executedQuantity!==null&&
       !sameSpotExecutionQuantity(storedFill,status.executedQuantity));
    if(contradiction){
     const halted=await haltOnExchangeIncident(ownerId,String(order.account_id),
      clientOrderId,"INCONSISTENT_TERMINAL_RESULT");
     return {ok:false,code:halted?
      "EXECUTION_INCONSISTENCY_ACCOUNT_PAUSED":"INCIDENT_HALT_UNCONFIRMED"} as const;
    }
    return {ok:true,status:{
     ...status,state:finalState,
     executedQuantity:persisted.data.executed_quantity===null?null:
      String(persisted.data.executed_quantity),
     exchangeOrderId:persisted.data.exchange_order_id===null?null:
      String(persisted.data.exchange_order_id),
    },source:"PERSISTED_TERMINAL_OBSERVATION"} as const;
   }
  }
  return {ok:true,status,source:"EXCHANGE_OBSERVATION"} as const;
 }catch(e){
  const message=e instanceof Error?e.message:"";
  if(isStaleSpotObservation(message)){
   // A concurrent newer reconciliation may have committed after the
   // provider read but before our ledger RPC acquired its row lock.
   const saved=await db().from("vc_live_order_intents")
    .select("state,executed_quantity,exchange_order_id")
    .eq("owner_id",ownerId).eq("client_order_id",clientOrderId).single();
   if(saved.error||!saved.data)
    return {ok:false,code:"LEDGER_VERIFICATION_UNAVAILABLE"} as const;
   // The provider 'status' snapshot was scoped to the try block above.
   // The DB receipt is authoritative for this late/stale observation; build
   // the response from durable order identity and persisted values only.
   return {ok:true,status:{
    venue:order.venue,clientOrderId,
    state:String(saved.data.state),
    executedQuantity:saved.data.executed_quantity===null?null:
     String(saved.data.executed_quantity),
    exchangeOrderId:saved.data.exchange_order_id===null?null:
     String(saved.data.exchange_order_id)},
    source:"PERSISTED_NON_REGRESSING_OBSERVATION"} as const;
  }
  const incidentCode=normalizeSpotIncidentCode(message);
  if(incidentCode){
   const halted=await haltOnExchangeIncident(ownerId,String(order.account_id),
    clientOrderId,incidentCode);
   return {ok:false,code:halted?
    "EXECUTION_INCONSISTENCY_ACCOUNT_PAUSED":"INCIDENT_HALT_UNCONFIRMED"} as const;
  }
  return {ok:false,code:"RECONCILIATION_UNAVAILABLE"} as const;
 }
}
