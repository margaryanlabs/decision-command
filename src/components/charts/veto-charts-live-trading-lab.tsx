import {useCallback,useEffect,useMemo,useState} from "react";
import {AlertTriangle,CheckCircle2,KeyRound,LockKeyhole,RefreshCw,
  ShieldCheck,ShieldOff,Wallet,Send,FlaskConical} from "lucide-react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import "./veto-charts-live-trading-lab.css";

type Venue="binance"|"bybit"|"okx";
type Connection={id:string;venue:Venue;mode:"testnet"|"live";status:string;created_at:string};
type ApiResponse={
 ok:boolean;code?:string;accounts?:Connection[];
 account?:{id:string;status:string};clientOrderId?:string;
 exchangeOrderId?:string|null;filled?:boolean;notionalUsdt?:number;
 quotedBid?:number;quotedAsk?:number;
 status?:{state:string;executedQuantity:string|null};
};
type Intent={venue:Venue;mode:"testnet";symbol:string;side:"BUY"|"SELL";
 quantity:string;limitPrice:string;clientOrderId:string;decisionId:string};
const LABELS:Record<Venue,string>={binance:"Binance",bybit:"Bybit",okx:"OKX"};
const client=vetoChartsSupabase();

async function chartsExchangeRequest(body?:Record<string,unknown>):Promise<ApiResponse>{
 if(!client)throw Error("CHARTS_AUTH_UNAVAILABLE");
 const {data:{session}}=await client.auth.getSession();
 if(!session?.access_token)throw Error("SIGN_IN_REQUIRED");
 const response=await fetch("/api/charts-live",{
  method:body?"POST":"GET",credentials:"same-origin",cache:"no-store",
  headers:{"Authorization":"Bearer "+session.access_token,
   ...(body?{"Content-Type":"application/json"}:{})},
  ...(body?{body:JSON.stringify(body)}:{}),
 });
 const result:unknown=await response.json().catch(()=>null);
 if(!result||typeof result!=="object"||Array.isArray(result))
  throw Error("EXCHANGE_API_UNAVAILABLE");
 return result as ApiResponse;
}
const err=(v:unknown)=>v instanceof Error?v.message:"EXCHANGE_OPERATION_FAILED";
export function VetoChartsLiveTradingLab(){
 const [venue,setVenue]=useState<Venue>("binance");
 const [apiKey,setApiKey]=useState("");
 const [apiSecret,setApiSecret]=useState("");
 const [passphrase,setPassphrase]=useState("");
 const [connections,setConnections]=useState<Connection[]>([]);
 const [accountId,setAccountId]=useState("");
 const [symbol,setSymbol]=useState("BTCUSDT");
 const [side,setSide]=useState<"BUY"|"SELL">("BUY");
 const [qty,setQty]=useState("0.001");
 const [limitPrice,setLimitPrice]=useState("");
 const [intent,setIntent]=useState<Intent|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [message,setMessage]=useState("");
 const [status,setStatus]=useState<ApiResponse["status"]|null>(null);
 const [submissionId,setSubmissionId]=useState("");
 const [confirmed,setConfirmed]=useState(false);
 const active=useMemo(()=>connections.find(c=>c.id===accountId&&c.mode==="testnet"),[connections,accountId]);
 const refresh=useCallback(async()=>{
  const data=await chartsExchangeRequest();
  if(!data.ok)throw Error(data.code??"VAULT_UNAVAILABLE");
  const next=(data.accounts??[]).filter(c=>c.mode==="testnet");
  setConnections(next);
  setAccountId(previous=>next.some(c=>c.id===previous)?previous:next[0]?.id??"");
 },[]);
 useEffect(()=>{void refresh().catch(e=>setError(err(e)));},[refresh]);
 const perform=async(fn:()=>Promise<void>)=>{
  setBusy(true);setError("");setMessage("");
  try{await fn();}catch(e){setError(err(e));}
  finally{setBusy(false);}
 };
 const connect=()=>void perform(async()=>{
  try{
   const data=await chartsExchangeRequest({
    action:"connect",venue,mode:"testnet",
    credentials:{apiKey,apiSecret,...(venue==="okx"?{passphrase}:{})},
   });
   if(!data.ok)throw Error(data.code??"CONNECT_FAILED");
   setMessage("Тестовый аккаунт подключён. Реальная торговля не активирована.");
   await refresh();
  }finally{
   setApiKey("");setApiSecret("");setPassphrase("");
  }
 });
 const preview=()=>void perform(async()=>{
  if(!active)throw Error("SELECT_TESTNET_ACCOUNT");
  const next:Intent={venue:active.venue,mode:"testnet",symbol,side,
   quantity:qty,limitPrice,
   clientOrderId:"veto_"+crypto.randomUUID().replaceAll("-","").slice(0,20),
   // Manual test intent ID, NOT a VETO strategy proof or Paper Bot signal.
   decisionId:crypto.randomUUID(),
  };
  const data=await chartsExchangeRequest({action:"preview",accountId,intent:next});
  if(!data.ok)throw Error(data.code??"PREVIEW_DENIED");
  setIntent(next);setConfirmed(false);
  setMessage("PREVIEW ONLY · объём "+data.notionalUsdt?.toFixed(2)+
   " USDT · bid "+data.quotedBid+" / ask "+data.quotedAsk);
 });
 const submit=()=>void perform(async()=>{
  if(!confirmed||!intent||!active||intent.venue!==active.venue)
   throw Error("PREVIEW_AND_CONFIRM_REQUIRED");
  // One user click only. Any uncertain outcome MUST be reconciled, not retried.
  setConfirmed(false);setIntent(null);
  setSubmissionId(intent.clientOrderId);
  const data=await chartsExchangeRequest({action:"submit",accountId,intent});
  if(!data.ok&&data.code!=="SUBMISSION_UNKNOWN_RECONCILE_FIRST")
   throw Error(data.code??"SUBMISSION_FAILED");
  setMessage(data.code==="SUBMISSION_UNKNOWN_RECONCILE_FIRST"
   ?"Статус отправки неизвестен. НЕ повторяйте ордер, выполните сверку."
   :"Запрос принят биржей. Это ещё НЕ подтверждение исполнения.");
 });
 const reconcile=()=>void perform(async()=>{
  if(!submissionId)throw Error("ORDER_ID_REQUIRED");
  const data=await chartsExchangeRequest({
   action:"reconcile",accountId,clientOrderId:submissionId,
  });
  if(!data.ok)throw Error(data.code??"RECONCILIATION_UNAVAILABLE");
  setStatus(data.status??null);
  setMessage("Статус ордера: "+(data.status?.state??"UNKNOWN")+
   ". Исполненный объём: "+(data.status?.executedQuantity??"не подтверждён"));
 });
 const pause=()=>void perform(async()=>{
  const data=await chartsExchangeRequest({action:"pause",accountId});
  if(!data.ok)throw Error(data.code??"PAUSE_DENIED");
  setIntent(null);setConfirmed(false);setMessage("Новые ордера для аккаунта заблокированы.");
  await refresh();
 });
 return <section className="veto-live-lab" aria-label="VETO Exchange Sandbox">
  <header className="veto-live-lab-heading">
   <span className="veto-live-lab-icon"><FlaskConical size={21}/></span>
   <div><small>EXCHANGE EXECUTION · PRIVATE TESTNET</small>
    <h3>VETO Trading Sandbox</h3>
    <p>Тестируем подключение и реальные API ордеров биржи на виртуальных тестовых средствах.
      Это ещё не автономная торговля и не доступ к основному балансу.</p></div>
  </header>
  <div className="veto-live-lab-warning"><ShieldCheck size={17}/>
   <span>LIVE выключен на сервере. Только Spot / IOC; без плеча.
    Никогда не используйте ключи основного аккаунта в testnet.</span></div>
  <div className="veto-live-lab-grid">
   <div className="veto-live-lab-panel">
    <div className="veto-live-lab-title"><KeyRound size={17}/><strong>Подключить testnet API</strong></div>
    <label>Биржа
     <select value={venue} onChange={e=>setVenue(e.target.value as Venue)}>
      {Object.entries(LABELS).map(([key,name])=><option value={key} key={key}>{name}</option>)}
     </select></label>
    <label>Testnet API Key<input type="text" autoComplete="off" value={apiKey}
      onChange={e=>setApiKey(e.target.value)} placeholder="Только тестовый ключ"/></label>
    <label>Testnet API Secret<input type="password" autoComplete="new-password" value={apiSecret}
      onChange={e=>setApiSecret(e.target.value)} placeholder="Не сохраняется в браузере"/></label>
    {venue==="okx"&&<label>OKX Passphrase<input type="password" autoComplete="new-password"
      value={passphrase} onChange={e=>setPassphrase(e.target.value)}/></label>}
    <button type="button" disabled={busy||!apiKey||!apiSecret||(venue==="okx"&&!passphrase)}
      onClick={connect}><LockKeyhole size={16}/> Проверить и подключить</button>
    <p className="veto-live-lab-footnote">Ключи передаются в сервер Charts по HTTPS,
      проверяются на бирже и шифруются в отдельном vault. Вывод средств должен быть запрещён;
      используйте IP allowlist, когда площадка её поддерживает.</p>
   </div>
   <div className="veto-live-lab-panel">
    <div className="veto-live-lab-title"><Wallet size={17}/><strong>Тестовый ордер</strong></div>
    <label>Подключение
     <select value={accountId} onChange={e=>{setAccountId(e.target.value);setIntent(null);}}
      disabled={busy||!connections.length}>
      {!connections.length&&<option value="">Нет подключений</option>}
      {connections.map(c=><option key={c.id} value={c.id}>{LABELS[c.venue]} · {c.status}</option>)}
     </select></label>
    <div className="veto-live-lab-inline">
     <label>Пара<select value={symbol} onChange={e=>setSymbol(e.target.value)}>
      <option>BTCUSDT</option><option>ETHUSDT</option><option>SOLUSDT</option>
     </select></label>
     <label>Сторона<select value={side} onChange={e=>setSide(e.target.value as "BUY"|"SELL")}>
      <option value="BUY">BUY</option><option value="SELL">SELL</option>
     </select></label>
    </div>
    <div className="veto-live-lab-inline">
     <label>Количество<input inputMode="decimal" value={qty}
      onChange={e=>setQty(e.target.value)}/></label>
     <label>Лимитная цена (USDT)<input inputMode="decimal" value={limitPrice}
      onChange={e=>setLimitPrice(e.target.value)} placeholder="Цена рядом с рынком"/></label>
    </div>
    <button type="button" className="secondary" disabled={busy||!active||!limitPrice}
      onClick={preview}><ShieldCheck size={16}/> Проверить риск и цену</button>
    {intent&&<div className="veto-live-lab-confirm">
      <label><input type="checkbox" checked={confirmed}
       onChange={e=>setConfirmed(e.target.checked)}/>
       Я подтверждаю именно тестовый IOC-ордер {intent.side} {intent.quantity} {intent.symbol}</label>
      <button type="button" disabled={busy||!confirmed} onClick={submit}>
       <Send size={16}/> Отправить только в testnet</button>
    </div>}
    {submissionId&&<button type="button" className="secondary" disabled={busy}
      onClick={reconcile}><RefreshCw size={16}/> Проверить исполнение</button>}
    {active?.status==="TESTNET_ACTIVE"&&<button type="button" className="danger"
      disabled={busy} onClick={pause}><ShieldOff size={16}/> Пауза / Kill switch</button>}
    {status&&<p>Ордер: <strong>{status.state}</strong></p>}
   </div>
  </div>
  {message&&<p className="veto-live-lab-success"><CheckCircle2 size={16}/>{message}</p>}
  {error&&<p className="veto-live-lab-error"><AlertTriangle size={16}/>{error}</p>}
 </section>;
}
