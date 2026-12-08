import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUpRight, RefreshCw, ShieldAlert } from "lucide-react";
import { HELIX_BOT_CATALOG, type HelixBotId } from "@/domain/veto-helix-catalog";
import { vetoChartsSupabase } from "@/lib/veto-charts-identity";
import { VetoHelixOperatorPassport } from "./veto-helix-operator-v243";
import { VetoHelixExecutionEvidence } from "./veto-helix-execution-evidence-v244";
import {parseManagedFuturesEvidence,managedFuturesEvidenceState,type ManagedFuturesEvidence} from "@/domain/veto-helix-managed-futures-evidence";
import "./veto-live-bot-controls.css";

type Market = "spot" | "futures";
type Account = {id:string;venue:string;mode:string;status:string};
type Terms = {
  base:string;strategy:HelixBotId;capital:string;maxNotional:string;maxRisk:string;
  maxDailyLoss:string;maxDrawdown:string;leverage:number;stopBps:number;takeProfitBps:number;
};
type Run = Terms & {id:string;accountId:string;market:Market;state:string;revision:number;executionStatus?:string};
type Release = {id:string;strategy:HelixBotId;version:string;expiresAt:string};
type Execution = {id:string;strategy:HelixBotId;instrument:string;action:string;side:string;state:string;
  filled:string;orderId:string|null;realizedPnl:string|null;fees:Record<string,string>|null};
type PositionSnapshot = {
  instrument:string;observedAt:number;positions:{side:string;quantity:string;entry:string;mark:string;unrealized:string}[];
  conditional:{id:string;type:string;side:string;trigger:string}[]|null;
  funding:{entries:number;amounts:Record<string,string>}|null;
};
type Reply = {ok?:boolean;code?:string;accounts?:Account[];runs?:Run[];hostDispatch?:Record<Market,boolean>;
  releases?:Release[];executions?:Execution[];snapshot?:PositionSnapshot};
const titles = {binance:"Binance",bybit:"Bybit",okx:"OKX"} as Record<string,string>;
const label = (ru:boolean, a:string, b:string) => ru?a:b;
const client = vetoChartsSupabase();
const defaults = (helix:boolean):Terms => ({
  base:"BTC",strategy:helix?"HELIX":"VELOCITY",capital:"",maxNotional:"",maxRisk:"",
  maxDailyLoss:"",maxDrawdown:"",leverage:1,stopBps:100,takeProfitBps:200,
});
const amountFields = [
  ["capital","Капитал","Capital"],["maxNotional","Лимит на ордер","Order limit"],
  ["maxRisk","Риск на сделку","Risk per trade"],["maxDailyLoss","Дневной лимит потерь","Daily loss limit"],
  ["maxDrawdown","Лимит просадки","Drawdown limit"],
] as const;
const errors:Record<string,readonly [string,string]> = {
  AUTH_REQUIRED:["Войди в кабинет, чтобы управлять ботами.","Sign in to manage your bots."],
  BOT_SETTLEMENT_REQUIRED:["Сначала заверши сверку ордеров и позиции.","Reconcile open orders and the position first."],
  BOT_REVISION_CHANGED:["Состояние изменилось. Данные обновлены.","The bot changed. State refreshed."],
  BOT_TRADE_PERMISSION_REQUIRED:["Проверь торговые права ключа для выбранного рынка.","Verify the key's trading permission for this market."],
  MAINNET_TRADE_KEY_NOT_VERIFIED:["Биржа не подтвердила торговые права ключа.","The exchange did not verify trading permissions."],
  BOT_PLATFORM_RELEASE_REQUIRED:["Для этого режима ещё нет разрешения VETO.","VETO has not released this market and strategy."],
  BOT_START_NOT_AUTHORIZED:["Live сейчас закрыт для выбранного режима.","Live is currently closed for this market."],
  BOT_RELEASE_RISK_LIMIT:["Лимиты превышают допуск стратегии.","The configured limits exceed the strategy release."],
  HELIX_ACCESS_REQUIRED:["Требуется активный доступ к HELIX Private.","An active HELIX Private entitlement is required."],
  INVALID_BOT_TERMS:["Проверь размеры лимитов и порядок риск-ограничений.","Check the amounts and the order of the risk limits."],
};
const states:Record<string,readonly [string,string]> = {
  DRAFT:["Черновик","Draft"],ARMED:["Допуск сохранён","Armed"],RUNNING:["Допуск сохранён","Armed"],
  PAUSED:["На паузе","Paused"],STOPPED:["Остановлен","Stopped"],EMERGENCY:["Аварийная остановка","Emergency stop"],
  ACCOUNT_CHANGED:["Подключение изменилось","Connection changed"],
  AWAITING_RISK_EVIDENCE:["Ожидает данных риска","Awaiting risk evidence"],
  RELEASE_UNAVAILABLE:["Допуск стратегии истёк или отозван","Strategy release unavailable"],
};

async function api(query="", body?:object, signal?:AbortSignal, expectedOwner?:string):Promise<Reply> {
  const session = (await client?.auth.getSession())?.data.session;
  if (!session?.access_token || expectedOwner&&session.user.id!==expectedOwner) throw Error("AUTH_REQUIRED");
  const r = await fetch("/api/charts-live"+query, {
    method:body?"POST":"GET", credentials:"same-origin", cache:"no-store",
    headers:{Authorization:"Bearer "+session.access_token,...(body?{"Content-Type":"application/json"}:{})},
    ...(body?{body:JSON.stringify(body)}:{}), ...(signal?{signal}:{}),
  });
  const reply:Reply = await r.json();
  if (!r.ok || reply?.ok!==true) throw Error(reply?.code??"UNAVAILABLE");
  return reply;
}

function useLiveOwner(){
  const [auth,setAuth] = useState<{owner:string|null;ready:boolean}>({owner:null,ready:false});
  useEffect(()=>{
    if (!client) {setAuth({owner:null,ready:true});return;}
    const {data:{subscription}}=client.auth.onAuthStateChange((_event,session)=>{
      setAuth({owner:session?.user.id??null,ready:true});
    });
    return ()=>subscription.unsubscribe();
  },[]);
  return auth;
}
export function VetoLiveBotControls({ru,helix=false,focusRisk=false}:{ru:boolean;helix?:boolean;focusRisk?:boolean}) {
  const auth=useLiveOwner();
  if (!auth.ready) return <p role="status">{label(ru,"Проверяем сессию…","Checking session…")}</p>;
  if (!auth.owner) return <div className="vi-panel">
    <p>{label(ru,"Войди в кабинет, чтобы подключить свой биржевой счёт и сохранить мандат.","Sign in to connect your exchange account and save a mandate.")}</p>
    <a className="vi-action" href="/account?view=exchange">{label(ru,"Открыть кабинет","Open Account")} <ArrowUpRight size={14}/></a>
  </div>;
  return <AuthenticatedControls key={auth.owner} owner={auth.owner} ru={ru} helix={helix} focusRisk={focusRisk}/>;
}

export function VetoManagedFuturesLedger({ru,helix=false}:{ru:boolean;helix?:boolean}){
  const {owner,ready}=useLiveOwner();
  return <section className="vi-panel">
    <h3>{label(ru,"Ордера и исполнения Futures","Futures orders and fills")}</h3>
    {helix&&<p>{label(ru,"Журнал HELIX по всем вашим Futures-счетам. Без идентификатора счёта в записи нельзя считать её относящейся к выбранному счёту.","Owner-wide HELIX Futures ledger. Entries cannot be attributed to the selected account without its verified account identifier.")}</p>}
    {!ready&&<p role="status">{label(ru,"Проверяем сессию…","Checking session…")}</p>}
    {ready&&!owner&&<p>{label(ru,"Войди, чтобы увидеть свой журнал.","Sign in to view your order history.")}</p>}
    {owner&&<FuturesLedgerRows key={owner+":"+(helix?"HELIX":"OTHER")} owner={owner} ru={ru} helix={helix}/>}
    <a href="/account?view=exchange">{label(ru,"Журнал Spot в Exchange Command","Spot ledger in Exchange Command")}</a>
  </section>;
}

function FuturesLedgerRows({owner,ru,helix}:{owner:string;ru:boolean;helix:boolean}){
  const [rows,setRows]=useState<Execution[]|null>(null);
  const [evidence,setEvidence]=useState<ManagedFuturesEvidence[]|null>(null);
  const [error,setError]=useState(false);
  const [refresh,setRefresh]=useState(0);
  const ledgerRequest=useRef<AbortController|null>(null);
  useEffect(()=>{
    const pending=new AbortController();
    ledgerRequest.current=pending;
    setError(false);
    setRows(null);
    setEvidence(null);
    void api("?view=futures-ledger",undefined,pending.signal,owner)
      .then(result=>{
        if(pending.signal.aborted)return;
        if(helix){
          const verified=parseManagedFuturesEvidence(result.executions);
          if(!verified)throw Error("UNVERIFIED_MANAGED_FUTURES_LEDGER");
          setEvidence(verified);setRows(verified);
        }else setRows(result.executions??[]);
      })
      .catch(()=>{if(!pending.signal.aborted){setRows(null);setEvidence(null);setError(true);}});
    return ()=>{pending.abort();if(ledgerRequest.current===pending)ledgerRequest.current=null;};
  },[owner,refresh,helix]);
  const visible=rows?.filter(r=>(r.strategy==="HELIX")===helix);
  const byId=new Map(evidence?.filter(row=>row.strategy==="HELIX").map(row=>[row.id,row]));
  const uncertain=Array.from(byId.values()).filter(row=>managedFuturesEvidenceState(row)==="RECONCILE");
  const receiptPending=Array.from(byId.values()).filter(row=>managedFuturesEvidenceState(row)==="FILL_UNVERIFIED");
  return <>
    <button type="button" className="vi-action" onClick={()=>{ledgerRequest.current?.abort();setRows(null);setEvidence(null);setError(false);setRefresh(n=>n+1);}}>
      <RefreshCw size={14}/>{label(ru,"Обновить журнал","Refresh ledger")}
    </button>
    {helix&&<p>{label(ru,"Не более 100 последних записей владельца по всем управляемым Futures-стратегиям до фильтрации. Отсутствие записи не подтверждает отсутствие ордера или риска.","At most 100 latest owner-wide managed Futures records before strategy filtering. An absent row is not proof of no order or risk.")}</p>}
    {helix&&!error&&uncertain.length>0&&<p role="alert">{label(ru,"Неопределённое исполнение: требуется сверка по исходному ордеру; повторная отправка здесь недоступна.","Uncertain execution: reconcile the original order; resubmission is unavailable here.")} ({uncertain.length})</p>}
    {helix&&!error&&receiptPending.length>0&&<p role="status">{label(ru,"Исполнения без подтверждённого fill receipt:","Executions without a verified fill receipt:")} {receiptPending.length}</p>}
    {error?<p role="alert">{label(ru,"Не удалось подтвердить журнал; состояние ордеров неизвестно.","Ledger unavailable or unverified; order state is unknown.")}</p>
      :!visible?<p role="status">{label(ru,"Загружаем ордера…","Loading orders…")}</p>
      :!visible.length?<p>{helix?label(ru,"В полученном ограниченном журнале нет записей HELIX.","No HELIX entries in the returned bounded ledger."):label(ru,"В этом разделе ещё нет ордеров Futures.","There are no Futures orders in this workspace yet.")}</p>
      :<div className="vi-table" tabIndex={0} role="region" aria-label={label(ru,"Журнал Futures","Futures ledger")}>
        <table>
          <thead><tr>{(ru?["Инструмент","Состояние","Исполнено","PnL сделки · USDT","Комиссии","ID ордера"]:
            ["Instrument","State","Filled","Trade PnL · USDT","Fees","Order ID"]).map(text=><th key={text} scope="col">{text}</th>)}</tr></thead>
          <tbody>{visible.map(row=><tr key={row.id}>
            <td>{row.instrument} · {row.action} {row.side}{helix&&byId.has(row.id)&&<small> · {byId.get(row.id)!.accountId.slice(0,8)}</small>}</td><td>{row.state.replaceAll("_"," ")}{helix&&byId.has(row.id)&&<small> · {managedFuturesEvidenceState(byId.get(row.id)!).replaceAll("_"," ")}</small>}</td><td>{row.filled}</td>
            <td>{row.realizedPnl??"—"}</td>
            <td>{row.fees?Object.entries(row.fees).map(([asset,value])=>value+" "+asset).join(" · "):"—"}</td>
            <td>{row.orderId??"—"}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    {!!visible?.length&&<p>{label(ru,"PnL сделки показан до комиссий и funding.","Trade PnL is shown before fees and funding.")}</p>}
  </>;
}

function FuturesPosition({owner,accountId,base,ru}:{owner:string;accountId:string;base:string;ru:boolean}){
  const [snapshot,setSnapshot]=useState<PositionSnapshot|null>(null);
  const [error,setError]=useState(false);
  const [busy,setBusy]=useState(false);
  const pending=useRef<AbortController|null>(null);
  useEffect(()=>()=>pending.current?.abort(),[]);
  const check=async()=>{
    if(busy)return;
    setError(false);setBusy(true);
    const abort=new AbortController();
    pending.current=abort;
    try{
      const query=new URLSearchParams({view:"futures-position",accountId,base});
      const response=await api("?"+query,undefined,abort.signal,owner);
      if(!abort.signal.aborted)setSnapshot(response.snapshot??null);
    }catch{
      if(!abort.signal.aborted){setError(true);setSnapshot(null);}
    }finally{if(!abort.signal.aborted)setBusy(false);}
  };
  const unavailable=label(ru,"Данные недоступны","Data unavailable");
  return <div className="vi-panel">
    <div className="vi-section-heading">
      <h4>{label(ru,"Биржевая позиция и funding","Exchange position and funding")} · {base}USDT</h4>
      <button className="vi-action" type="button" disabled={busy} onClick={()=>void check()}>
        {busy?label(ru,"Сверяем…","Checking…"):label(ru,"Сверить Futures","Check Futures")}
      </button>
    </div>
    {error&&<p role="alert">{label(ru,"Binance не подтвердил данные для этого счёта.","Binance did not verify data for this account.")}</p>}
    {snapshot&&<>
      {snapshot.positions.length? <ul>
        {snapshot.positions.map(p=><li key={p.side}>{p.side} · {p.quantity} · {label(ru,"Вход","Entry")} {p.entry}
          {" · Mark "}{p.mark} · {label(ru,"Нереализованный PnL","Unrealized PnL")} {p.unrealized} USDT</li>)}
      </ul>:<p>{label(ru,"По этому инструменту нет открытой позиции.","There is no open position for this instrument.")}</p>}
      <p>{label(ru,"Условные заявки на бирже","Exchange conditional orders")} · {
        snapshot.conditional?.map(o=>o.type+" "+o.side+" "+o.trigger).join(" · ")||
        (snapshot.conditional===null?unavailable:label(ru,"Нет заявок","No orders"))}</p>
      <p>{label(ru,"Funding счёта за 24 часа","Account funding over 24 hours")} · {
        snapshot.funding?.entries?Object.entries(snapshot.funding.amounts).map(([asset,value])=>value+" "+asset).join(" · "):
        snapshot.funding===null?unavailable:label(ru,"Нет начислений","No entries")}</p>
      <small><time dateTime={new Date(snapshot.observedAt).toISOString()}>{new Date(snapshot.observedAt).toLocaleString(ru?"ru-RU":"en-US")}</time></small>
    </>}
  </div>;
}

function AuthenticatedControls({owner,ru,helix,focusRisk}:{owner:string;ru:boolean;helix:boolean;focusRisk:boolean}) {
  const [accounts,setAccounts]=useState<Account[]>([]);
  const [runs,setRuns]=useState<Run[]>([]);
  const [host,setHost]=useState<Record<Market,boolean>>({spot:false,futures:false});
  const [accountId,setAccount]=useState("");
  const [market,setMarket]=useState<Market>("spot");
  const [load,setLoad]=useState<"loading"|"ready"|"error"|"bot-error">("loading");
  const refresh = useCallback(async (signal:AbortSignal)=>{
    const accountReply=await api("",undefined,signal,owner);
    if (signal.aborted) return;
    const list=(accountReply.accounts??[]).filter(a=>a.mode==="live"&&a.status!=="REVOKED");
    setAccounts(list);
    setAccount(x=>list.some(a=>a.id===x)?x:list[0]?.id??"");
    if(list.length===0){
      setRuns([]);setHost({spot:false,futures:false});setLoad("ready");return;
    }
    try{
      const botReply=await api("?view=bots",undefined,signal,owner);
      if(signal.aborted)return;
      setRuns(botReply.runs??[]);
      setHost(botReply.hostDispatch??{spot:false,futures:false});
      setLoad("ready");
    }catch{
      if(!signal.aborted){setRuns([]);setHost({spot:false,futures:false});setLoad("bot-error");}
    }
  },[owner]);
  const request=useRef<AbortController|null>(null);
  const reload=useCallback(()=>{
    request.current?.abort();
    const pending=new AbortController();
    request.current=pending;
    setLoad("loading");
    void refresh(pending.signal).catch(()=>{if(!pending.signal.aborted)setLoad("error");});
  },[refresh]);
  useEffect(()=>{reload();return ()=>request.current?.abort();},[reload]);
  const current=runs.find(r=>r.accountId===accountId&&r.market===market);
  const activeAccount=accounts.find(a=>a.id===accountId);
  return <div className="vi-panel vi-bot-controls">
    <div className="vi-section-heading">
      <h3>{label(ru,"Управление Live-ботом","Live bot controls")}</h3>
      <button type="button" className="vi-action" onClick={reload}><RefreshCw size={14}/>{label(ru,"Обновить","Refresh")}</button>
    </div>
    {load==="loading"&&<p role="status">{label(ru,"Загружаем аккаунты и запуски…","Loading accounts and runs…")}</p>}
    {load==="error"&&<p role="alert">{label(ru,"Не удалось загрузить биржевые подключения.","Could not load exchange connections.")}</p>}
    {load==="bot-error"&&<p role="alert">{label(ru,"Подключения загружены. Статус Live-ботов пока недоступен.","Exchange connections loaded. Live bot status is currently unavailable.")}</p>}
    {load==="ready"&&accounts.length===0&&<p>{label(ru,"Чтобы проверить готовность счёта Mainnet, откройте Exchange Hub.","Open Exchange Hub to check Mainnet account readiness.")}</p>}
    <a className="vi-action" href="/account?view=exchange">Exchange Hub <ArrowUpRight size={14}/></a>
    {load==="ready"&&accounts.length>0&&<>
      <div className="vi-bot-form-grid">
        <label>{label(ru,"Биржа и счёт","Exchange account")}
          <select value={accountId} onChange={e=>setAccount(e.target.value)}>
            {accounts.map(a=><option key={a.id} value={a.id}>{titles[a.venue]??a.venue} · {a.status.replaceAll("_"," ")} · {a.id.slice(0,8)}</option>)}
          </select>
        </label>
        <label>{label(ru,"Рынок","Market")}<select value={market} onChange={e=>setMarket(e.target.value as Market)}><option value="spot">Spot</option><option value="futures">Futures</option></select></label>
      </div>
      {helix&&activeAccount&&<VetoHelixOperatorPassport
        ru={ru} account={activeAccount} market={market}
        run={current?.strategy==="HELIX"?current:null}
        hostEnabled={host[market]} recordAvailable={load==="ready"}/>}
      {!activeAccount?<p role="status">{label(ru,"Выберите действительный торговый счёт.","Select a verified account.")}</p>:
       current&&(current.strategy==="HELIX")!==helix
        ?<p>{label(ru,"Этот счёт и рынок уже настроены в другом разделе.","This account and market are already configured in another workspace.")}{" "}
          <a href={helix?"/charts-bots?mode=live":"/helix-private?mode=live"}>{helix?"VETO Bots":"HELIX Private"}</a></p>
        :<BotForm key={[accountId,market,current?.revision??0,helix].join(":")}
          owner={owner} accountId={accountId} account={activeAccount} market={market} run={current} ru={ru} helix={helix}
          enabled={host[market]} onChanged={reload} focusRisk={focusRisk}/>}
    </>}
  </div>;
}

function BotForm({owner,accountId,account,market,run,ru,helix,enabled,onChanged,focusRisk}:{
  owner:string;accountId:string;account:Account;market:Market;run?:Run|undefined;ru:boolean;helix:boolean;enabled:boolean;onChanged:()=>void;focusRisk:boolean;
}) {
  const [terms,setTerms]=useState<Terms>(()=>run??defaults(helix));
  const [releases,setReleases]=useState<Release[]>([]);
  const [releaseId,setRelease]=useState("");
  const [consent,setConsent]=useState(false);
  const [settled,setSettled]=useState(false);
  const [mandateExpanded,setMandateExpanded]=useState(focusRisk||!run);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);
  const lock=useRef(false);
  useEffect(()=>{
    const abort=new AbortController();
    const query=new URLSearchParams({view:"bot-releases",accountId,market});
    void api("?"+query,undefined,abort.signal,owner).then(reply=>setReleases(reply.releases??[]),()=>{});
    return ()=>abort.abort();
  },[owner,accountId,market]);
  const state=run?.state??"DRAFT";
  const canEdit=state==="DRAFT"||state==="STOPPED";
  const eligible=releases.filter(r=>r.strategy===run?.strategy&&Date.parse(r.expiresAt)>Date.now());
  const reported=states[run?.executionStatus??state]??states["DRAFT"]!;
  // HELIX presentation only: distinguish registered configuration from effective execution.
  const helixReported=run?.executionStatus==="RUNNING"||(!run?.executionStatus&&state==="RUNNING")
    ?label(ru,"Запуск зарегистрирован","Run registered")
    :run?.executionStatus==="ARMED"||(!run?.executionStatus&&state==="ARMED")
      ?label(ru,"Мандат сохранён","Mandate registered")
      :Object.hasOwn(states,run?.executionStatus??state)?reported[ru?0:1]:label(ru,"Состояние не подтверждено","State unverified");
  async function act(action:string, extra:object={}, concurrent=false) {
    if(lock.current&&!concurrent)return;
    if(!concurrent){lock.current=true;setBusy(true);}
    setError("");setNotice("");
    try{
      await api("",{...extra,action,accountId,market,revision:run?.revision??0},undefined,owner);
      if(action==="verify-bot-trade-permission")setNotice(label(ru,"Торговые права ключа подтверждены.","Trading permission verified."));
      else onChanged();
    }catch(e){
      const code=e instanceof Error?e.message:"";
      const copy=Object.hasOwn(errors,code)?errors[code]:undefined;
      setError(copy?copy[ru?0:1]:label(ru,"Операция не подтверждена. Обнови состояние перед повтором.","The request was not confirmed. Refresh state before retrying."));
      if(code==="BOT_REVISION_CHANGED") onChanged();
    }finally{if(!concurrent){lock.current=false;setBusy(false);}}
  }
  const submit=(e:FormEvent)=>{e.preventDefault();void act("bot-configure",{
    base:terms.base,strategy:terms.strategy,capital:terms.capital,maxNotional:terms.maxNotional,maxRisk:terms.maxRisk,
    maxDailyLoss:terms.maxDailyLoss,maxDrawdown:terms.maxDrawdown,leverage:market==="spot"?1:terms.leverage,
    stopBps:terms.stopBps,takeProfitBps:terms.takeProfitBps,
  });};
  const editor = (
    <form onSubmit={submit}>
      <fieldset disabled={busy||!canEdit}>
        <legend>Risk Mandate</legend>
        <div className="vi-bot-form-grid">
          <label>{label(ru,"Инструмент","Instrument")}<select value={terms.base} onChange={e=>setTerms({...terms,base:e.target.value})}>
            {["BTC","ETH","SOL"].map(x=><option key={x}>{x}</option>)}
          </select></label>
          <label>{label(ru,"Стратегия","Strategy")}<select value={terms.strategy} onChange={e=>setTerms({...terms,strategy:e.target.value as HelixBotId})}>
            {HELIX_BOT_CATALOG.filter(b=>(b.id==="HELIX")===helix).map(b=><option value={b.id} key={b.id}>{b.label}</option>)}
          </select></label>
          {amountFields.map(([key,rl,en])=><label key={key}>{label(ru,rl,en)} · USDT
            <input required inputMode="decimal" value={terms[key]} maxLength={16} pattern={"[0-9]{1,7}(\\.[0-9]{1,8})?"}
              onChange={e=>setTerms({...terms,[key]:e.target.value})}/>
          </label>)}
          {market==="futures"&&<label>{label(ru,"Плечо","Leverage")}<input required type="number" min={1} max={25}
            value={terms.leverage} onChange={e=>setTerms({...terms,leverage:e.target.valueAsNumber})}/></label>}
          <label>Stop-loss · bps<input required type="number" min={10} max={3000} value={terms.stopBps}
            onChange={e=>setTerms({...terms,stopBps:e.target.valueAsNumber})}/></label>
          <label>Take-profit · bps<input required type="number" min={10} max={10000} value={terms.takeProfitBps}
            onChange={e=>setTerms({...terms,takeProfitBps:e.target.valueAsNumber})}/></label>
        </div>
        {canEdit&&<button className="vi-action" type="submit">{label(ru,"Сохранить мандат","Save mandate")}</button>}
      </fieldset>
    </form>
  );
  return <>
    <p role="status"><strong>{helix?helixReported:reported[ru?0:1]}</strong>{" · "}{enabled
      ?label(ru,"Допуск проверяется при отправке","Authorization checked at dispatch")
      :label(ru,"Реальное исполнение выключено","Live execution disabled")}</p>
    {helix&&<p className="vh-master-run-boundary" data-helix-run-state={run?.state??"UNKNOWN"}>
      {label(ru,"Состояние записи","Recorded state")}: {run?.state??"—"} · {label(ru,"Статус исполнения","Execution status")}: {run?.executionStatus??"—"}. {label(ru,"Запись RUNNING не доказывает исполнение ордера. Остановка бота не закрывает позицию.","A RUNNING record does not prove an order fill. Stopping a bot does not close a position.")}
    </p>}
    {helix?<details className="vhx-live-mandate-editor" open={mandateExpanded}
      onToggle={event=>setMandateExpanded(event.currentTarget.open)}>
      <summary>{label(ru,"Параметры реального торгового мандата","Live mandate configuration")}</summary>
      {editor}
    </details>:editor}
    <div className="vi-actions">
      <button className="vi-action" type="button" disabled={busy} onClick={()=>void act("verify-bot-trade-permission")}>
        {label(ru,"Проверить права ключа","Verify key permissions")}
      </button>
      {run?.state==="RUNNING"&&<button className="vi-action" type="button" disabled={busy} onClick={()=>void act("bot-pause")}>{label(ru,"Пауза","Pause")}</button>}
      {run&&["RUNNING","PAUSED"].includes(state)&&<button className="vi-action" type="button" disabled={busy}
        onClick={()=>void act("bot-stop")}>{label(ru,"Остановить","Stop")}</button>}
      {run&&state!=="EMERGENCY"&&<button className="vi-action vi-bot-emergency" type="button"
        onClick={()=>void act("bot-emergency",{},true)}><ShieldAlert size={15}/>{label(ru,"Аварийная остановка","Emergency stop")}</button>}
    </div>
    {run&&["DRAFT","PAUSED","STOPPED"].includes(state)&&<>
      <label>{label(ru,"Допуск версии стратегии","Strategy release")}
        <select value={releaseId} onChange={e=>{setRelease(e.target.value);setConsent(false);}}>
          <option value="">{eligible.length?label(ru,"Выбрать версию","Select version"):label(ru,"Допусков пока нет","No releases available")}</option>
          {eligible.map(x=><option key={x.id} value={x.id}>{x.version}</option>)}
        </select>
      </label>
      <label className="vi-bot-check"><input type="checkbox" checked={consent} disabled={!enabled||!releaseId}
        onChange={e=>setConsent(e.target.checked)}/>
        {label(ru,"Разрешаю реальные сделки на этом счёте в пределах сохранённого мандата.","I authorize real orders on this account within the saved mandate.")}</label>
      <button className="vi-action vi-action--primary" type="button" disabled={busy||!enabled||!consent||!eligible.some(x=>x.id===releaseId)}
        onClick={()=>void act("bot-start",{consent:true,releaseId})}>{state==="PAUSED"?label(ru,"Возобновить","Resume"):label(ru,"Запустить","Start")}</button>
    </>}
    {state==="EMERGENCY"&&<>
      <p>{label(ru,"Новые заявки заблокированы. Проверь уже отправленные ордера и позиции на бирже.","New submissions are blocked. Check existing exchange orders and positions.")}</p>
      <label className="vi-bot-check"><input type="checkbox" checked={settled} onChange={e=>setSettled(e.target.checked)}/>
        {label(ru,"Подтверждаю завершение сверки.","I confirm reconciliation is complete.")}</label>
      <button className="vi-action" type="button" disabled={busy||!settled} onClick={()=>void act("bot-reset-emergency",{settlementAcknowledged:true})}>
        {label(ru,"Снять аварийную блокировку","Reset emergency stop")}
      </button>
    </>}
    {helix?<VetoHelixExecutionEvidence
      key={[owner,accountId,account.venue,account.status,market,terms.base].join(":")}
      ru={ru} accountId={accountId} venue={account.venue}
      accountStatus={account.status} market={market} base={terms.base}
      load={async signal=>{
        const query=new URLSearchParams({view:"futures-position",accountId,base:terms.base});
        return (await api("?"+query.toString(),undefined,signal,owner)).snapshot;
      }}/>
      :market==="futures"&&<FuturesPosition key={terms.base} owner={owner} accountId={accountId} base={terms.base} ru={ru}/>} 
    {notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}
  </>;
}
