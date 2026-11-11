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
import {CHARTS_RESEARCH_STRATEGIES} from "@/domain/veto-charts-strategy-registry";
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
  notional_usd:number;fee_usd:number;pnl_usd:number;reason:string};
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
      number(f.modeled_price)&&number(f.pnl_usd)&&number(f.fee_usd)&&
      number(f.notional_usd)).slice(0,60);
    return [{id:x.id,public_observer:x.public_observer,created_at:x.created_at,
      symbol:x.symbol,strategy:x.strategy,status:x.status,initial:x.initial,equity:x.equity,
      realized:x.realized,fees:x.fees,last_observed_at:x.last_observed_at??null,fills}];
  });
}
const models=[
  {id:"VETO_GUARDED",label:"VP-01 · VETO Fusion",description:"Тренд, пробой и проверка свежего стакана L2.",risk:"Качество данных, спред, ликвидность."},
  {id:"MOMENTUM",label:"VP-02 · Momentum",description:"SMA 5/20 на подтверждённых минутных свечах.",risk:"Ложные сигналы в боковике, издержки."},
  {id:"MEAN_REVERSION",label:"VP-03 · Mean Reversion",description:"Отклонение от средней с фильтрами волатильности.",risk:"Сильный тренд может продолжиться."},
  {id:"BREAKOUT",label:"VP-04 · Breakout",description:"Пробой предыдущего диапазона.",risk:"Ложный пробой, импульс, проскальзывание."},
] as const;
const research=CHARTS_RESEARCH_STRATEGIES.map(spec=>spec.title);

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
  const clear=()=>{
    ++revision.current;setAddress("");setResult(null);setError("");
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
        maxLength={42} placeholder="0x…" onChange={e=>setAddress(e.target.value.trim())}/>
        <button type="button" disabled={!isHyperliquidAddress(address)||busy} onClick={()=>void connect()}>
          <RefreshCw size={16}/>{busy?"Читаем…":"Подключить"}</button></div>
      <p>Адрес хранится только в этом браузере. Не передавайте приватные ключи: они здесь не нужны.
        {address&&<button className="vc112-quiet" type="button" onClick={clear}>Очистить</button>}</p>
    </div>
    {error&&<p className="vc112-error" role="alert"><CircleAlert size={17}/>{error}</p>}
    {!result?<div className="vc112-empty"><Wallet size={26}/><strong>{busy?"Загружаем реальные данные…":"Портфель не открыт"}</strong>
      <p>Введите публичный адрес кошелька, чтобы посмотреть позиции и историю исполнений.</p></div>:<>
      <div className="vc112-status"><CheckCircle2 size={16}/> Источник: Hyperliquid Info API · {time(result.fetchedAt)}</div>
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
      const response=await api.rpc("veto_chart_paper_dashboard");
      if(response.error)throw response.error;
      if(request!==epoch.current)return;
      const mine=parseRuns(response.data,false);
      setRuns(mine);setSelected(previous=>mine.some(x=>x.id===previous)?previous:mine[0]?.id??"");
    }catch(e){if(request===epoch.current){setRuns([]);setError(errorText(e));}}
    finally{if(request===epoch.current)setBusy(false);}
  },[userId]);
  useEffect(()=>{void reload();return()=>{epoch.current++;};},[reload]);
  const run=runs.find(x=>x.id===selected)??runs[0];
  const fills=run?[...run.fills].sort((a,b)=>Date.parse(b.recorded_at)-Date.parse(a.recorded_at)):[];
  const closed=fills.filter(x=>x.action==="CLOSE");
  return <section className="vc112-root" data-v112-paper-journal>
    <Heading category="VETO / PERSONAL PAPER LEDGER" title="Торговый дневник"
      description="Действительные записи серверных виртуальных исполнений твоих ботов. Мы не генерируем историю задним числом."/>
    <div className="vc112-toolbar"><span><History size={16}/> Мои Paper-боты: {runs.length}</span>
      <button type="button" disabled={busy} onClick={()=>void reload()}><RefreshCw size={15}/>Обновить</button></div>
    {error&&<p className="vc112-error" role="alert"><CircleAlert size={16}/>{error}</p>}
    {!runs.length?<div className="vc112-empty"><BookOpen size={24}/><strong>{busy?"Загрузка журнала…":"Нет виртуальных сделок"}</strong>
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
          <Metric name="Закрытых исполнений" value={String(closed.length)}/>
          <Metric name="Реализованный P&L" value={plus(run.realized)} negative={run.realized<0}/>
        </div>
        <h4>Последние исполнения · {run.strategy} (до 60 записей)</h4>
        {fills.length?<div className="vc112-scroll"><table><thead><tr><th>UTC</th><th>Действие</th>
          <th>Цена</th><th>Объём</th><th>P&L</th><th>Причина</th></tr></thead><tbody>
          {fills.map(f=><tr key={f.id}><td>{time(f.recorded_at)}</td><td>{f.action}</td>
            <td>{money(f.modeled_price)}</td><td>{money(f.notional_usd)}</td>
            <td data-negative={f.pnl_usd<0}>{plus(f.pnl_usd)}</td><td>{f.reason}</td>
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
    <Heading category="VETO / QUANT RESEARCH" title="Strategy Lab"
      description="Гипотезы, реальные серверные Paper-наблюдения и критерии допуска. Ни одна модель пока не сертифицирована как прибыльная."/>
    <div className="vc112-toolbar"><span><FlaskConical size={17}/> 4 серверные стратегии</span>
      <button type="button" onClick={()=>void load()} disabled={busy}><RefreshCw size={15}/>Обновить</button></div>
    {error&&<p className="vc112-error" role="alert"><CircleAlert size={16}/>{error}</p>}
    <div className="vc112-models">{models.map(m=>{
      const observed=runs.filter(x=>x.strategy===m.id);
      return <article className="vc112-model" key={m.id}>
        <div className="vc112-model-title"><ChartNoAxesCombined size={18}/><strong>{m.label}</strong></div>
        <p>{m.description}</p><small>{m.risk}</small>
        {observed.length?observed.map(r=><div className="vc112-observation" key={r.id}>
          <span>{r.symbol} · {r.status} · с {time(r.created_at)}</span>
          <strong data-negative={r.equity<r.initial}>
            {(100*(r.equity/r.initial-1)).toFixed(2)}%</strong>
          <span>Закрытий: {r.fills.filter(f=>f.action==="CLOSE").length}</span>
        </div>):<div className="vc112-no-observation"><CloudOff size={15}/> Нет публичного forward-прогона</div>}
      </article>;
    })}</div>
    <section className="vc115-public-selector" data-v115-public-proof>
      <div className="vc115-public-heading">
        <h4>Полные результаты серверного Paper</h4>
        <p>Выбери публичного бота: метрики по всей сохранённой истории и
          последовательная загрузка старых сделок. Это не backtest.</p>
      </div>
      <div className="vc115-public-tabs">
        {runs.map(r=><button key={r.id} type="button"
          aria-pressed={evidenceRun===r.id}
          onClick={()=>setEvidenceRun(previous=>previous===r.id?null:r.id)}>
          {r.symbol} / {r.strategy} · {evidenceRun===r.id?"Скрыть":"История"}
        </button>)}
      </div>
      {evidenceRun&&runs.some(r=>r.id===evidenceRun)&&
        <Suspense fallback={<p className="vc112-emptyline">Читаем историю наблюдений…</p>}>
          <VetoChartsPaperEvidence key={evidenceRun} runId={evidenceRun} publicObserver={true}/>
        </Suspense>}
      {!runs.length&&!busy&&<p className="vc112-emptyline">
        Публичные наблюдения временно недоступны. Историю невозможно подтвердить без серверных данных.
      </p>}
    </section>
    <article className="vc112-pipeline"><small>RESEARCH ONLY · НЕ ДОПУЩЕНЫ К СЕРВЕРНОЙ ТОРГОВЛЕ</small>
      <h4>Ещё 9 гипотез из экспериментальной ветки</h4>
      <p>Donchian 20 доступен ниже как отдельная историческая Long/Flat-адаптация для BTC/ETH 1h.
        Остальные реализации остаются в исходной ветке. Backtest не считается реальной доходностью Paper Bot.</p>
      <div>{research.map(x=><span key={x}>{x}</span>)}</div></article>
    <Suspense fallback={<p className="vc112-emptyline">Загружаем инструмент исторической проверки…</p>}>
      <VetoChartsValidationPanel/>
    </Suspense>
    <section className="vc114-forward-evidence" data-v114-forward-evidence>
   <div className="vc114-evidence-head"><span>VETO / PROOF DESK</span>
    <h4>Историческая модель ≠ реальная Paper-стратегия</h4>
    <p>Это две отдельные категории наблюдений. Ни один результат исторической свечной модели
      не переносится в P&L серверного Paper Bot и не используется как доказательство прибыльности.</p>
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
          <span>История: {prototype} · свечной прототип</span>
          <small>Paper: {strategy} · серверные минутные решения, иная логика/период</small></div>
        <div className="vc114-proof-observation">
          {paper?<><span>ПУБЛИЧНЫЙ FORWARD PAPER</span>
            <strong data-negative={(returnPct??0)<0}>{returnPct===null?"—":
              (returnPct>=0?"+":"")+returnPct.toFixed(2)+"%"}</strong>
            <small>{closes} закрытий из доступных 60 событий ·
              с момента создания {Number.isFinite(age)&&age>=0?
                Math.floor(age/86400000)+" дней":"—"} ·
              {fresh?" свежие данные":" устаревшие данные"}</small>
          </>:<><span>FORWARD PAPER</span><strong>Нет прогона</strong>
            <small>Публичного непрерывного бота по этой гипотезе пока нет</small></>}</div>
        <div className="vc114-proof-status"><ShieldCheck size={15}/>
          Недостаточно независимых доказательств · Real Trading закрыт</div>
      </div>;
    })}
   </div>
   <p className="vc114-evidence-foot">Серверные результаты фактически наблюдаются, но
     последние события ограничены по хранению; число закрытий в этом окне не означает
     полный срок жизни стратегии. Для независимой проверки нужны заранее
     зарегистрированные правила, исторически полная выборка и продолжительный
     forward-прогон без изменений параметров.</p>
  </section>
  <div className="vc112-standards"><h4><ShieldCheck size={19}/> Проверка перед допуском</h4>
      <ol><li>Данные с проверкой целостности и без подсматривания в будущее.</li>
        <li>Независимый walk-forward и вневыборочные испытания.</li>
        <li>Комиссии, funding, ликвидность, проскальзывание и задержки.</li>
        <li>Сопоставимый forward-прогон с контрольной стратегией.</li>
        <li>Достаточное число исполнений, контроль просадки и аварийная остановка.</li></ol>
    </div>
    <p className="vc112-disclaimer"><LockKeyhole size={15}/> HFT и Real Trading пока недоступны. Прошлая доходность даже при положительных результатах не гарантирует будущую.</p>
  </section>;
}
