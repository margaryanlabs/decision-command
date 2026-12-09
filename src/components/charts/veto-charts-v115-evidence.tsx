/**
 * V115: full-retention, owner-checked paper evidence.
 * Only user-authenticated, read-only RPC access; never creates orders.
 * Public observations remain visibly distinct from personal Paper runs.
 */
import {lazy,Suspense,useCallback,useEffect,useMemo,useRef,useState} from "react";
import {Activity,AlertTriangle,BookOpen,ChartNoAxesCombined,
  ChevronDown,Clock3,RefreshCw,ShieldCheck} from "lucide-react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {withPaperReadDeadline} from "@/domain/veto-charts-paper-read-deadline";
import "./veto-charts-v115-evidence.css";

type EquitySample={at:string;equity:number};
type PaperFill={id:string;slot:string;action:"BUY"|"CLOSE";symbol:string;
  modeled_price:number;market_price:number;notional_usd:number;
  fee_usd:number;pnl_usd:number;reason:string;recorded_at:string};
type Evidence={
  id:string;schema_version:number;mode:string;public_observer:boolean;
  symbol:string;strategy:string;status:string;
  created_at:string;last_observed_at:string|null;
  initial_usd:number;equity_usd:number;realized_usd:number;
  fees_usd:number;full_fill_count:number;full_closed_count:number;
  full_profitable_closed_count:number;closed_pnl_usd:number;
  closed_win_rate_pct:number|null;closed_profit_factor:number|null;
  tick_count:number;observed_since:string|null;observed_until:string|null;
  observed_days:number;minute_coverage_pct:number|null;largest_gap_minutes:number;
  max_observed_drawdown_pct:number;feed_fresh:boolean;
  forward_sample_minimums_met:boolean;
  eligible_for_real_trading:false;independent_performance_proof:false;
  equity_samples:EquitySample[];fills:PaperFill[];
  has_more:boolean;next_before:string|null;
};
const VetoChartsPaperSurveillance=lazy(()=>import("./veto-charts-v116-surveillance")
 .then(module=>({default:module.VetoChartsPaperSurveillance})));
const VetoChartsPaperAudit=lazy(()=>import("./veto-charts-v117-audit")
 .then(module=>({default:module.VetoChartsPaperAudit})));
const client=vetoChartsSupabase();
const number=(n:unknown):n is number=>typeof n==="number"&&Number.isFinite(n);
const money=(n:number|null)=>n===null||!number(n)?"—":
  new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(n);
const ratio=(n:number|null,digits=2)=>n===null||!number(n)?"—":n.toFixed(digits)+"%";
const date=(v:string|null)=>v&&Number.isFinite(Date.parse(v))?
  new Date(v).toLocaleString("ru-RU",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit",timeZone:"UTC"})+" UTC":"—";
function decode(raw:unknown,expectedId:string,publicOnly:boolean):Evidence{
 if(!raw||typeof raw!=="object")throw Error("INVALID_EVIDENCE_RESPONSE");
 const x=raw as Partial<Evidence>;
 if(x.schema_version!==1||x.mode!=="FORWARD_PAPER_EVIDENCE"||
   x.id!==expectedId||x.public_observer!==publicOnly||
   x.eligible_for_real_trading!==false||
   x.independent_performance_proof!==false||
   typeof x.strategy!=="string"||typeof x.status!=="string"||
   !number(x.initial_usd)||!number(x.equity_usd)||
   !number(x.full_fill_count)||!number(x.full_closed_count)||!Number.isSafeInteger(x.full_closed_count)||x.full_closed_count<0||!number(x.closed_pnl_usd)||
   !number(x.tick_count)||!number(x.max_observed_drawdown_pct)||
   !Array.isArray(x.equity_samples)||!Array.isArray(x.fills)||
   typeof x.has_more!=="boolean"||
   (x.next_before!==null&&typeof x.next_before!=="string"))
   throw Error("INVALID_EVIDENCE_RESPONSE");
 if(x.has_more&&!x.next_before)throw Error("INVALID_EVIDENCE_CURSOR");
 const samples=x.equity_samples.filter((e):e is EquitySample=>
   !!e&&typeof e.at==="string"&&number(e.equity)&&e.equity>=0);
 const fills=x.fills.filter((f):f is PaperFill=>
   !!f&&typeof f.id==="string"&&typeof f.slot==="string"&&
   (f.action==="BUY"||f.action==="CLOSE")&&number(f.pnl_usd)&&
   number(f.modeled_price)&&number(f.notional_usd)&&
   number(f.fee_usd)&&typeof f.reason==="string"&&
   typeof f.recorded_at==="string");
 return {...x,equity_samples:samples,fills} as Evidence;
}
function EquityGraph({samples,baseline}:{samples:EquitySample[];baseline:number}){
 const g=useMemo(()=>{
  if(samples.length<2)return null;
  const entries=samples.map(s=>({at:Date.parse(s.at),v:s.equity}))
    .filter(x=>Number.isFinite(x.at)&&number(x.v));
  if(entries.length<2)return null;
  const values=entries.map(x=>x.v);
  const hi=Math.max(...values,baseline),lo=Math.min(...values,baseline);
  const pad=Math.max((hi-lo)*.12,Math.abs(baseline)*.002,1e-5);
  const min=lo-pad,max=hi+pad;
  const first=entries[0]!.at,last=entries.at(-1)!.at;
  const x=(t:number)=>first===last?0:700*(t-first)/(last-first);
  const y=(v:number)=>146-135*(v-min)/(max-min);
  const points=entries.map((p,i)=>[x(p.at),y(p.v),i] as const);
  const line=points.map(([a,b],i)=>(i?"L":"M")+a.toFixed(2)+" "+b.toFixed(2)).join(" ");
  const fill=line+" L "+points.at(-1)![0].toFixed(2)+" 154 L "+points[0]![0].toFixed(2)+" 154 Z";
  const baseY=y(baseline);
  return {line,fill,baseY,negative:entries.at(-1)!.v<baseline};
 },[samples,baseline]);
 if(!g)return <p className="vc115-empty">Недостаточно наблюдений для кривой капитала.</p>;
 return <div className="vc115-chart" data-v115-equity-chart>
  <svg viewBox="0 0 700 154" role="img" aria-label="Кривая виртуального капитала по доступным серверным наблюдениям">
   <defs><linearGradient id="vc115-eq-fill" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0%" stopColor="#bb645d" stopOpacity=".26"/>
    <stop offset="100%" stopColor="#bb645d" stopOpacity="0"/>
   </linearGradient></defs>
   <path d={g.fill} fill="url(#vc115-eq-fill)"/>
   <path d={`M 0 ${g.baseY.toFixed(2)} L 700 ${g.baseY.toFixed(2)}`}
    stroke="#77757d" strokeWidth="1" strokeDasharray="5 6" opacity=".45"/>
   <path d={g.line} fill="none" stroke={g.negative?"#d36e69":"#b6c9be"}
    strokeWidth="2" strokeLinejoin="round" strokeLinecap="round"/>
  </svg>
  <div className="vc115-chart-labels"><span>{date(samples[0]?.at??null)}</span>
   <span>{date(samples.at(-1)?.at??null)}</span></div>
 </div>;
}
export function VetoChartsPaperEvidence({runId,publicObserver}:{
 runId:string;publicObserver:boolean;
}){
 const [data,setData]=useState<Evidence|null>(null);
 const [loading,setLoading]=useState(false);
 const [moreBusy,setMoreBusy]=useState(false);
 const [error,setError]=useState("");
 const epoch=useRef(0);
 const verifiedOwner=useRef<string|null>(null);
 const fetchPage=useCallback(async(cursor:string|null,replace:boolean)=>{
  const request=++epoch.current;
  if(replace){setLoading(true);setError("");setData(null);}
  else setMoreBusy(true);
  try{
   if(!client)throw Error("PAPER_SERVER_NOT_CONFIGURED");
   const before=await withPaperReadDeadline(()=>client.auth.getUser(),12000);
   if(request!==epoch.current)return;
   const owner=before.error?null:before.data.user?.id??null;
   if(!owner||(!replace&&verifiedOwner.current!==owner))throw Error("PAPER_OWNER_UNVERIFIED");
   verifiedOwner.current=owner;
   const {data:raw,error:apiError}=await withPaperReadDeadline(signal=>client.rpc("veto_chart_paper_evidence",{
    p_run_id:runId,p_before:cursor,p_page_limit:40,
   }).abortSignal(signal),12000);
   if(request!==epoch.current)return;
   if(apiError)throw apiError;
   const after=await withPaperReadDeadline(()=>client.auth.getUser(),12000);
   if(request!==epoch.current)return;
   if(after.error||after.data.user?.id!==owner||verifiedOwner.current!==owner)throw Error("PAPER_OWNER_CHANGED");
   const parsed=decode(raw,runId,publicObserver);
   setData(prev=>{
    if(replace||!prev)return parsed;
    const ids=new Set(prev.fills.map(x=>x.id));
    const unique=parsed.fills.filter(x=>!ids.has(x.id));
    return {...parsed,fills:[...prev.fills,...unique]};
   });
   setError("");
  }catch{
   if(request===epoch.current){
    verifiedOwner.current=null;
    setData(null);
    setError("Paper history unavailable / История недоступна. Обновите журнал.");
   }
  }finally{if(request===epoch.current){setLoading(false);setMoreBusy(false);}}
 },[runId,publicObserver]);
 useEffect(()=>{
  const subscription=client?.auth.onAuthStateChange((event,session)=>{
   if(event==="INITIAL_SESSION")return;
   const incoming=event==="SIGNED_OUT"?null:session?.user.id??null;
   if(verifiedOwner.current!==null&&incoming===verifiedOwner.current)return;
   epoch.current++;verifiedOwner.current=null;
   setData(null);setLoading(false);setMoreBusy(false);
   setError("Session changed / Сессия изменилась. Обновите журнал.");
  });
  void fetchPage(null,true);
  return()=>{epoch.current++;verifiedOwner.current=null;subscription?.data.subscription.unsubscribe();};
 },[fetchPage]);
 const profitPct=data&&data.initial_usd>0?
  (data.equity_usd/data.initial_usd-1)*100:null;
 return <section className="vc115-root" data-v115-paper-evidence>
  <header className="vc115-header"><div>
    <span>VETO / LONG-TERM FORWARD PAPER</span>
    <h4>Полная история наблюдений</h4>
    <p>{publicObserver?"Публичный исследовательский бот":"Личный виртуальный бот"} ·
     только сохранённые сервером события, без задним числом созданных сделок.</p>
   </div>
   <button type="button" onClick={()=>void fetchPage(null,true)} disabled={loading||moreBusy}>
    <RefreshCw size={15}/>{loading?"Читаем…":"Обновить"}</button>
  </header>
  {error&&<p className="vc115-error" role="alert"><AlertTriangle size={16}/>{error}</p>}
  {!data&&loading?<p className="vc115-loading" role="status"><Activity size={17}/>Получаем серверную историю…</p>:null}
  {data&&<>
   <div className="vc115-status"><ShieldCheck size={17}/>
    <div><strong>FORWARD PAPER · {data.status}</strong>
     <small>{data.feed_fresh?"Поток свежий":"Поток устарел или остановлен"} · последнее наблюдение {date(data.last_observed_at)}</small></div>
   </div>
   <div className="vc115-metrics">
    <div><small>Результат с начала</small>
     <strong data-negative={(profitPct??0)<0}>{ratio(profitPct)}</strong></div>
    <div><small>Все закрытия</small><strong>{data.full_closed_count}</strong></div>
    <div><small>Среднее P&L / закрытие · Paper</small><strong>{data.full_closed_count>0?money(data.closed_pnl_usd/data.full_closed_count):"—"}</strong></div>
    <div><small>Win rate закрытий</small><strong>{ratio(data.closed_win_rate_pct)}</strong></div>
    <div><small>Max DD по наблюдениям</small><strong>{ratio(data.max_observed_drawdown_pct)}</strong></div>
    <div><small>Наблюдаемый период</small><strong>{data.observed_days.toFixed(2)} д.</strong></div>
    <div><small>Покрытие минут</small><strong>{ratio(data.minute_coverage_pct)}</strong></div>
    <div><small>Всего событий</small><strong>{data.tick_count}</strong></div>
    <div><small>Все комиссии</small><strong>{money(data.fees_usd)}</strong></div>
   </div>
   <Suspense fallback={<p className="vc115-loading">Загружаем монитор стратегии…</p>}>
     <VetoChartsPaperSurveillance key={runId} runId={runId} publicObserver={publicObserver}/>
   </Suspense>
   <Suspense fallback={<p className="vc115-loading">Читаем V117 SHA-256 журнал…</p>}>
     <VetoChartsPaperAudit key={runId} runId={runId} publicObserver={publicObserver} evidenceSummary={data}/>
   </Suspense>
   <div className="vc115-sample">
    <span>{data.forward_sample_minimums_met?"Минимальная длительность и выборка набраны":"Недостаточная выборка для допуска"}</span>
    <strong>Real Trading: ЗАКРЫТ</strong>
   </div>
   <p className="vc115-detail">Порог наблюдений: 30 дней, 100 закрытий, покрытие минут от 95% и свежий поток.
    Это исследовательский фильтр, не сертификат прибыльности.
    Наибольший пропуск: {data.largest_gap_minutes.toFixed(1)} мин.
    Profit Factor закрытий: {data.closed_profit_factor===null?"—":data.closed_profit_factor.toFixed(2)}.
    Все закрытия и комиссии рассчитаны по имеющимся записям в БД. Среднее P&L — описательная статистика сохранённых закрытий, не прогноз математического ожидания будущих сделок.</p>
   <div className="vc115-section-heading"><ChartNoAxesCombined size={18}/><strong>История виртуального капитала</strong></div>
   <EquityGraph samples={data.equity_samples} baseline={data.initial_usd}/>
   <div className="vc115-section-heading"><BookOpen size={18}/>
    <strong>Полный журнал сделок</strong>
    <small>{data.fills.length} показано из {data.full_fill_count}</small></div>
   {data.fills.length?<div className="vc115-table"><table>
    <thead><tr><th>Слот UTC</th><th>Событие</th><th>Цена</th>
     <th>Объём</th><th>Комиссия</th><th>Результат</th><th>Причина</th></tr></thead>
    <tbody>{data.fills.map(f=><tr key={f.id}>
     <td>{date(f.slot)}</td><td>{f.action}</td>
     <td>{money(f.modeled_price)}</td><td>{money(f.notional_usd)}</td>
     <td>{money(f.fee_usd)}</td>
     <td data-negative={f.pnl_usd<0}>{money(f.pnl_usd)}</td>
     <td>{f.reason}</td>
    </tr>)}</tbody></table></div>:
    <p className="vc115-empty">Исполнений пока не было. Серверный бот может находиться в режиме ожидания.</p>}
   {data.has_more&&data.next_before&&<button className="vc115-more" type="button" disabled={moreBusy||loading}
    onClick={()=>void fetchPage(data.next_before,false)}>
    <ChevronDown size={18}/>{moreBusy?"Читаем старые записи…":"Загрузить более ранние сделки"}
   </button>}
   {!data.has_more&&data.full_fill_count>0&&
    (data.fills.length===data.full_fill_count?
     <p className="vc115-done">Показаны все {data.full_fill_count} сохранённых исполнений этого бота.</p>:
     <p role="status" className="vc115-error"><AlertTriangle size={16}/>
       Получено {data.fills.length} из {data.full_fill_count} событий.
       История неполная — обновите страницу и повторите загрузку.</p>)}
   <p className="vc115-warning"><AlertTriangle size={16}/>
    Виртуальное исполнение отличается от биржевого. Кривая построена по серверным снимкам,
    без независимого неизменяемого архива. Funding, очередь заявок и реальное проскальзывание
    полностью не подтверждены. Даже положительная статистика не гарантирует прибыль.</p>
  </>}
 </section>;
}
