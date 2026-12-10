/**
 * VETO Charts V112: Trading Journal, Hyperliquid observer and Quant Lab.
 * READ ONLY. No exchange order API and no secret keys.
 */
import {lazy,Suspense,useCallback,useEffect,useRef,useState} from "react";
import {Link} from "@tanstack/react-router";
import {Activity,ArrowRight,BookOpen,ChartNoAxesCombined,CheckCircle2,
  CircleAlert,CloudOff,FlaskConical,History,LockKeyhole,RefreshCw,
  ShieldCheck,Wallet} from "lucide-react";
import {fetchHyperliquidAccount,isHyperliquidAddress,
  type HyperliquidAccountSnapshot} from "@/data/account/hyperliquid-account";
import {buildJournalAnalytics} from "@/domain/journal";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {useI18n} from "@/lib/i18n";
import {isPaperRunsEnvelope,isPaperTransportRun,hasUniquePaperRunIds} from "@/domain/veto-charts-paper-transport";
import {withPaperReadDeadline} from "@/domain/veto-charts-paper-read-deadline";
import {VetoProductArt} from "./veto-product-art";
import "./veto-charts-v112-trading-lab.css";

const VetoChartsValidationPanel=lazy(()=>import("./veto-charts-v113-validation-panel")
 .then(module=>({default:module.VetoChartsValidationPanel})));
const VetoChartsPaperEvidence=lazy(()=>import("./veto-charts-v115-evidence")
 .then(module=>({default:module.VetoChartsPaperEvidence})));
const api=vetoChartsSupabase();
const localKey="veto-v112-hyperliquid-readonly-address";
const money=(n:number|undefined|null):string=>
  n!==null&&n!==undefined&&Number.isFinite(n)?
    new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(n):"—";
const plus=(n:number)=>Number.isFinite(n)?(n>=0?"+":"")+money(n):"—";
const time=(value:string|number|null|undefined)=>{
  if(!value)return "—";const t=new Date(value);
  return Number.isFinite(t.valueOf())?
    t.toLocaleString("ru-RU",{timeZone:"UTC",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"})+" UTC":"—";
};
const errorText=(e:unknown)=>e instanceof Error?e.message:"Данные временно недоступны.";
function Heading({category,title,description}:{category:string;title:string;description:string}){
  return <header className="vc112-heading"><span>{category}</span><h3>{title}</h3><p>{description}</p></header>;
}
function Metric({name,value,negative=false,note}:{name:string;value:string;negative?:boolean;note?:string}){
  return <div className="vc112-metric"><small>{name}</small><strong data-negative={negative}>{value}</strong>{note&&<span>{note}</span>}</div>;
}
type Fill={id:string;action:"BUY"|"CLOSE";recorded_at:string;modeled_price:number;
  notional_usd:number;fee_usd:number;pnl_usd:number|null;reason:string};
type Run={id:string;public_observer:boolean;symbol:string;strategy:string;status:string;
  created_at:string;last_observed_at:string|null;initial:number;equity:number;realized:number;
  fees:number;fills:Fill[]};
const number=(x:unknown):x is number=>typeof x==="number"&&Number.isFinite(x);
function parseRuns(v:unknown,publicOnly:boolean):Run[]{
  const raw=(v as {runs?:unknown}|null)?.runs;
  if(!Array.isArray(raw))return [];
  return raw.flatMap((r:unknown)=>{
    if(!r||typeof r!=="object")return [];
    const x=r as Partial<Run>;
    if(typeof x.id!=="string"||typeof x.public_observer!=="boolean"||
      x.public_observer!==publicOnly||typeof x.strategy!=="string"||
      typeof x.symbol!=="string"||typeof x.status!=="string"||
      typeof x.created_at!=="string"||!number(x.initial)||x.initial<=0||
      !number(x.equity)||!number(x.realized)||!number(x.fees)||!Array.isArray(x.fills))return [];
    const fills=x.fills.filter((f):f is Fill=>!!f&&typeof f.id==="string"&&
      (f.action==="BUY"||f.action==="CLOSE")&&typeof f.recorded_at==="string"&&
      number(f.modeled_price)&&(f.pnl_usd===null||number(f.pnl_usd))&&number(f.fee_usd)&&
      number(f.notional_usd)).slice(0,60);
    return [{id:x.id,public_observer:x.public_observer,created_at:x.created_at,
      symbol:x.symbol,strategy:x.strategy,status:x.status,initial:x.initial,equity:x.equity,
      realized:x.realized,fees:x.fees,last_observed_at:x.last_observed_at??null,fills}];
  });
}
/** Strict private journal: preserve nullable P&L and normalize validated SQL numerics. */
function parsePrivateJournal(v:unknown):Run[]{
  if(!isPaperRunsEnvelope(v,"private")||!hasUniquePaperRunIds(v.runs)||!v.runs.every(row=>isPaperTransportRun(row)&&(row as Record<string,unknown>)["public_observer"]===false))throw Error("PAPER_UNVERIFIED_DASHBOARD");
  return v.runs.map(row=>{
    const r=row as Record<string,unknown>;
    const fills=(r["fills"] as Record<string,unknown>[]).map(f=>({id:f["id"] as string,action:f["action"] as Fill["action"],recorded_at:f["recorded_at"] as string,modeled_price:Number(f["modeled_price"]),notional_usd:Number(f["notional_usd"]),fee_usd:Number(f["fee_usd"]),pnl_usd:f["pnl_usd"]===null?null:Number(f["pnl_usd"]),reason:f["reason"] as string})).sort((a,b)=>Date.parse(b.recorded_at)-Date.parse(a.recorded_at)).slice(0,60);
    return {id:r["id"] as string,public_observer:false,symbol:r["symbol"] as string,strategy:r["strategy"] as string,status:r["status"] as string,created_at:r["created_at"] as string,last_observed_at:r["last_observed_at"] as string|null,initial:Number(r["initial"]),equity:Number(r["equity"]),realized:Number(r["realized"]),fees:Number(r["fees"]),fills};
  });
}
const models=[
  {id:"VETO_GUARDED",label:"VP-01 · VETO Fusion",description:"Тренд, пробой и проверка свежего стакана L2.",risk:"Качество данных, спред, ликвидность."},
  {id:"MOMENTUM",label:"VP-02 · Momentum",description:"SMA 5/20 на подтверждённых минутных свечах.",risk:"Ложные сигналы в боковике, издержки."},
  {id:"MEAN_REVERSION",label:"VP-03 · Mean Reversion",description:"Отклонение от средней с фильтрами волатильности.",risk:"Сильный тренд может продолжиться."},
  {id:"BREAKOUT",label:"VP-04 · Breakout",description:"Пробой предыдущего диапазона.",risk:"Ложный пробой, импульс, проскальзывание."},
] as const;
const modelNotesEn = {
  VETO_GUARDED: ["Trend, breakout and a freshness check on the L2 order book.", "Data quality, spreads and liquidity."],
  MOMENTUM: ["5/20 SMA on verified closed one-minute candles.", "Range-bound signals and trading costs."],
  MEAN_REVERSION: ["Deviation from the mean with volatility filters.", "A strong trend can persist."],
  BREAKOUT: ["Break of the preceding trading range.", "False breakouts, sudden moves and slippage."],
} as const;
const research=["Structure Break / BOS","EMA 9/21 Trend Rider","Donchian 20",
  "MACD + ADX","Directional ADX","Bollinger Mean Reversion",
  "RSI(2) Pullback","Volatility Squeeze","AUTO_REGIME"];

export function VetoChartsExchangeReadOnly(){
  const [address,setAddress]=useState(()=>{try{return localStorage.getItem(localKey)??"";}catch{return "";}});
  const [result,setResult]=useState<HyperliquidAccountSnapshot|null>(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const revision=useRef(0);
  const connect=async()=>{
    if(!isHyperliquidAddress(address)||busy)return;
    const current=++revision.current;setBusy(true);setError("");setResult(null);
    try{
      const snapshot=await fetchHyperliquidAccount(address);
      if(revision.current!==current)return;
      setResult(snapshot);
      try{localStorage.setItem(localKey,address);}catch{/* private mode */}
    }catch(e){if(revision.current===current)setError(errorText(e));}
    finally{if(revision.current===current)setBusy(false);}
  };
  const retireAddress=()=>{
    ++revision.current;setResult(null);setError("");setBusy(false);
  };
  const editAddress=(value:string)=>{
    retireAddress();setAddress(value.trim());
  };
  const clear=()=>{
    retireAddress();setAddress("");
    try{localStorage.removeItem(localKey);}catch{/* private mode */}
  };
  useEffect(()=>()=>{revision.current++;},[]);
  const journal=result?buildJournalAnalytics(result.fills):null;
  return <section className="vc112-root" data-v112-exchange-readonly>
    <Heading category="VETO / CONNECTED RESEARCH" title="Подключение биржи"
      description="Hyperliquid · наблюдение за портфелем по публичному адресу. Без подписи, seed-фразы, API-ключей и исполнения ордеров."/>
    <div className="vc112-safety"><ShieldCheck size={18}/> READ ONLY · Биржа не получает торговых инструкций от VETO.</div>
    <div className="vc112-connect">
      <label htmlFor="vc112-address">Публичный адрес Hyperliquid (0x…)</label>
      <div><input id="vc112-address" value={address} autoComplete="off" spellCheck={false}
        maxLength={42} placeholder="0x…" onChange={e=>editAddress(e.target.value)}/>
        <button type="button" disabled={!isHyperliquidAddress(address)||busy} onClick={()=>void connect()}>
          <RefreshCw size={16}/>{busy?"Читаем…":"Подключить"}</button></div>
      <p>Адрес хранится только в этом браузере. Не передавайте приватные ключи: они здесь не нужны.
        {address&&<button className="vc112-quiet" type="button" onClick={clear}>Очистить</button>}</p>
    </div>
    {error&&<p className="vc112-error" role="alert"><CircleAlert size={17}/>{error}</p>}
    {!result?<div className="vc112-empty"><Wallet size={26}/><strong>{busy?"Загружаем реальные данные…":"Портфель не открыт"}</strong>
      <p>Введите публичный адрес кошелька, чтобы посмотреть позиции и историю исполнений.</p></div>:<>
      <div className="vc112-status"><CheckCircle2 size={16}/> Источник: Hyperliquid Info API · {time(result.fetchedAt)}</div>
      <p className="vc112-note">Адрес наблюдения: <bdi>{result.address}</bdi></p>
      <div className="vc112-metrics">
        <Metric name="Стоимость аккаунта" value={money(result.accountValue)}/>
        <Metric name="Свободные средства" value={money(result.withdrawable)}/>
        <Metric name="Использованная маржа" value={money(result.marginUsed)}/>
        <Metric name="Открытые позиции" value={String(result.positions.length)}/>
      </div>
      <h4>Позиции · {result.positions.length}</h4>
      {result.positions.length?<div className="vc112-scroll"><table><thead><tr>
        <th>Рынок</th><th>Сторона</th><th>Размер</th><th>Цена входа</th><th>uPnL</th></tr></thead><tbody>
        {result.positions.slice(0,40).map((p,i)=><tr key={p.symbol+i}><td>{p.symbol}</td><td>{p.side}</td>
          <td>{p.size}</td><td>{money(p.entryPrice)}</td><td data-negative={p.unrealizedPnl<0}>{plus(p.unrealizedPnl)}</td>
        </tr>)}</tbody></table></div>:<p className="vc112-emptyline">Нет открытых позиций.</p>}
      <h4>Дневник исполнений · {result.fills.length}</h4>
      <p className="vc112-note">Это доступные по API исполнения, не полная история всех сделок. Метрики ниже рассчитаны по исполнениям, а не по объединённым позициям.</p>
      {journal&&<div className="vc112-metrics">
        <Metric name="Исполнений" value={String(journal.total)}/>
        <Metric name="Реализованный P&L после комиссий" value={plus(journal.netPnl)} negative={journal.netPnl<0}/>
        <Metric name="Комиссии" value={money(journal.fees)}/>
        <Metric name="Среднее / исполнение" value={plus(journal.expectancy)} negative={journal.expectancy<0}/>
      </div>}
      {result.fills.length?<div className="vc112-scroll"><table><thead><tr>
        <th>Время UTC</th><th>Рынок</th><th>Действие</th><th>Цена</th><th>Закрытый P&L</th><th>Комиссия</th>
      </tr></thead><tbody>{result.fills.slice(0,60).map((f,i)=><tr key={(f.hash??f.coin+"-"+f.time)+i}>
        <td>{time(f.time)}</td><td>{f.coin}</td><td>{f.direction}</td><td>{money(f.price)}</td>
        <td data-negative={f.closedPnl<0}>{plus(f.closedPnl)}</td><td>{money(f.fee)}</td></tr>)}</tbody></table></div>:
        <p className="vc112-emptyline">Исполнений нет.</p>}
      {journal?.behavioralFlags.map(flag=><p className="vc112-warning" key={flag.key}>
        <CircleAlert size={16}/><span><strong>{flag.title}:</strong> {flag.detail}</span></p>)}
    </>}
    <p className="vc112-disclaimer"><LockKeyhole size={15}/> Real Trading закрыт. Адрес не доказывает владение счётом; ордера не отправляются.</p>
  </section>;
}

export function VetoChartsPaperJournal({userId}:{userId:string}){
  const [runs,setRuns]=useState<Run[]>([]);
  const [selected,setSelected]=useState("");
  const [busy,setBusy]=useState(true),[error,setError]=useState("");
  const epoch=useRef(0);
  const reload=useCallback(async()=>{
    const request=++epoch.current;setBusy(true);setError("");
    try{
      if(!api)throw Error("Сервер Paper Bot недоступен.");
      const auth=await api.auth.getUser();
      if(auth.error||!auth.data.user||auth.data.user.id!==userId)
        throw Error("Сессия истекла. Выполните вход повторно.");
      const response=await withPaperReadDeadline(signal=>api.rpc("veto_chart_paper_dashboard").abortSignal(signal),12000);
      if(response.error)throw response.error;
      const verified=await api.auth.getUser();
      if(request!==epoch.current)return;
      if(verified.error||verified.data.user?.id!==userId)throw Error("PAPER_OWNER_CHANGED");
      const mine=parsePrivateJournal(response.data);
      setRuns(mine);setSelected(previous=>mine.some(x=>x.id===previous)?previous:mine[0]?.id??"");
    }catch{if(request===epoch.current){setRuns([]);setSelected("");setError("Paper ledger unavailable / Журнал недоступен");}}
    finally{if(request===epoch.current)setBusy(false);}
  },[userId]);
  useEffect(()=>{
    void reload();let timer:number|undefined;
    const subscription=api?.auth.onAuthStateChange((event,session)=>{
      if(event==="INITIAL_SESSION"||event==="TOKEN_REFRESHED"&&session?.user.id===userId)return;
      epoch.current++;setRuns([]);setSelected("");setError("");setBusy(true);
      window.clearTimeout(timer);
      if(session?.user.id===userId)timer=window.setTimeout(()=>void reload(),0);
      else {setBusy(false);setError("Sign in again / Войдите повторно");}
    });
    return()=>{epoch.current++;window.clearTimeout(timer);subscription?.data.subscription.unsubscribe();};
  },[reload,userId]);
  const run=runs.find(x=>x.id===selected)??runs[0];
  const fills=run?[...run.fills].sort((a,b)=>Date.parse(b.recorded_at)-Date.parse(a.recorded_at)):[];
  const closed=fills.filter(x=>x.action==="CLOSE");
  return <section className="vc112-root" data-v112-paper-journal>
    <Heading category="VETO / PERSONAL PAPER LEDGER" title="Торговый дневник"
      description="Действительные записи серверных виртуальных исполнений твоих ботов. Мы не генерируем историю задним числом."/>
    <div className="vc112-toolbar"><span><History size={16}/> Мои Paper-боты: {runs.length}</span>
      <button type="button" disabled={busy} onClick={()=>void reload()}><RefreshCw size={15}/>Обновить</button></div>
    {error&&<p className="vc112-error" role="alert"><CircleAlert size={16}/>{error}</p>}
    {!runs.length&&!error?<div className="vc112-empty"><BookOpen size={24}/><strong>{busy?"Загрузка журнала…":"Нет виртуальных сделок"}</strong>
      <p>Запусти своего Paper-бота в терминале. После настоящих серверных исполнений записи появятся здесь.</p>
      <Link to="/veto-charts" className="vc112-link">Перейти в Paper Bot <ArrowRight size={16}/></Link>
    </div>:<>
      <div className="vc112-chips">{runs.map(r=><button type="button" key={r.id} aria-pressed={selected===r.id}
        onClick={()=>setSelected(r.id)}>{r.symbol} · {r.strategy}</button>)}</div>
      {run&&<>
        <div className="vc112-status"><Activity size={16}/>{run.status} · {run.symbol}
          · последний тик {time(run.last_observed_at)}</div>
        <div className="vc112-metrics">
          <Metric name="Виртуальный капитал" value={money(run.equity)}/>
          <Metric name="Результат от старта" value={(100*(run.equity/run.initial-1)).toFixed(2)+"%"}
            negative={run.equity<run.initial} note="Наблюдение, не прогноз"/>
          <Metric name="Закрытий в последних записях" value={String(closed.length)}/>
          <Metric name="Реализованный P&L" value={plus(run.realized)} negative={run.realized<0}/>
        </div>
        <h4>Последние исполнения · {run.strategy} (до 60 записей)</h4>
        {fills.length?<div className="vc112-scroll"><table><thead><tr><th>UTC</th><th>Действие</th>
          <th>Цена</th><th>Объём</th><th>P&L</th><th>Причина</th></tr></thead><tbody>
          {fills.map(f=><tr key={f.id}><td>{time(f.recorded_at)}</td><td>{f.action}</td>
            <td>{money(f.modeled_price)}</td><td>{money(f.notional_usd)}</td>
            <td data-negative={f.pnl_usd!==null&&f.pnl_usd<0}>{f.pnl_usd===null?"—":plus(f.pnl_usd)}</td><td>{f.reason}</td>
          </tr>)}</tbody></table></div>:<p className="vc112-emptyline">Наблюдения есть, но виртуальных исполнений пока нет.</p>}
        <p className="vc112-note">Выше показана только быстрая сводка недавних событий. Полная история
          и статистика по всем сохранённым событиям — в разделе ниже.</p>
        <Suspense fallback={<p className="vc112-emptyline">Загружаем серверную историю…</p>}>
          <VetoChartsPaperEvidence key={run.id} runId={run.id} publicObserver={false}/>
        </Suspense>
      </>}
    </>}
    <p className="vc112-disclaimer"><ShieldCheck size={15}/> Личные записи загружаются через серверный RPC, фильтрующий данные по владельцу. Real Trading выключен.</p>
  </section>;
}

export function VetoChartsQuantLab(){
  const {locale}=useI18n();
  const ru=locale==="ru";
  const [runs,setRuns]=useState<Run[]>([]);
  const [evidenceRun,setEvidenceRun]=useState<string|null>(null);
  const [busy,setBusy]=useState(true),[error,setError]=useState("");
  const epoch=useRef(0);
  const load=useCallback(async()=>{
    const request=++epoch.current;setBusy(true);setError("");
    try{
      if(!api)throw Error("Публичный Paper-сервер недоступен.");
      const reply=await api.rpc("veto_chart_paper_public_runs");
      if(reply.error)throw reply.error;
      if(request===epoch.current)setRuns(parseRuns(reply.data,true));
    }catch(e){if(request===epoch.current){setError(errorText(e));setRuns([]);}}
    finally{if(request===epoch.current)setBusy(false);}
  },[]);
  useEffect(()=>{void load();return()=>{epoch.current++;};},[load]);
  return <section className="vc112-root" data-v112-quant-lab>
    <div className="vi-product-masthead vi-quant-masthead">
      <Heading category={ru?"Проверка гипотез":"Hypothesis testing"} title="Strategy Lab"
        description={ru?"Сопоставьте исторические тесты с наблюдениями на виртуальном капитале и проверьте ограничения стратегии."
          :"Compare historical tests with forward observations using virtual capital and review the strategy’s limits."}/>
      <VetoProductArt kind="layers"/>
    </div>
    <div className="vc112-toolbar">
      <h4><FlaskConical size={17}/>{ru?"Стратегии Paper Trading":"Paper Trading strategies"}</h4>
      <button type="button" onClick={()=>void load()} disabled={busy}><RefreshCw size={15}/>{ru?"Обновить":"Refresh"}</button>
    </div>
    {busy&&<p className="vc112-emptyline" role="status">{ru?"Получаем наблюдения…":"Loading observations…"}</p>}
    {error&&<p className="vc112-error" role="alert"><CircleAlert size={16}/>{ru?"Не удалось загрузить наблюдения.":"Could not load observations."}</p>}
    <div className="vc112-models">{models.map(m=>{
      const observed=runs.filter(x=>x.strategy===m.id);
      return <article className="vc112-model" key={m.id}>
        <div className="vc112-model-title"><ChartNoAxesCombined size={18}/><strong>{m.label}</strong></div>
        <p>{ru?m.description:modelNotesEn[m.id][0]}</p><small>{ru?m.risk:modelNotesEn[m.id][1]}</small>
        {observed.length?observed.map(r=><div className="vc112-observation" key={r.id}>
          <span>{r.symbol} · {r.status} · {ru?"с":"since"} {new Date(r.created_at).toLocaleString(ru?"ru-RU":"en-GB",{timeZone:"UTC",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})} UTC</span>
          <strong data-negative={r.equity<r.initial}>
            {(100*(r.equity/r.initial-1)).toFixed(2)}%</strong>
          <span>{ru?"Закрытий":"Closed trades"}: {r.fills.filter(f=>f.action==="CLOSE").length}</span>
        </div>):<div className="vc112-no-observation"><CloudOff size={15}/> {busy?(ru?"Загрузка…":"Loading…"):(ru?"Нет публичного Paper-прогона":"No public Paper run")}</div>}
      </article>;
    })}</div>
    <section className="vc115-public-selector" data-v115-public-proof>
      <div className="vc115-public-heading">
        <h4>{ru?"История публичных запусков":"Public run history"}</h4>
        <p>{ru?"Выберите запуск, чтобы посмотреть журнал Paper Trading и сохранённые исполнения."
          :"Select a run to inspect the Paper Trading ledger and its recorded fills."}</p>
      </div>
      <div className="vc115-public-tabs">
        {runs.map(r=><button key={r.id} type="button"
          aria-pressed={evidenceRun===r.id}
          onClick={()=>setEvidenceRun(previous=>previous===r.id?null:r.id)}>
          {r.symbol} / {r.strategy} · {evidenceRun===r.id?(ru?"Скрыть":"Hide"):(ru?"История":"History")}
        </button>)}
      </div>
      {evidenceRun&&runs.some(r=>r.id===evidenceRun)&&
        <Suspense fallback={<p className="vc112-emptyline">{ru?"Читаем историю наблюдений…":"Loading run history…"}</p>}>
          <VetoChartsPaperEvidence key={evidenceRun} runId={evidenceRun} publicObserver={true}/>
        </Suspense>}
      {!runs.length&&!busy&&!error&&<p className="vc112-emptyline" role="status">
        {ru?"Публичных наблюдений пока нет.":"No public observations are available yet."}
      </p>}
    </section>
    <article className="vc112-pipeline"><small>{ru?"Исследование":"Research"}</small>
      <h4>{ru?"Экспериментальные гипотезы":"Experimental hypotheses"}</h4>
      <p>{ru?"Результаты исторических тестов учитываются отдельно от наблюдений Paper Trading."
        :"Historical test results are tracked separately from Paper Trading observations."}</p>
      <div>{research.map(x=><span key={x}>{x}</span>)}</div></article>
    <Suspense fallback={<p className="vc112-emptyline">{ru?"Загружаем инструмент исторической проверки…":"Loading the historical test tool…"}</p>}>
      <VetoChartsValidationPanel/>
    </Suspense>
    <section className="vc114-forward-evidence" data-v114-forward-evidence>
   <div className="vc114-evidence-head"><span>VETO / PROOF DESK</span>
    <h4>{ru?"Исторические тесты и Paper Trading":"Historical tests and Paper Trading"}</h4>
    <p>{ru?"Сравнивайте оба источника наблюдений отдельно. P&L Paper Trading рассчитывается по журналу симуляции."
      :"Review each source of evidence separately. Paper Trading P&L comes from the simulation ledger."}</p>
   </div>
   <div className="vc114-evidence-grid">
    {([
      ["MOMENTUM","Trend / SMA","MOMENTUM_PROXY"],
      ["MEAN_REVERSION","Mean Reversion","REVERSION_PROXY"],
      ["BREAKOUT","Breakout","BREAKOUT_PROXY"],
    ] as const).map(([strategy,label,prototype])=>{
      const paper=runs.find(r=>r.strategy===strategy);
      const age=paper?Date.now()-Date.parse(paper.created_at):0;
      const timeSinceLast=paper?.last_observed_at?
        Date.now()-Date.parse(paper.last_observed_at):Number.POSITIVE_INFINITY;
      const fresh=!!paper&&Number.isFinite(timeSinceLast)&&
        timeSinceLast>=-5000&&timeSinceLast<180000;
      const closes=paper?.fills.filter(f=>f.action==="CLOSE").length??0;
      const returnPct=paper&&paper.initial>0?100*(paper.equity/paper.initial-1):null;
      return <div key={strategy} className="vc114-proof-row">
        <div className="vc114-proof-identity"><strong>{label}</strong>
          <span>{ru?"История":"Historical"} · {prototype}</span>
          <small>Paper · {strategy} · {ru?"решения по минутным свечам":"one-minute decisions"}</small></div>
        <div className="vc114-proof-observation">
          {paper?<><span>{ru?"ПУБЛИЧНЫЙ FORWARD PAPER":"PUBLIC FORWARD PAPER"}</span>
            <strong data-negative={(returnPct??0)<0}>{returnPct===null?"—":
              (returnPct>=0?"+":"")+returnPct.toFixed(2)+"%"}</strong>
            <small>{closes} {ru?"закрытий среди последних 60 событий":"closes among the latest 60 events"} ·
              {Number.isFinite(age)&&age>=0?Math.floor(age/86400000)+(ru?" дн.":" days"):"—"} ·
              {fresh?(ru?"свежие данные":"recent data"):(ru?"данные устарели":"stale data")}</small>
          </>:<><span>FORWARD PAPER</span><strong>{ru?"Нет прогона":"No run"}</strong>
            <small>{ru?"Публичного непрерывного запуска пока нет":"No continuous public run for this strategy"}</small></>}</div>
        <div className="vc114-proof-status"><ShieldCheck size={15}/>
          {ru?"Нужна независимая проверка · Live Trading отключён":"Independent verification required · Live Trading disabled"}</div>
      </div>;
    })}
   </div>
   <p className="vc114-evidence-foot">{ru
    ?"Окно последних событий отражает только часть истории. Для независимой проверки нужны заранее зафиксированные правила, полная историческая выборка и длительный прогон без изменений параметров."
    :"The recent-event window covers part of the history. Independent validation needs preregistered rules, a complete historical sample and a longer run with fixed parameters."}</p>
  </section>
  <div className="vc112-standards"><h4><ShieldCheck size={19}/> {ru?"Критерии допуска":"Review criteria"}</h4>
      <ol>
        <li>{ru?"Целостность данных и отсутствие утечки из будущего.":"Data integrity and no look-ahead."}</li>
        <li>{ru?"Независимый walk-forward и испытания вне выборки.":"Independent walk-forward and out-of-sample tests."}</li>
        <li>{ru?"Комиссии, funding, ликвидность, проскальзывание и задержки.":"Fees, funding, liquidity, slippage and latency."}</li>
        <li>{ru?"Сопоставимый forward-прогон с контрольной стратегией.":"A comparable forward run and a control strategy."}</li>
        <li>{ru?"Достаточная выборка, лимиты просадки и аварийная остановка.":"An adequate sample, drawdown limits and emergency stop."}</li>
      </ol>
    </div>
    <p className="vc112-disclaimer"><LockKeyhole size={15}/> {ru
      ?"Live Trading отключён. Прошлые результаты не гарантируют будущих."
      :"Live Trading is disabled. Past performance does not guarantee future results."}</p>
  </section>;
}
