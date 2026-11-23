/**
 * VETO Charts · Exchange Command.
 * Honest capability states: 3 testnet Spot adapters, mainnet account reads,
 * separate Binance managed-trading gates, other venues roadmap.
 * Never infer per-account order permission from a server-wide host flag.
 */
import {useCallback,useEffect,useMemo,useRef,useState,type CSSProperties} from "react";
import {Activity,AlertCircle,ArrowRight,Check,CheckCircle2,ChevronDown,
 CircleHelp,Clock3,Copy,KeyRound,Link2,Lock,LockKeyhole,PauseCircle,
 PlugZap,RefreshCw,Search,Shield,ShieldAlert,ShieldCheck,ShieldOff,Trash2,
 Wallet,Waypoints,X,FlaskConical} from "lucide-react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {VetoChartsPerpetualPreview} from "./veto-charts-perpetual-preview";
import "./veto-charts-live-trading-lab.css";

type Venue="binance"|"bybit"|"okx";
type Connection={id:string;venue:Venue;mode:"testnet"|"live";status:string;
 created_at:string;updated_at?:string};
type LedgerOrder={
 account_id:string;client_order_id:string;venue:Venue;mode:"testnet"|"live";
 symbol:string;side:"BUY"|"SELL";quantity:string|number;
 limit_price:string|number;state:string;executed_quantity:string|number|null;
 created_at:string;updated_at:string;
};
type ExecutionIncident={
 account_id:string;client_order_id:string;code:string;
 occurrences:number;first_seen:string;last_seen:string;
};
type PilotPreview={symbol:string;side:"BUY"|"SELL";quantity:string;limitPrice:string;
 clientOrderId:string;expiresAt:number;confirmation:string};
type AutomationMandate={accountId:string;product:"veto"|"helix";symbol:string;
 maxNotional:number;dailyNotional:number;status:"CONSENT_RECORDED"|"STOPPED"};
type ApiResult={ok:boolean;tradingAuthorized?:false;enrollmentAvailable?:boolean;mandate?:AutomationMandate|null;code?:string;accounts?:Connection[];orders?:LedgerOrder[];
 pendingHistoryTruncated?:boolean;testnetOperatorAccess?:boolean;mainnetPilotEnabled?:boolean;pilot?:PilotPreview;
 incidents?:ExecutionIncident[];
 account?:{id:string;status:string};clientOrderId?:string;
 exchangeOrderId?:string|null;notionalUsdt?:number;
 quotedBid?:number;quotedAsk?:number;note?:string;
 quote?:{symbol:string;bid:number;ask:number;observedAt:number};
 suggestion?:{quantity:string;limitPrice:string;targetUsdt:"20"}|null;
 balances?:{venue:Venue;symbol:string;freeBase:string;freeUsdt:string;observedAt:number};
 status?:{state:string;executedQuantity:string|null};
 source?:string};
type Intent={venue:Venue;mode:"testnet";symbol:string;side:"BUY"|"SELL";
 quantity:string;limitPrice:string;clientOrderId:string;decisionId:string};
type CatalogEntry={id:string;name:string;description:string;mark:string;
 ready:boolean;accent:string;short:string};
const CATALOG:CatalogEntry[]=[
 {id:"binance",name:"Binance",description:"Spot · IOC",mark:"binance",ready:true,accent:"#F0B90B",short:"BN"},
 {id:"bybit",name:"Bybit",description:"Spot · IOC",mark:"bybit",ready:true,accent:"#F6A500",short:"BY"},
 {id:"okx",name:"OKX",description:"Spot · IOC",mark:"okx",ready:true,accent:"#F4F4F5",short:"OK"},
 {id:"hyperliquid",name:"Hyperliquid",description:"Public address",mark:"hyperliquid",ready:false,accent:"#50D2C1",short:"HL"},
 {id:"kraken",name:"Kraken",description:"Spot API",mark:"kraken",ready:false,accent:"#8B75FF",short:"KR"},
 {id:"coinbase",name:"Coinbase",description:"Advanced Trade",mark:"coinbase",ready:false,accent:"#4C89FF",short:"CB"},
 {id:"kucoin",name:"KuCoin",description:"Spot API",mark:"kucoin",ready:false,accent:"#24AE8F",short:"KU"},
 {id:"gate",name:"Gate.io",description:"Spot API",mark:"gate",ready:false,accent:"#477CF7",short:"GT"},
 {id:"bitget",name:"Bitget",description:"Spot API",mark:"bitget",ready:false,accent:"#6EE7DE",short:"BG"},
 {id:"mexc",name:"MEXC",description:"Spot API",mark:"",ready:false,accent:"#4C9CFF",short:"MX"},
];
const RU_ERRORS:Record<string,string>={
 AUTOMATION_PRODUCT_ACCESS_REQUIRED:"Для HELIX Private требуется подтверждённое членство.",
 AUTOMATION_ENROLLMENT_UNAVAILABLE:"Сервер ещё не открыл настройку автоторговли.",
 AUTOMATION_STOP_UNAVAILABLE:"Отзыв согласия не подтверждён. Проверьте состояние подключения.",
 INVALID_AUTOMATION_TERMS:"Укажите пару, допустимые лимиты и подтвердите согласие.",
 SPOT_PILOT_APPROVAL_NOT_AVAILABLE:"Допуск не найден, истёк или уже использован. Если отправка уже была, проверьте журнал.",
 SPOT_PILOT_CONFIRMATION_MISMATCH:"Параметры допуска изменились. Загрузите заявку заново.",
 MAINNET_TRADE_KEY_NOT_VERIFIED:"Биржа не подтвердила торговое разрешение ключа для выбранного рынка.",
 FUTURES_ACCOUNT_UNVERIFIED:"Binance не подтвердил баланс USDⓈ-M Futures.",
 BOT_TRADE_IDENTITY_IN_USE:"Этот биржевой аккаунт уже привязан к другому подключению.",
 MAINNET_PILOT_DISABLED_OR_INVALID:"Проверьте код допуска и доступ к исполнению.",
 SPOT_PILOT_RESERVATION_NOT_CREATED:"Новый резерв не подтверждён. Сначала проверьте журнал.",
 MAINNET_VENUE_UNSUPPORTED:"Подключение Mainnet для этой биржи пока недоступно.",
 READ_ONLY_PERMISSION_REQUIRED:"API-ключ должен быть только для чтения, с ограничением по IP. Отключите торговлю, переводы и вывод.",
 ACCOUNT_ID_MISMATCH:"UID биржи не совпадает с владельцем API-ключа.",
 MAINNET_CONNECTION_EXISTS:"Подключение Mainnet уже существует. Чтобы сменить ключ, сначала удалите старый.",
 EXCHANGE_ACCOUNT_UNAVAILABLE:"Сервер не смог подтвердить доступ к Mainnet. Проверьте ключ и список разрешённых IP.",
 BALANCE_UNVERIFIED:"Биржа не подтвердила данные счёта.",
 VAULT_UNAVAILABLE:"Безопасное хранилище пока не настроено на сервере Charts.",
 TRADING_DISABLED:"Testnet исполнение выключено сервером.",
 ACCOUNT_NOT_AVAILABLE:"Тестовый аккаунт недоступен или приостановлен.",
 ACCOUNT_NOT_APPROVED:"Подключение не разрешено для исполнения.",
 EXCHANGE_CREDENTIALS_NOT_VERIFIED:"Ключи не прошли проверку на тестовой бирже. Проверьте testnet-окружение и права.",
 VAULT_STORE_UNAVAILABLE:"Не удалось надёжно сохранить защищённое подключение.",
 QUOTE_UNAVAILABLE:"Нет свежей котировки выбранной биржи.",
 QUOTE_STALE_OR_INVALID:"Котировка устарела — обновите цену.",
 PRICE_OUTSIDE_GUARD:"Цена вышла за допустимое отклонение — обновите котировку.",
 ORDER_NOTIONAL_OUTSIDE_LIMIT:"Допустимый объём теста: от $5 до $25 на ордер.",
 DAILY_LIMIT:"Дневной лимит тестов $100 достигнут.",
 PENDING_ORDER_RECONCILIATION_REQUIRED:"У вас уже есть незавершённый тестовый ордер. Сверьте его в журнале перед новой отправкой — в том числе на другой бирже.",
 PENDING_ORDER_GATE_UNAVAILABLE:"Безопасная атомарная проверка незавершённых ордеров ещё не активирована в базе Charts. Отправка новых тестовых сделок заблокирована.",
 RESERVATION_RELEASE_UNCONFIRMED:"Ордер НЕ отправлялся на биржу, но завершение резерва в журнале не подтверждено. Не отправляйте новый — сверьте тот же ID в истории.",

 COOLDOWN:"Подождите не менее 20 секунд между ордерами.",
 DUPLICATE:"Этот идентификатор ордера уже использован. Проверьте историю.",
 SUBMISSION_UNKNOWN_RECONCILE_FIRST:"Статус неизвестен. Не отправляйте повторно — сначала сверка.",
 PRE_SUBMIT_PRICE_OR_ACCOUNT_GUARD:"Цена изменилась или подключение остановлено. Ордер не отправлен.",
 REVOCATION_UNAVAILABLE:"Не удалось отозвать сохранённый ключ. Повторите позднее.",
 PAUSE_REQUIRED:"Подключение изменило состояние. Сначала остановите торговлю, затем удалите ключ.",
 CONCURRENT_STATE_CHANGED:"Состояние подключения изменилось во время проверки. Повторите после сверки.",
 ACCOUNT_NOT_FOUND:"Подключение отсутствует. Обновите список.",
 ALREADY_REVOKED:"Ключ уже удалён из VETO. Проверьте его отзыв на самой бирже.",
 RECONCILE_BEFORE_KEY_ERASURE:"Аккаунт поставлен на паузу. Остались незавершённые ордера — сначала сверьте их, затем удалите ключ.",
 ACCOUNT_PAUSED_OR_NOT_APPROVED:"Подключение остановлено до отправки ордера. Биржевой запрос не выполнен.",
 DISPATCH_CLAIM_UNKNOWN_RECONCILE:"Неизвестен статус резервирования. Повторная отправка запрещена — откройте журнал и проверьте.",
 ORDER_ALREADY_DISPATCHED_OR_TERMINAL:"Операция уже отправлялась или завершена. Используйте журнал и сверку.",
 PREFLIGHT_EXPIRED_AFTER_CLAIM:"Котировка или баланс устарели до отправки. Ордер не отправлен.",
 RESERVATION_AWAITING_DISPATCH_WINDOW:"Запрос ещё находится в защищённом окне резервирования. Подождите и сверяйте этот же ID; не отправляйте новый ордер.",
 RESERVATION_RECOVERY_UNAVAILABLE:"База временно не может проверить старый резерв. Сделки не повторяются.",
 RESERVATION_RECOVERY_CONFLICT:"Резерв изменился во время проверки. Проверьте статус ещё раз.",
 EXCHANGE_KEY_CHANGED:"Ключ изменился — отправка заблокирована.",
 LIVE_CONNECTION_REQUIRES_SERVER_AUTHORITY:"Реальные ключи можно будет подключить только после серверной проверки и допуска.",
 KEY_ROTATION_BLOCKED_OPEN_ORDERS:"Сначала сверьте все неопределённые ордера, затем меняйте ключ.",
 KEY_ROTATION_GATE_UNAVAILABLE:"Безопасная транзакционная смена ключа ещё не активирована на сервере. Прежний ключ сохранён. Не пытайтесь обойти блокировку.",
 KEY_ROTATION_DENIED:"Смена ключа отклонена серверным контролем безопасности. Проверьте статус подключения.",
 CONNECTION_CHANGED:"Состояние или ключ подключения изменились. Обновите список и повторите после сверки ордеров.",
 MODE_NOT_CERTIFIED:"Смена реальных API-ключей запрещена до отдельной сертификации.",

 UNRESOLVED_EXCHANGE_INCIDENT:"Зафиксирован конфликт биржи и журнала. Подключение заблокировано до проверки оператором.",
 UNRESOLVED_INCIDENT_REQUIRES_REVIEW:"Обнаружен неразрешённый инцидент исполнения. Ключ сохраняется, торговля остановлена; требуется разбор оператором.",
 INCIDENT_LEDGER_UNAVAILABLE:"Не удалось проверить аварийные инциденты исполнения. Доступ к торгам заблокирован.",
 EXECUTION_INCONSISTENCY_ACCOUNT_PAUSED:"Обнаружено расхождение исполнения: VETO остановил подключение. Не повторяйте сделки до проверки.",
 INCIDENT_HALT_UNCONFIRMED:"Обнаружено расхождение исполнения, но запись аварийного стопа не подтверждена. Новые операции запрещены; свяжитесь с оператором.",
 ORDER_STATE_UNAVAILABLE:"Нельзя проверить незавершённые ордера. Замена ключа заблокирована.",
 RATE_LIMITED:"Слишком много запросов. Повторите позже.",
 RATE_LIMIT_UNAVAILABLE:"Защита частоты запросов недоступна. Операция заблокирована.",
 ACCOUNT_BALANCE_UNAVAILABLE:"Биржа не подтвердила свободный спотовый баланс. Ордер блокируется.",
 ACCOUNT_BALANCE_STALE:"Баланс устарел. Запросите его заново.",
 INSUFFICIENT_USDT_BALANCE:"Недостаточно свободных USDT с резервом на комиссии.",
 INSUFFICIENT_BASE_BALANCE:"Недостаточно свободной базовой валюты.",
 MARKET_RULES_INVALID:"Биржа вернула некорректные ограничения инструмента.",
 MARKET_RULES_STALE:"Ограничения рынка устарели, повторите проверку.",
 VENUE_FILTERS_MISSING:"Биржа не вернула обязательные параметры размера и цены.",
 INVALID_PRICE_TICK:"Цена не соответствует шагу цены биржи.",
 INVALID_QUANTITY_STEP:"Количество не соответствует шагу объёма биржи.",
 BELOW_MIN_QUANTITY:"Объём ниже минимума биржи.",
 ABOVE_MAX_QUANTITY:"Объём выше максимума биржи.",
 BELOW_VENUE_MIN_NOTIONAL:"Сумма ниже минимальной суммы ордера на бирже.",
 ABOVE_VENUE_MAX_NOTIONAL:"Сумма выше максимума биржи.",
 AUTH_REQUIRED:"Войдите в подтверждённый Charts-аккаунт.",
 AUTH_UNAVAILABLE:"Не удалось проверить сессию Charts.",
 EXCHANGE_API_UNAVAILABLE:"Сервис подключения бирж временно не отвечает. Повторите запрос позже.",
 SERVICE_UNAVAILABLE:"Не удалось выполнить операцию. Попробуйте позже.",
 LEDGER_UNAVAILABLE:"Журнал ордеров не готов. Торговля заблокирована.",
};
const MAINNET_EN_ERRORS:Record<string,string>={
 READ_ONLY_PERMISSION_REQUIRED:"Use a read-only exchange key with IP restrictions. Disable trading, transfers and withdrawals.",
 ACCOUNT_ID_MISMATCH:"The exchange UID does not match the account behind the key.",
 MAINNET_CONNECTION_EXISTS:"Remove the existing Mainnet connection before replacing its key.",
 EXCHANGE_ACCOUNT_UNAVAILABLE:"Could not verify Mainnet access. Check the key and its IP allowlist.",
 BALANCE_UNVERIFIED:"The exchange did not confirm the account data.",
};
const VENUE=(v:string):v is Venue=>v==="binance"||v==="bybit"||v==="okx";
const TESTNET_HELP:Record<Venue,{url:string;label:string}>={
 binance:{url:"https://testnet.binance.vision/",label:"Binance Spot Testnet"},
 bybit:{url:"https://testnet.bybit.com/app/user/api-management",label:"Bybit Testnet API"},
 okx:{url:"https://www.okx.com/docs-v5/en/",label:"OKX Demo Trading guide"},
};
const client=vetoChartsSupabase();
const t=(ru:boolean,a:string,b:string)=>ru?a:b;
const safeError=(v:unknown,ru:boolean)=>{
 const candidate=v instanceof Error?v.message:"SERVICE_UNAVAILABLE";
 // Remote/API failures must never be rendered verbatim: unexpected messages
 // can contain upstream URLs, identifiers or internal error details.
 const code=Object.prototype.hasOwnProperty.call(RU_ERRORS,candidate)?
  candidate:"SERVICE_UNAVAILABLE";
 return ru?(RU_ERRORS[code]??"Операция недоступна. Проверьте статус подключения и повторите позже."):
  code==="SERVICE_UNAVAILABLE"?"The exchange request is unavailable.":
  MAINNET_EN_ERRORS[code]??code.replaceAll("_"," ").toLowerCase();
};
async function requestExchange(body?:Record<string,unknown>,view?:"automation"):Promise<ApiResult>{
 if(!client)throw Error("AUTH_UNAVAILABLE");
 const {data:{session},error}=await client.auth.getSession();
 if(error||!session?.access_token)throw Error("AUTH_REQUIRED");
 const response=await fetch(view==="automation"?"/api/charts-live?view=automation":"/api/charts-live",{
  method:body?"POST":"GET",credentials:"same-origin",cache:"no-store",
  headers:{"Authorization":"Bearer "+session.access_token,
   ...(body?{"Content-Type":"application/json"}:{})},
  ...(body?{body:JSON.stringify(body)}:{}),
 });
 const payload:unknown=await response.json().catch(()=>null);
 if(!payload||typeof payload!=="object"||Array.isArray(payload))
  throw Error("EXCHANGE_API_UNAVAILABLE");
 return payload as ApiResult;
}
function VenueMark({entry}:{entry:CatalogEntry}){
 return <span className="vc-ex-mark" style={{"--vc-ex-accent":entry.accent} as CSSProperties}>
  {entry.mark?<img src={`/assets/exchanges/${entry.mark}.svg`} alt="" width={29} height={29}
   loading="lazy" decoding="async"/>:<b aria-hidden="true">{entry.short}</b>}
 </span>;
}
export function VetoChartsLiveTradingLab({ru=true,onOpenPaper,onOpenHyperliquid}:{
 ru?:boolean;onOpenPaper?:()=>void;onOpenHyperliquid?:()=>void;
}){
 const [section,setSection]=useState<"connections"|"orders">("connections");
 const [sandbox,setSandbox]=useState(false);
 const [pilotEnabled,setPilotEnabled]=useState(false);
 const [pilotApprovalId,setPilotApprovalId]=useState("");
 const [pilotPreview,setPilotPreview]=useState<PilotPreview|null>(null);
 const [liveOrders,setLiveOrders]=useState<LedgerOrder[]>([]);
 const [pilotOrderId,setPilotOrderId]=useState("");
 const [selected,setSelected]=useState<Venue>("binance");
 const [connections,setConnections]=useState<Connection[]>([]);
 const [orderHistory,setOrderHistory]=useState<LedgerOrder[]>([]);
 const [visibleOrders,setVisibleOrders]=useState(30);
 const [pendingHistoryTruncated,setPendingHistoryTruncated]=useState(false);
 const [executionIncidents,setExecutionIncidents]=useState<ExecutionIncident[]>([]);
 const [listState,setListState]=useState<"loading"|"ready"|"unavailable">("loading");
 const [search,setSearch]=useState("");
 const [panelOpen,setPanelOpen]=useState(false);
 const [connectionMode,setConnectionMode]=useState<"testnet"|"mainnet">("testnet");
 const [accountUid,setAccountUid]=useState("");
 const [automation,setAutomation]=useState<ApiResult|null>(null);
 const [enrollAutomation,setEnrollAutomation]=useState(false);
 const [enrollFutures,setEnrollFutures]=useState(false);
 const [automationConsent,setAutomationConsent]=useState(false);
 const [automationProduct,setAutomationProduct]=useState<"veto"|"helix">("veto");
 const [automationSymbol,setAutomationSymbol]=useState("BTCUSDT");
 const [automationOrderLimit,setAutomationOrderLimit]=useState("15");
 const [automationDayLimit,setAutomationDayLimit]=useState("25");
 const [key,setKey]=useState("");
 const [secret,setSecret]=useState("");
 const [passphrase,setPassphrase]=useState("");
 const [revokeId,setRevokeId]=useState<string|null>(null);
 const [accountId,setAccountId]=useState("");
 const [symbol,setSymbol]=useState("BTCUSDT");
 const [side,setSide]=useState<"BUY"|"SELL">("BUY");
 const [qty,setQty]=useState("");
 const [limitPrice,setLimitPrice]=useState("");
 const [marketQuote,setMarketQuote]=useState<ApiResult["quote"]|null>(null);
 const [accountBalances,setAccountBalances]=useState<ApiResult["balances"]|null>(null);
 const [preview,setPreview]=useState<Intent|null>(null);
 const [confirm,setConfirm]=useState(false);
 const [lastOrderId,setLastOrderId]=useState("");
 const [lastStatus,setLastStatus]=useState<ApiResult["status"]|null>(null);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [error,setError]=useState("");
 const lock=useRef(false);
 const selectedEntry=CATALOG.find(e=>e.id===selected)!;
 const isMainnet=connectionMode==="mainnet";
 const pilotAccount=pilotEnabled
  ?connections.find(c=>c.venue==="binance"&&c.mode==="live"&&c.status==="LIVE_APPROVED")
  :undefined;
 const mainnetStatus=listState!=="ready"?"UNVERIFIED":
  pilotAccount?"PILOT":pilotEnabled?"GATED":"OFF";
 const readyConnections=useMemo(()=>connections.filter(c=>c.mode==="testnet"&&c.status!=="REVOKED"),[connections]);
 const active=readyConnections.find(c=>c.id===accountId&&c.status==="TESTNET_ACTIVE")??null;
 const visible=CATALOG.filter(c=>c.id!=="hyperliquid"&&c.name.toLowerCase().includes(search.trim().toLowerCase()));
 const clearSensitive=()=>{setKey("");setSecret("");setPassphrase("");setAccountUid("");setAutomationConsent(false);};
 const clearPreview=()=>{setPreview(null);setConfirm(false);setMarketQuote(null);};
 const refresh=useCallback(async()=>{
  const [result,automationStatus]=await Promise.all([
   requestExchange(),requestExchange(undefined,"automation").catch(()=>null),
  ]);
  setAutomation(automationStatus?.ok?automationStatus:null);
  if(!result.ok)throw Error(result.code??"VAULT_UNAVAILABLE");
  const list=(result.accounts??[]).filter(c=>VENUE(c.venue)&&(c.mode==="testnet"||c.mode==="live"));
  setConnections(list);
  setSandbox(result.testnetOperatorAccess===true);
  setPilotEnabled(result.mainnetPilotEnabled===true);
  setLiveOrders((result.orders??[]).filter(o=>o.mode==="live"&&VENUE(o.venue)));
  setOrderHistory((result.orders??[]).filter(o=>o.mode==="testnet"&&VENUE(o.venue)));
  setPendingHistoryTruncated(result.pendingHistoryTruncated===true);
  setExecutionIncidents(result.incidents??[]);
  setListState("ready");
  setAccountId(previous=>list.some(c=>c.mode==="testnet"&&c.id===previous&&c.status!=="REVOKED")
   ?previous:list.find(c=>c.mode==="testnet"&&c.status==="TESTNET_ACTIVE")?.id??
    list.find(c=>c.mode==="testnet"&&c.status==="PAUSED")?.id??"");
 },[]);
 useEffect(()=>{
  let current=true;
  void refresh().catch(e=>{if(current){setListState("unavailable");setError(safeError(e,ru));}});
  return()=>{current=false;};
 },[refresh,ru]);
 const perform=async(cb:()=>Promise<void>)=>{
  if(lock.current)return;
  lock.current=true;setBusy(true);setError("");setMessage("");
  try{await cb();}catch(e){setError(safeError(e,ru));}
  finally{lock.current=false;setBusy(false);}
 };
 const openVenue=(entry:CatalogEntry,mode:"testnet"|"mainnet"="testnet")=>{
  if(!entry.ready||(mode==="testnet"&&!sandbox))return;
  setSelected(entry.id as Venue);setConnectionMode(mode);setEnrollAutomation(false);setEnrollFutures(false);
  clearSensitive();setPanelOpen(true);setError("");setMessage("");
 };
 const connect=()=>void perform(async()=>{
  try{
   if(!key||!secret||(isMainnet&&!accountUid)||(selected==="okx"&&!passphrase))
    throw Error("CREDENTIALS_REQUIRED");
   const result=await requestExchange(isMainnet&&enrollFutures
    ?{action:"connect-binance-futures-trade",venue:selected,accountUid,apiKey:key,apiSecret:secret}
    :isMainnet&&enrollAutomation
    ?{action:"enroll-spot-automation",venue:selected,accountUid,apiKey:key,apiSecret:secret,
      consent:automationConsent,product:automationProduct,symbol:automationSymbol,
      maxNotional:Number(automationOrderLimit),dailyNotional:Number(automationDayLimit)}
    :isMainnet
    ?{action:"connect-mainnet-readonly",venue:selected,accountUid,apiKey:key,apiSecret:secret,
      ...(selected==="okx"?{passphrase}:{})}
    :{action:"connect",venue:selected,mode:"testnet",
    credentials:{apiKey:key,apiSecret:secret,
     ...(selected==="okx"?{passphrase}:{}),
    }});
   if(!result.ok)throw Error(result.code??"CONNECT_FAILED");
   await refresh();
   setPanelOpen(false);
   setMessage(enrollFutures
    ?t(ru,"Торговые права USDⓈ-M подтверждены. Настрой мандат в VETO Bots.","USDⓈ-M trading permissions verified. Configure your mandate in VETO Bots.")
    :enrollAutomation
    ?t(ru,"Согласие сохранено. Ожидается допуск стратегии.","Consent saved. Strategy release pending.")
    :isMainnet
    ?t(ru,selectedEntry.name+" Mainnet подключён для чтения.",selectedEntry.name+" Mainnet connected for reading.")
    :t(ru,"Тестовое подключение успешно сохранено.","Testnet connection saved."));
  }finally{clearSensitive();}
 });
 const stopAutomation=(id:string)=>void perform(async()=>{
  const result=await requestExchange({action:"stop-spot-automation",accountId:id});
  if(!result.ok)throw Error(result.code??"AUTOMATION_STOP_UNAVAILABLE");
  await refresh();
  setMessage(t(ru,"Согласие отозвано. Уже отправленные заявки остаются в журнале.",
   "Consent revoked. Existing submissions remain in the order ledger."));
 });
 const pause=(id:string)=>void perform(async()=>{
  const r=await requestExchange({action:"pause",accountId:id});
  if(!r.ok)throw Error(r.code??"PAUSE_DENIED");
  clearPreview();await refresh();
  setMessage(t(ru,"Новые ордера заблокированы. Уже отправленные ордера не отменены.",
   "New orders blocked. Existing orders were not cancelled."));
 });
 const revoke=(id:string)=>void perform(async()=>{
  const r=await requestExchange({action:"revoke",accountId:id});
  if(!r.ok){
   // The server paused the account and retained its key for reconciliation.
   if(["RECONCILE_BEFORE_KEY_ERASURE",
       "UNRESOLVED_INCIDENT_REQUIRES_REVIEW"].includes(r.code??""))
    await refresh();
   throw Error(r.code??"REVOCATION_UNAVAILABLE");
  }
  setRevokeId(null);clearPreview();await refresh();
  setMessage(t(ru,"Ключ удалён из VETO. Отзовите его также на бирже.",
   "Credential removed from VETO. Revoke it at the exchange too."));
 });
 const getQuote=()=>void perform(async()=>{
  if(!active)throw Error("ACCOUNT_NOT_AVAILABLE");
  clearPreview();
  const r=await requestExchange({action:"quote",accountId:active.id,symbol,side});
  if(!r.ok||!r.quote)throw Error(r.code??"QUOTE_UNAVAILABLE");
  setMarketQuote(r.quote);
  if(r.suggestion){
   setQty(r.suggestion.quantity);
   setLimitPrice(r.suggestion.limitPrice);
   setMessage(t(ru,
    "Биржа подтвердила шаг цены и объёма. Предложен тестовый ордер примерно на $20; проверьте перед отправкой.",
    "Venue tick and lot sizes checked. A ~$20 test order is suggested; review before sending."));
  }else{
   setQty("");
   setLimitPrice(String(side==="BUY"?r.quote.ask:r.quote.bid));
   setMessage(t(ru,
    "Котировка получена, но биржа не позволила подобрать безопасный объём. Ордер не подготовлен.",
    "Quote received, but no safe quantity could be suggested. Order is not prepared."));
  }
 });
 const getBalances=()=>void perform(async()=>{
  if(!active)throw Error("ACCOUNT_NOT_AVAILABLE");
  setAccountBalances(null);
  const r=await requestExchange({action:"balance",accountId:active.id,symbol});
  if(!r.ok||!r.balances)throw Error(r.code??"ACCOUNT_BALANCE_UNAVAILABLE");
  setAccountBalances(r.balances);
  setMessage(t(ru,"Свободный спотовый баланс получен от биржи.",
   "Available spot balance received from exchange."));
 });
 const verifyOrder=()=>void perform(async()=>{
  if(!active)throw Error("ACCOUNT_NOT_AVAILABLE");
  const intent:Intent={venue:active.venue,mode:"testnet",symbol,side,
   quantity:qty,limitPrice,
   clientOrderId:"veto_"+crypto.randomUUID().replaceAll("-","").slice(0,20),
   // Manual test only. NOT a server-certified research decision.
   decisionId:crypto.randomUUID()};
  const r=await requestExchange({action:"preview",accountId:active.id,intent});
  if(!r.ok)throw Error(r.code??"PREVIEW_DENIED");
  setPreview(intent);setConfirm(false);
  setMessage(t(ru,"Риск-проверка пройдена. Это только предварительный просмотр.",
   "Risk preview passed. No order has been sent."));
 });
 const submit=()=>void perform(async()=>{
  if(!confirm||!preview||!active||preview.venue!==active.venue)
   throw Error("CONFIRMATION_REQUIRED");
  const intent=preview;setPreview(null);setConfirm(false);
  // ID retained even on timeout. Never auto-retry.
  setLastOrderId(intent.clientOrderId);setLastStatus(null);
  const r=await requestExchange({action:"submit",accountId:active.id,intent});
  // Do not lose the durable ID on a rejected or uncertain submission.
  // Ledger recovery remains available after a browser restart.
  try{await refresh();}catch{/** error still handled above; journal can be reloaded */}
  if(!r.ok&&r.code!=="SUBMISSION_UNKNOWN_RECONCILE_FIRST"&&
     r.code!=="DISPATCH_CLAIM_UNKNOWN_RECONCILE")
   throw Error(r.code??"SUBMISSION_FAILED");
  setMessage((r.code==="SUBMISSION_UNKNOWN_RECONCILE_FIRST"||r.code==="DISPATCH_CLAIM_UNKNOWN_RECONCILE")?
   t(ru,"Неизвестен статус. Не повторяйте отправку — нажмите «Сверить».",
    "Submission unknown. Do not retry — reconcile first."):
   t(ru,"Биржа приняла запрос. Исполнение ещё не подтверждено.",
    "Exchange acknowledged the request. Fill not confirmed."));
 });
 const inspectPilot=()=>void perform(async()=>{
  if(!pilotAccount)return;
  setPilotPreview(null);
  const result=await requestExchange({action:"preview-mainnet-pilot",accountId:pilotAccount.id,
   approvalId:pilotApprovalId.trim()});
  if(!result.ok||!result.pilot)throw Error(result.code??"SPOT_PILOT_APPROVAL_NOT_AVAILABLE");
  setPilotPreview(result.pilot);
 });
 const sendPilot=()=>void perform(async()=>{
  if(!pilotAccount||!pilotPreview||pilotPreview.expiresAt<=Date.now())
   throw Error("SPOT_PILOT_APPROVAL_NOT_AVAILABLE");
  const order=pilotPreview;
  setPilotPreview(null);
  setPilotOrderId(order.clientOrderId);
  const result=await requestExchange({action:"execute-mainnet-pilot",accountId:pilotAccount.id,
   approvalId:pilotApprovalId.trim(),confirmation:order.confirmation});
  try{await refresh();}catch{/* The known order ID remains available for reconciliation. */}
  if(!result.ok)throw Error(result.code??"SUBMISSION_UNKNOWN_RECONCILE_FIRST");
  setMessage(t(ru,"Биржа приняла заявку. Проверьте исполнение в журнале.",
   "The venue acknowledged the order. Check its fill in the ledger."));
 });
 const reconcile=(orderId:string,sourceAccountId:string)=>void perform(async()=>{
  if(!orderId||!connections.some(c=>c.id===sourceAccountId&&c.status!=="REVOKED"))
   throw Error("ORDER_ID_REQUIRED");
  // Paused accounts remain eligible for reconciliation.
  const r=await requestExchange({action:"reconcile",accountId:sourceAccountId,
   clientOrderId:orderId});
  if(!r.ok)throw Error(r.code??"RECONCILIATION_UNAVAILABLE");
  setLastOrderId(orderId);
  setLastStatus(r.status??null);
  await refresh();
  const outcome=r.source==="NEVER_DISPATCHED_LOCALLY"?
   t(ru,"Резерв закрыт: биржевой запрос не отправлялся.",
    "Reservation closed: no exchange order was sent."):
   r.source==="PERSISTED_NON_REGRESSING_OBSERVATION"||
   r.source==="PERSISTED_TERMINAL_OBSERVATION"?
   t(ru,"Показан подтверждённый журналом статус. Ответ биржи мог быть устаревшим.",
    "Showing the persisted ledger state; the provider snapshot may be stale."):
   r.status?.state==="UNKNOWN"?
   t(ru,"Биржа не подтвердила исполнение. Не повторяйте отправку.",
    "Exchange outcome remains unknown. Never resubmit this order."):
   t(ru,"Статус сверён с биржей и сохранён в журнале.",
    "Exchange status reconciled and persisted in the ledger.");
  setMessage(outcome);
 });
 const chosenConnection=readyConnections.find(c=>c.venue===selected);
 const money=marketQuote?new Intl.NumberFormat("en-US",{maximumFractionDigits:5}).format(
  side==="BUY"?marketQuote.ask:marketQuote.bid):null;
 return <div className="vc-exchange-hub" data-veto-exchange-hub>
  <header className="vc-ex-hero">
   <div className="vc-ex-hero-top"><span className="vc-ex-eyebrow"><Waypoints size={15}/> VETO / EXCHANGE HUB</span>
    <span className="vc-ex-live-off"><Lock size={12}/> {mainnetStatus==="PILOT"?"BINANCE SPOT PILOT":mainnetStatus==="GATED"?"LIVE · ACCOUNT GATE":mainnetStatus==="OFF"?"LIVE ORDERS OFF":"LIVE STATUS UNKNOWN"}</span></div>
   <div className="vc-ex-hero-main"><div>
    <h2>{t(ru,"Подключения бирж. Единый центр управления.","Supported exchanges. One command center.")}</h2>
    <p>{pilotAccount?t(ru,"Проверьте условия согласованной заявки и подтвердите отправку.",
     "Review the approved order and confirm its submission."):
     sandbox?t(ru,"Подключения, доступ и контроль исполнения — в одном месте. Тестовые Spot-адаптеры проходят отдельную QA. Основной торговый допуск зависит от статуса сервера, счёта, рынка и каждого ордера.",
     "Connections, access and execution control in one place. Spot testnet adapters have separate QA. Mainnet execution depends on server, account, market and per-order authorization."):
     t(ru,"Подключите счёт для чтения данных. Торговля Mainnet не разрешается автоматически: нужны проверенный ключ, стратегия, лимиты риска и отдельный допуск.",
      "Connect an account for read-only access. Mainnet trading is not automatic: verified credentials, strategy, risk limits and a separate release are required.")}</p>
   </div><div className="vc-ex-orbit" aria-hidden="true"><span/><span/><span/><Shield size={30}/></div></div>
   {sandbox&&<div className="vc-ex-metrics">
    <div><strong>03</strong><span>{t(ru,"Тестовых адаптера","Testnet adapters")}</span></div>
    <div><strong>{listState==="ready"?readyConnections.filter(c=>c.status==="TESTNET_ACTIVE").length:"—"}</strong><span>{t(ru,"Активных подключений","Active testnet accounts")}</span></div>
    <div><strong>{mainnetStatus}</strong><span>{t(ru,"Исполнение Mainnet","Mainnet execution")}</span></div>
   </div>}
  </header>
  {executionIncidents.length>0&&<div className="vc-ex-incident-banner" role="alert">
   <ShieldAlert size={19}/>
   <div><strong>{t(ru,"Аварийная остановка подключения","Exchange execution safety halt")}</strong>
    <p>{t(ru,
      "Зафиксировано расхождение данных биржи и журнала VETO. Новые ордера для затронутых подключений заблокированы. Не меняйте ключи и не повторяйте сделки до расследования.",
      "An exchange / VETO ledger discrepancy was detected. New orders for affected accounts are blocked. Do not rotate keys or repeat orders before incident review.")}</p>
    <small>{executionIncidents.slice(0,3).map(a=>a.code+" · "+a.client_order_id).join(" | ")}</small>
   </div>
   <button type="button" disabled={busy} onClick={()=>void perform(refresh)}>
    <RefreshCw size={15}/>{t(ru,"Обновить","Refresh")}</button>
  </div>}
  <div className="vc-ex-toolbar">
   <nav className="vc-ex-switch" aria-label="Exchange areas">
    <button type="button" data-active={section==="connections"} aria-pressed={section==="connections"}
     onClick={()=>setSection("connections")}><Link2 size={16}/>{t(ru,"Подключения","Connections")}</button>
    {sandbox&&<button type="button" data-active={section==="orders"} aria-pressed={section==="orders"}
     onClick={()=>setSection("orders")}><FlaskConical size={16}/>{t(ru,"Тест исполнения","Order sandbox")}</button>}
   </nav>
   <span className="vc-ex-secure"><ShieldCheck size={15}/> {t(ru,"Изолировано от VETO Intelligence","Isolated from VETO Intelligence")}</span>
  </div>
  <details className="vc-ex-market-access" data-veto-exchange-capabilities>
   <summary>{t(ru,"Рынки и возможности бирж","Markets & exchange capabilities")} · Spot / Futures / Stocks / Gold / FX</summary>
   <div className="vc-ex-market-access-content">
    <p><strong>Binance</strong> — {t(ru,"крипто Spot и USDⓈ-M котировки; Mainnet для чтения; торговый допуск Spot/Futures индивидуальный и серверный.",
     "crypto Spot and USDⓈ-M quotes; read-only Mainnet; Spot/Futures execution requires per-account server approval.")}</p>
    <p><strong>Bybit / OKX</strong> — {t(ru,"подключение Mainnet для чтения, тестовые Spot-адаптеры; код Futures-ордеров существует, массовый торговый доступ не подтверждён.",
     "read-only Mainnet, Spot testnet adapters; Futures order code exists, broad customer execution is not certified.")}</p>
    <p><strong>Hyperliquid</strong> — {t(ru,"крипто-котировки и наблюдение по публичному адресу; это не подтверждение API-торговли через Exchange Hub.",
     "crypto market data and public-address observation; this does not authorize API trading in Exchange Hub.")}</p>
    <p><strong>{t(ru,"Другие биржи","Other venues")}</strong> — Kraken, Coinbase, KuCoin, Gate, Bitget, MEXC: {t(ru,"каталог и план разработки; ключи не принимаются.",
     "directory only, planned integrations; no API keys accepted.")}</p>
    <p><strong>Stocks / Gold / FX</strong> — {t(ru,"есть в каталоге VETO Markets как подготовленные модули или контекст; не выдаются за подключённого брокера и доступные LIVE-ордера.",
     "listed in VETO Markets as prepared modules or context; not presented as connected brokers or executable live orders.")} <a href="/markets">VETO Markets</a></p>
   </div>
  </details>
  {section==="connections"||!sandbox?<>
   <section className="vc-ex-connections" aria-label="Mainnet · Read only">
    <div className="vc-ex-heading"><div><h3>Mainnet · {t(ru,"Только чтение","Read only")}</h3>
     <p>{t(ru,"Подключите реальный счёт для просмотра баланса и позиций.","Connect a real exchange account to read balances and positions.")}</p></div></div>
    {listState==="unavailable"&&<p className="vc-ex-notice" role="status">
     {t(ru,"Подключение биржи сейчас недоступно.","Exchange connections are currently unavailable.")}
    </p>}
    <div className="vc-ex-account-list">{CATALOG.filter(entry=>entry.ready).map(entry=>{
     const connection=connections.find(c=>c.venue===entry.id&&c.mode==="live"&&c.status!=="REVOKED");
     const mandate=automation?.mandate?.accountId===connection?.id?automation?.mandate:null;
     return <article className="vc-ex-account" key={entry.id} aria-label={entry.name+" Mainnet"} data-mainnet-venue={entry.id}>
      <VenueMark entry={entry}/>
      <div className="vc-ex-account-name">
       <strong>{entry.name} Mainnet</strong>
       <small>{mandate?.status==="CONSENT_RECORDED"?t(ru,"Согласие сохранено · статус исполнения не подтверждён","Consent saved · execution unverified"):
        mandate?.status==="STOPPED"?t(ru,"Автоторговля остановлена","Automation stopped"):
        connection?.status==="LIVE_PENDING"?t(ru,"Ключ проверен · только чтение","Key verified · read only"):
        connection?t(ru,"Подключение требует сверки","Connection requires review"):
        t(ru,"Счёт не подключён","Account not connected")}</small>
      </div>
      <div className="vc-ex-account-actions">
       {mandate?.status==="CONSENT_RECORDED"&&<button type="button" disabled={busy}
        onClick={()=>stopAutomation(mandate.accountId)}><PauseCircle size={15}/>{t(ru,"Отозвать согласие","Revoke consent")}</button>}
       {connection
        ?<button type="button" className="vc-ex-quiet vc-ex-delete" disabled={busy||listState!=="ready"}
         aria-label={t(ru,"Удалить ","Remove ")+entry.name+" Mainnet"}
         onClick={()=>setRevokeId(connection.id)}><Trash2 size={16}/></button>
        :<button type="button" disabled={busy||listState!=="ready"} onClick={()=>openVenue(entry,"mainnet")}>
         <Link2 size={15}/>{t(ru,"Подключить Mainnet","Connect Mainnet")}</button>}
      </div>
     </article>;
    })}
     {onOpenHyperliquid&&<article className="vc-ex-account" data-mainnet-venue="hyperliquid">
      <VenueMark entry={CATALOG[3]!}/>
      <div className="vc-ex-account-name"><strong>Hyperliquid Mainnet</strong>
       <small>{t(ru,"Наблюдение по публичному адресу","Public address observation")}</small></div>
      <div className="vc-ex-account-actions"><a href="#charts-hyperliquid-mainnet" onClick={onOpenHyperliquid}>
       {t(ru,"Открыть наблюдение","Open observation")}</a></div>
     </article>}
    </div>
   </section>
   <section className="vc-ex-field-card" aria-label={t(ru,"Автоторговля Mainnet","Mainnet automation")}>
    <header><strong>{t(ru,"Автоторговля Mainnet","Mainnet automation")} · Binance Spot</strong></header>
    {automation?.mandate?<p>{automation.mandate.product==="helix"?"HELIX Private":"VETO Bots"} · {automation.mandate.symbol} ·
     {t(ru," до"," up to")} {automation.mandate.maxNotional} USDT {t(ru,"на ордер","per order")} · {automation.mandate.dailyNotional} USDT {t(ru,"в сутки","per day")}</p>:
     <p>{t(ru,"Выберите бота и лимиты. Сервер запрашивает отдельный допуск стратегии.",
       "Choose your bot and limits. The server requires a strategy release.")}</p>}
    {automation?.enrollmentAvailable&&!connections.some(c=>c.venue==="binance"&&c.mode==="live"&&c.status!=="REVOKED")?
     <div className="vc-ex-modal-actions">
      <button type="button" className="vc-ex-refresh" disabled={busy||listState!=="ready"}
       onClick={()=>{openVenue(CATALOG[0]!, "mainnet");setEnrollAutomation(true);}}>
       <KeyRound size={15}/>{t(ru,"Подключить торговый Spot","Connect Spot trading")}</button>
      <button type="button" className="vc-ex-refresh" disabled={busy||listState!=="ready"}
       onClick={()=>{openVenue(CATALOG[0]!, "mainnet");setEnrollFutures(true);}}>
       <KeyRound size={15}/>{t(ru,"Подключить USDⓈ-M Futures","Connect USDⓈ-M Futures")}</button>
     </div>:
     !automation?.mandate&&<small>{t(ru,"Настройка торгового ключа пока недоступна.","Trading key enrollment is currently unavailable.")}</small>}
   </section>
   <VetoChartsPerpetualPreview ru={ru} connections={connections} request={requestExchange}/>
   {pilotAccount&&<section className="vc-ex-field-card" aria-label="Binance Spot Pilot">
    <header><strong>Binance Spot Pilot · Mainnet</strong></header>
    <label>{t(ru,"Код допуска оператора","Operator approval code")}
     <input value={pilotApprovalId} maxLength={36} autoComplete="off" spellCheck={false}
      onChange={e=>{setPilotApprovalId(e.target.value);setPilotPreview(null);}}/>
    </label>
    <button type="button" className="vc-ex-refresh" disabled={busy||pilotApprovalId.trim().length!==36}
     onClick={inspectPilot}>{t(ru,"Проверить заявку","Review order")}</button>
    {pilotPreview&&<div className="vc-ex-existing">
     <span>{pilotPreview.symbol} · {pilotPreview.side} · {pilotPreview.quantity} × {pilotPreview.limitPrice} USDT · IOC</span>
     <button type="button" className="vc-ex-primary" disabled={busy||pilotPreview.expiresAt<=Date.now()}
      onClick={sendPilot}>{t(ru,"Подтвердить и отправить реальный ордер","Confirm and send real order")}</button>
    </div>}
    {pilotOrderId&&!liveOrders.some(o=>o.client_order_id===pilotOrderId)&&<button type="button"
     className="vc-ex-refresh" disabled={busy} onClick={()=>reconcile(pilotOrderId,pilotAccount.id)}>
     {t(ru,"Сверить последний ордер","Reconcile last order")} · {pilotOrderId}</button>}
   </section>}
   {liveOrders.length>0&&<section className="vc-ex-account-list" aria-label="Mainnet order ledger">
    <h3>{t(ru,"Журнал Mainnet","Mainnet order ledger")}</h3>
    {liveOrders.map(order=><article className="vc-ex-account" key={order.client_order_id}>
     <div className="vc-ex-account-name"><strong>{order.symbol} · {order.side} · {order.state}</strong>
      <small>{order.client_order_id}{order.executed_quantity!==null?" · "+order.executed_quantity:""}</small></div>
     {connections.some(c=>c.id===order.account_id&&c.status!=="REVOKED")&&<button type="button"
      className="vc-ex-refresh" disabled={busy} onClick={()=>reconcile(order.client_order_id,order.account_id)}>
      {t(ru,"Сверить","Reconcile")}</button>}
    </article>)}
   </section>}
   {sandbox&&<>
   <div className="vc-ex-heading">
    <div><span className="vc-ex-eyebrow">01 / VENUE DIRECTORY</span>
     <h3>{t(ru,"Выберите биржу","Choose your exchange")}</h3>
     <p>{t(ru,"Интеграции с тестовой торговлей отмечены отдельно. Остальные — в планах, подключение ключей для них не предлагается.",
      "Testnet execution adapters are marked separately. Other venues are planned, with no credential collection.")}</p>
    </div>
    <label className="vc-ex-search"><Search size={16}/><input type="search"
     placeholder={t(ru,"Поиск биржи","Search exchanges")} value={search}
     onChange={e=>setSearch(e.target.value)} aria-label={t(ru,"Поиск биржи","Search exchanges")}/></label>
   </div>
   <div className="vc-ex-directory">
    {visible.map(entry=>{
      const connection=readyConnections.find(c=>c.venue===entry.id);
      const enabled=entry.ready&&listState==="ready";
      return <button type="button" className="vc-ex-venue" key={entry.id} disabled={!entry.ready}
       onClick={()=>openVenue(entry)} aria-label={entry.name+" — "+(entry.ready?"Testnet":"Planned")}>
       <span className="vc-ex-venue-top"><VenueMark entry={entry}/>
        {entry.ready?<span className="vc-ex-mini-dot" aria-label="Testnet API supported"/>:
         <Clock3 size={14} className="vc-ex-dim"/>}</span>
       <strong>{entry.name}</strong>
       <small>{entry.description}</small>
       <span className={"vc-ex-venue-status "+(connection?.status==="TESTNET_ACTIVE"?"linked":"")}>
        {connection?.status==="TESTNET_ACTIVE"
         ?<><Check size={12}/>{t(ru,"Подключено","Connected")}</>:
         connection?.status==="PAUSED"
         ?<><PauseCircle size={12}/>{t(ru,"Пауза","Paused")}</>:
         entry.ready
         ?<>{enabled?t(ru,"Testnet · подключить","Testnet · connect"):
           t(ru,"Testnet · настройка","Testnet · setup")}<ArrowRight size={12}/></>
         :t(ru,"Скоро","Planned")}
       </span>
      </button>;
    })}
   </div>
   {visible.length===0&&<p className="vc-ex-empty">{t(ru,"Таких бирж в каталоге нет.","No matching venues.")}</p>}
   <section className="vc-ex-connections">
    <div className="vc-ex-heading"><div><span className="vc-ex-eyebrow">02 / YOUR CONNECTIONS</span>
     <h3>{t(ru,"Мои подключения","My connections")}</h3>
     <p>{t(ru,"Здесь отображаются только подтверждённые тестовые подключения из вашего Charts-аккаунта.",
      "Only your verified testnet accounts from the Charts server are shown.")}</p>
    </div><button className="vc-ex-refresh" type="button" disabled={busy||listState==="loading"}
     onClick={()=>void perform(refresh)}><RefreshCw size={15}/> {t(ru,"Обновить","Refresh")}</button></div>
    {listState==="unavailable"?<div className="vc-ex-notice">
      <AlertCircle size={18}/><span>{t(ru,"Площадки можно просмотреть. Добавление подключения сейчас недоступно.",
       "Secure vault is not configured or unavailable. The directory remains visible, but connections are disabled.")}</span></div>:
     listState==="loading"?<div className="vc-ex-placeholder">{t(ru,"Проверяем защищённое хранилище…","Checking encrypted vault…")}</div>:
     readyConnections.length===0?<div className="vc-ex-empty-card"><PlugZap size={25}/>
       <strong>{t(ru,"Пока нет подключений","No connections yet")}</strong>
       <p>{t(ru,"Выберите Binance, Bybit или OKX выше, чтобы подключить только тестовый API.",
        "Select Binance, Bybit or OKX above to connect a testnet API key.")}</p></div>:
     <div className="vc-ex-account-list">{readyConnections.map(c=>{
      const meta=CATALOG.find(v=>v.id===c.venue)!;
      return <article className="vc-ex-account" key={c.id}>
       <VenueMark entry={meta}/>
       <div className="vc-ex-account-name"><strong>{meta.name}</strong><small>Spot API · Testnet · {c.status==="TESTNET_ACTIVE"?
        t(ru,"ключ проверен","key verified"):t(ru,"приостановлено","paused")}</small></div>
       <span className={"vc-ex-account-state "+(c.status==="TESTNET_ACTIVE"?"on":"")}>
        <span/>{c.status==="TESTNET_ACTIVE"?t(ru,"Активно","Active"):t(ru,"Пауза","Paused")}</span>
       <div className="vc-ex-account-actions">
        {c.status==="TESTNET_ACTIVE"&&<button type="button" disabled={busy}
          onClick={()=>{setAccountId(c.id);setSection("orders");clearPreview();}}>
          <FlaskConical size={15}/>{t(ru,"Тест","Test")}</button>}
        {c.status==="TESTNET_ACTIVE"&&<button type="button" disabled={busy}
          className="vc-ex-quiet" onClick={()=>pause(c.id)} aria-label={"Pause "+meta.name}>
          <PauseCircle size={17}/></button>}
        <button type="button" className="vc-ex-quiet vc-ex-delete" disabled={busy}
         onClick={()=>setRevokeId(c.id)} aria-label={"Revoke "+meta.name}><Trash2 size={16}/></button>
       </div>
      </article>;
     })}</div>}
   </section>
   </>}
   <section className="vc-ex-bot-bridge"><div className="vc-ex-bot-bridge-icon"><Waypoints size={24}/></div>
    <div><span className="vc-ex-eyebrow">03 / BOT INTEGRATION</span>
     <h3>{t(ru,"Paper Bot → Real Trading","Paper Bot → Real Trading")}</h3>
     <p>{t(ru,"Paper Bot продолжает работать только с виртуальными средствами. Для автоматических реальных ордеров ещё потребуются подтверждённые сигналы, лимиты по капиталу и полноценная сверка позиций.",
      "Paper Bot remains virtual only. Automated real-money orders still require independently verified strategies, capital risk limits and position reconciliation.")}</p>
    </div>
    {onOpenPaper&&<button type="button" onClick={onOpenPaper}>
      {t(ru,"Открыть Paper Bot","Open Paper Bot")}<ArrowRight size={16}/></button>}
   </section>
  </>:<section className="vc-ex-order-workspace">
    <div className="vc-ex-heading"><div><span className="vc-ex-eyebrow">TESTNET EXECUTION LAB</span>
     <h3>{t(ru,"Проверка исполнения","Execution sandbox")}</h3>
     <p>{t(ru,"Подключение к тестовой бирже, котировка, предварительный контроль и одноразовый IOC-ордер. Здесь нет реальных денег.",
      "Test exchange access, fresh quotes, risk checks and a one-shot IOC order. No real funds.")}</p></div>
    <span className="vc-ex-workspace-state"><Lock size={14}/> SANDBOX ONLY</span></div>
    <div className="vc-ex-order-columns">
     <div className="vc-ex-field-card"><header><span>01</span><strong>{t(ru,"Параметры теста","Test parameters")}</strong></header>
      <label>{t(ru,"Тестовый аккаунт","Testnet account")}
       <select value={accountId} disabled={busy||!readyConnections.length}
        onChange={e=>{setAccountId(e.target.value);clearPreview();setQty("");setLimitPrice("");setAccountBalances(null);setLastOrderId("");}}>
        {!readyConnections.some(c=>c.status==="TESTNET_ACTIVE")&&<option value="">{t(ru,"Нет активных ключей","No active keys")}</option>}
        {readyConnections.filter(c=>c.status==="TESTNET_ACTIVE").map(c=>
         <option key={c.id} value={c.id}>{CATALOG.find(e=>e.id===c.venue)?.name} · TESTNET</option>)}
       </select></label>
      <div className="vc-ex-two">
       <label>{t(ru,"Рынок","Market")}
        <select value={symbol} onChange={e=>{setSymbol(e.target.value);clearPreview();setAccountBalances(null);setQty("");setLimitPrice("");}}>
         <option value="BTCUSDT">BTC / USDT</option>
         <option value="ETHUSDT">ETH / USDT</option>
         <option value="SOLUSDT">SOL / USDT</option>
        </select></label>
       <label>{t(ru,"Действие","Side")}
        <select value={side} onChange={e=>{setSide(e.target.value as "BUY"|"SELL");clearPreview();setQty("");setLimitPrice("");}}>
         <option value="BUY">BUY</option><option value="SELL">SELL</option>
        </select></label></div>
      <div className="vc-ex-two">
       <label>{t(ru,"Количество","Quantity")}
        <input inputMode="decimal" value={qty} onChange={e=>{setQty(e.target.value);setPreview(null);setConfirm(false);}}
         aria-label="Quantity" autoComplete="off" spellCheck={false}/></label>
       <label>{t(ru,"Лимитная цена (USDT)","Limit price (USDT)")}
        <input inputMode="decimal" value={limitPrice} onChange={e=>{setLimitPrice(e.target.value);setPreview(null);setConfirm(false);}}
         placeholder="0.00" autoComplete="off" spellCheck={false}/></label></div>
      <div className="vc-ex-quote-bar"><span><Activity size={14}/>
        {money?symbol+" / "+money+" USDT":t(ru,"Цена ещё не загружена","No quote loaded")}</span>
       <button type="button" disabled={busy||!active} onClick={getQuote}><RefreshCw size={14}/>
        {t(ru,"Котировка","Get quote")}</button></div>
      <div className="vc-ex-funds">
       <span><Wallet size={14}/>{accountBalances
         ?<>{t(ru,"Свободно","Available")}: {accountBalances.freeUsdt} USDT
           · {accountBalances.freeBase} {symbol.slice(0,-4)}</>
         :t(ru,"Баланс не запрошен","Balance not requested")}</span>
       <button type="button" disabled={busy||!active} onClick={getBalances}>
        <RefreshCw size={14}/>{t(ru,"Проверить баланс","Check balance")}</button>
      </div>
      <button type="button" className="vc-ex-primary" disabled={busy||!active||!limitPrice||!qty}
       onClick={verifyOrder}><ShieldCheck size={16}/>{t(ru,"Проверить риск и цену","Preview risk and price")}</button>
     </div>
     <div className="vc-ex-field-card vc-ex-review-card"><header><span>02</span><strong>{t(ru,"Контроль исполнения","Execution controls")}</strong></header>
      <div className="vc-ex-risk-row"><span><Check size={15}/> Spot / IOC</span><strong>$25 / {t(ru,"ордер","order")}</strong></div>
      <div className="vc-ex-risk-row"><span><Check size={15}/> {t(ru,"Дневной лимит","Daily cap")}</span><strong>$100</strong></div>
      <div className="vc-ex-risk-row"><span><Lock size={15}/> {t(ru,"Реальные средства","Real funds")}</span><strong>OFF</strong></div>
      {!preview?<div className="vc-ex-preview-empty"><Shield size={32}/>
       <strong>{t(ru,"Ожидание проверки","Awaiting risk preview")}</strong>
       <p>{t(ru,"Перед отправкой система запрашивает новую котировку, проверяет лимиты и отказывает при устаревших данных.",
        "Before order submission, VETO checks fresh quotes and limits; stale data is rejected.")}</p></div>:
       <div className="vc-ex-order-confirm"><span className="vc-ex-confirm-label"><CheckCircle2 size={15}/>
        {t(ru,"Предварительная проверка пройдена","Risk preview passed")}</span>
        <strong>{preview.side} · {preview.quantity} · {preview.symbol}</strong>
        <small>{t(ru,"Только тестовая биржа. При отправке проверка выполняется заново.",
         "Test exchange only. Risk checks run again at submission.")}</small>
        <label className="vc-ex-checkline"><input type="checkbox" checked={confirm}
         onChange={e=>setConfirm(e.target.checked)}/>
         <span>{t(ru,"Подтверждаю отправку одного тестового ордера.",
          "I confirm one TESTNET order only.")}</span></label>
        <button type="button" className="vc-ex-primary" disabled={busy||!confirm}
         onClick={submit}><FlaskConical size={16}/>{t(ru,"Отправить тестовый ордер","Submit test order")}</button>
       </div>}
      {lastOrderId&&<div className="vc-ex-reconcile"><span><strong>{t(ru,"Последний ордер","Latest order")}</strong>
       <small>{lastOrderId}</small></span><button type="button" disabled={busy}
        onClick={()=>reconcile(lastOrderId,accountId)}><RefreshCw size={14}/>{t(ru,"Сверить","Reconcile")}</button>
       {lastStatus&&<p>{lastStatus.state} · {lastStatus.executedQuantity??"—"}</p>}
       </div>}
     </div>
    </div>
    <section className="vc-ex-order-history" aria-label="Persistent exchange order ledger">
     <div className="vc-ex-order-history-head"><div>
      <span className="vc-ex-eyebrow">03 / PERSISTENT EXECUTION LEDGER</span>
      <h3>{t(ru,"История и восстановление ордеров","Order history & recovery")}</h3>
      <p>{t(ru,"История хранится на сервере и восстанавливается после перезагрузки. Не повторяйте ордер при неизвестном статусе.",
       "History is stored on the server across reloads. Never repeat an order while its status is unknown.")}</p>
     </div><button type="button" disabled={busy} onClick={()=>void perform(refresh)}>
      <RefreshCw size={15}/>{t(ru,"Обновить","Refresh")}</button></div>
     {pendingHistoryTruncated&&<p className="vc-ex-modal-warning" role="alert">
       <ShieldAlert size={15}/>{t(ru,
        "Показано до 200 незавершённых ордеров; список может быть неполным. Не удаляйте ключ до полной сверки.",
        "Showing up to 200 pending orders; the list may be incomplete. Keep the API key until the full queue is reconciled.")}
      </p>}
     {orderHistory.length===0?<p className="vc-ex-order-history-empty">
      {t(ru,"Здесь появятся подтверждённые записи тестового журнала.",
       "Verified sandbox ledger records will appear here.")}</p>:
      <><div className="vc-ex-order-rows">{orderHistory.slice(0,visibleOrders).map(order=>{
       const pending=["RESERVED","DISPATCHING","ACKNOWLEDGED","UNKNOWN","OPEN","PARTIALLY_FILLED"].includes(order.state);
       const connection=readyConnections.find(c=>c.id===order.account_id);
       return <article key={order.client_order_id} className="vc-ex-order-row">
        <div className="vc-ex-order-row-primary"><strong>{order.side} · {order.quantity} {order.symbol}</strong>
         <small>{CATALOG.find(e=>e.id===order.venue)?.name} · {order.client_order_id}</small>
        </div>
        <div className="vc-ex-order-row-state" data-pending={pending}>
         <strong>{order.state.replaceAll("_"," ")}</strong>
         <small>{t(ru,"Исполнено","Executed")}: {order.executed_quantity??"—"}</small>
        </div>
        {pending&&connection&&<button type="button" disabled={busy}
         onClick={()=>reconcile(order.client_order_id,order.account_id)}>
         <RefreshCw size={14}/>{t(ru,"Сверить","Reconcile")}</button>}
       </article>;
      })}</div>
       {orderHistory.length>visibleOrders&&<button type="button"
        className="vc-ex-refresh" disabled={busy}
        onClick={()=>setVisibleOrders(n=>Math.min(n+30,orderHistory.length))}>
        {t(ru,"Показать ещё ордера","Show more orders")} ·
        {Math.min(orderHistory.length-visibleOrders,30)}
       </button>}</>}
    </section>
   </section>}
  <footer className="vc-ex-foot"><div><LockKeyhole size={15}/>
   <span>{t(ru,"Ключи шифруются на сервере. Проверьте разрешения ключа на бирже. Вывод средств должен быть отключён.",
    "Credentials are encrypted server-side. Restrict exchange key permissions and disable withdrawals at the venue.")}</span></div>
   <span>VETO · SAFETY FIRST</span></footer>
  {message&&<div className="vc-ex-alert success" role="status"><CheckCircle2 size={17}/>{message}
    <button aria-label="Dismiss" type="button" onClick={()=>setMessage("")}><X size={15}/></button></div>}
  {error&&<div className="vc-ex-alert error" role="alert"><ShieldAlert size={17}/>{error}
    <button aria-label="Dismiss" type="button" onClick={()=>setError("")}><X size={15}/></button></div>}
  {panelOpen&&(isMainnet||sandbox)&&<div className="vc-ex-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget){setPanelOpen(false);clearSensitive();}}}>
   <div className="vc-ex-modal" role="dialog" aria-modal="true" aria-labelledby="vc-ex-modal-title">
    <header><div className="vc-ex-modal-venue"><VenueMark entry={selectedEntry}/><div>
     <small>{enrollFutures?"MAINNET USDⓈ-M FUTURES":enrollAutomation?"MAINNET SPOT · AUTOMATION":isMainnet?"MAINNET API · READ ONLY":"TESTNET API CONNECTION"}</small><h3 id="vc-ex-modal-title">{selectedEntry.name}</h3></div></div>
     <button type="button" onClick={()=>{setPanelOpen(false);clearSensitive();}} aria-label="Close"><X size={18}/></button></header>
    <p>{enrollFutures?t(ru,"Укажите UID и выделенный ключ Binance Mainnet с разрешением USDⓈ-M Futures. Ограничьте ключ IP сервиса.",
      "Enter your UID and a dedicated Binance Mainnet key with USDⓈ-M Futures permission. Restrict it to the server IPs."):
      enrollAutomation?t(ru,"Укажите UID и выделенный ключ Binance Mainnet с разрешением Spot. Ограничьте ключ IP сервиса.",
      "Enter your UID and a dedicated Binance Mainnet key with Spot trading permission. Restrict it to the server IPs."):
      isMainnet?t(ru,"Укажите UID счёта и отдельный ключ Mainnet. Разрешите только чтение и ограничьте доступ исходящими IP сервиса.",
      "Use your exchange account UID and a dedicated Mainnet key. Enable reading only and restrict access to the server outbound IP addresses."):
      t(ru,"Используйте API-ключ из Testnet.","Use an API key created in Testnet.")}</p>
    {!isMainnet&&chosenConnection&&<div className="vc-ex-existing">
      <CheckCircle2 size={17}/>{t(ru,"Тестовый аккаунт уже есть. Повторное подключение заменит сохранённый ключ.",
       "Existing testnet account detected. Reconnecting replaces its stored key.")}</div>}
    {!isMainnet&&<a className="vc-ex-testnet-help" href={TESTNET_HELP[selected].url}
      target="_blank" rel="noopener noreferrer">
      <KeyRound size={14}/> {t(ru,"Создать тестовый API-ключ","Create testnet API key")} ·
      {TESTNET_HELP[selected].label} <ArrowRight size={13}/>
    </a>}
    <div className="vc-ex-modal-fields">
     {isMainnet&&<label>{selectedEntry.name} UID<input value={accountUid} type="text" name="exchange-account-uid"
      autoComplete="off" inputMode="numeric" maxLength={20} onChange={e=>setAccountUid(e.target.value)}/></label>}
     <label>API KEY<input value={key} type="text" name={isMainnet?"veto-mainnet-api-key":"veto-testnet-api-key"}
       autoComplete="off" spellCheck={false} maxLength={255}
       onChange={e=>setKey(e.target.value)} placeholder={isMainnet?"Mainnet API Key":"Testnet API Key"}/></label>
     <label>API SECRET<input value={secret} type="password" name={isMainnet?"veto-mainnet-api-secret":"veto-testnet-api-secret"}
       autoComplete="new-password" spellCheck={false} maxLength={255}
       onChange={e=>setSecret(e.target.value)} placeholder="••••••••••••"/></label>
     {selected==="okx"&&<label>OKX PASSPHRASE<input value={passphrase} type="password"
       autoComplete="new-password" spellCheck={false} maxLength={255}
       onChange={e=>setPassphrase(e.target.value)} placeholder="API passphrase"/></label>}
    </div>
    {enrollAutomation&&<fieldset className="vc-ex-modal-fields vc-ex-mandate">
     <legend>{t(ru,"Торговый мандат","Trading mandate")}</legend>
     <label>{t(ru,"Бот","Bot")}<select value={automationProduct}
      onChange={e=>setAutomationProduct(e.target.value==="helix"?"helix":"veto")}>
      <option value="veto">VETO Bots</option><option value="helix">HELIX Private</option></select></label>
     <label>{t(ru,"Пара","Market")}<select value={automationSymbol} onChange={e=>setAutomationSymbol(e.target.value)}>
      {["BTCUSDT","ETHUSDT","SOLUSDT"].map(item=><option key={item}>{item}</option>)}</select></label>
     <label>{t(ru,"На ордер, USDT","Per order, USDT")}<input type="number" inputMode="numeric" min={5} max={25}
      value={automationOrderLimit} onChange={e=>setAutomationOrderLimit(e.target.value)}/></label>
     <label>{t(ru,"В сутки, USDT","Per day, USDT")}<input type="number" inputMode="numeric" min={5} max={100}
      value={automationDayLimit} onChange={e=>setAutomationDayLimit(e.target.value)}/></label>
     <label className="vc-ex-consent"><span><input type="checkbox" checked={automationConsent} onChange={e=>setAutomationConsent(e.target.checked)}/>{" "}
      {t(ru,"Разрешаю выбранному боту отправлять реальные заявки в этих пределах после серверного допуска.",
       "I authorize this bot to place real orders within these limits after server approval.")}</span></label>
    </fieldset>}
    <div className="vc-ex-modal-rules"><ShieldCheck size={17}/><span>
      {t(ru,"Сервер проверит ключ и сохранит его в отдельном зашифрованном хранилище Charts. Не выдавайте разрешения на вывод средств.",
       "Server will verify and encrypt the key in Charts-only storage. Disable exchange withdrawal privileges.")}</span></div>
    <button type="button" className="vc-ex-primary" disabled={busy||listState!=="ready"||
      (enrollAutomation&&(!automationConsent||!Number.isInteger(Number(automationOrderLimit))||
       Number(automationOrderLimit)<5||Number(automationOrderLimit)>25||!Number.isInteger(Number(automationDayLimit))||
       Number(automationDayLimit)<Number(automationOrderLimit)||Number(automationDayLimit)>100))||
      key.length<8||secret.length<8||(isMainnet&&!/^[1-9][0-9]{0,19}$/.test(accountUid))||(selected==="okx"&&passphrase.length<4)}
     onClick={connect}><KeyRound size={16}/>{busy?t(ru,"Проверяем…","Verifying…"):
      enrollAutomation?t(ru,"Проверить ключ и сохранить согласие","Verify key and save consent"):
      t(ru,"Проверить и подключить","Verify and connect")}</button>
    {error&&<p className="vc-ex-modal-warning" role="alert">{error}</p>}
    {listState!=="ready"&&<small className="vc-ex-modal-disabled">{t(ru,"Сначала нужен настроенный серверный vault.",
     "Server vault must be configured first.")}</small>}
   </div>
  </div>}
  {revokeId&&<div className="vc-ex-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setRevokeId(null);}}>
   <div className="vc-ex-modal vc-ex-revoke-modal" role="dialog" aria-modal="true" aria-labelledby="vc-ex-revoke-title">
    <header><div className="vc-ex-modal-venue"><span className="vc-ex-revoke-icon"><ShieldAlert size={20}/></span>
     <div><small>SECURITY</small><h3 id="vc-ex-revoke-title">{t(ru,"Удалить API-ключ?","Remove API key?")}</h3></div></div>
     <button type="button" aria-label="Close" onClick={()=>setRevokeId(null)}><X size={18}/></button></header>
    <p>{t(ru,"Сохранённый ключ будет уничтожен в VETO. Это не отменяет уже отправленные ордера и не отзывает ключ на самой бирже.",
     "Stored credentials will be erased from VETO. Existing exchange orders remain, and you must also revoke the key at the exchange.")}</p>
    {error&&<p className="vc-ex-modal-warning" role="alert"><ShieldAlert size={15}/>{error}</p>}
    <div className="vc-ex-modal-actions"><button type="button" onClick={()=>{setRevokeId(null);setError("");}}>
      {t(ru,"Отмена","Cancel")}</button>
     <button type="button" className="vc-ex-revoke-button" disabled={busy}
      onClick={()=>revoke(revokeId)}><Trash2 size={15}/>{t(ru,"Удалить из VETO","Erase from VETO")}</button></div>
   </div>
  </div>}
 </div>;
}
