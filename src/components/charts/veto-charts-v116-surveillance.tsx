/**
 * V116 read-only prospective paper monitoring.
 * Two fixed UTC-relative 24h windows; NO real orders, no automatic promotion.
 * Historical evaluator source tags are visible only if actually recorded.
 */
import {useCallback,useEffect,useRef,useState} from "react";
import {Activity,AlertTriangle,Clock3,Code2,RefreshCw,ShieldCheck} from "lucide-react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {withPaperReadDeadline} from "@/domain/veto-charts-paper-read-deadline";
import {validPaperSurveillanceWindows} from "@/domain/veto-paper-surveillance-windows";
import "./veto-charts-v116-surveillance.css";
type WindowEvidence={label:"LATEST_24H"|"PRIOR_24H";start_at:string;end_at:string;
 first_observed_at:string|null;last_observed_at:string|null;observed_ticks:number;
 coverage_pct:number;closed_trades:number;first_equity:number|null;last_equity:number|null;
 return_pct:number|null;max_drawdown_pct:number;largest_missing_minutes:number};
type Surveillance={
 schema_version:1;mode:"PAPER_RESEARCH_SURVEILLANCE";run_id:string;public_observer:boolean;
 symbol:string;strategy:string;as_of:string;fresh:boolean;
 windows:WindowEvidence[];review_reason:string;needs_review:boolean;
 evaluator_source_version:string|null;
 evaluator_source_version_status:"UNATTESTED_HISTORY"|"MULTIPLE_EVALUATOR_VERSIONS"|
  "PARTIALLY_TAGGED_HISTORY"|"SINGLE_EVALUATOR_SOURCE_TAG";
 versioned_ticks_48h:number;unversioned_ticks_48h:number;distinct_evaluator_versions_48h:number;
 execution_risk_policy_version:"NOT_ATTESTED";
 historical_strategy_changes_verified:false;
 eligible_for_real_trading:false;statistical_significance_verified:false;
};
const api=vetoChartsSupabase();
const labels:Record<string,string>={
 STALE_MARKET_OBSERVATIONS:"Нет достаточно свежих серверных наблюдений",
 INCOMPLETE_MINUTE_HISTORY:"Недостаточное покрытие минутных наблюдений",
 EVALUATOR_VERSION_CHANGE:"Зафиксировано изменение версии исходного кода анализатора",
 INSUFFICIENT_CLOSED_TRADES:"Недостаточно закрытых сделок для сравнения двух периодов",
 INSUFFICIENT_EQUITY_EVIDENCE:"Недостаточно рыночных снимков для расчёта",
 POTENTIAL_PERFORMANCE_DEGRADATION:"Возможно ухудшение: требуется независимая проверка",
 NO_PRELIMINARY_ALERT:"Предварительные сигналы ухудшения не выявлены",
};
const versions:Record<string,string>={
 UNATTESTED_HISTORY:"История без подтверждённой версии",
 PARTIALLY_TAGGED_HISTORY:"Часть истории без версии",
 MULTIPLE_EVALUATOR_VERSIONS:"В истории несколько версий анализатора",
 SINGLE_EVALUATOR_SOURCE_TAG:"Одна записанная версия анализатора",
};
const numeric=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
function parse(value:unknown,runId:string,publicOnly:boolean):Surveillance{
 if(!value||typeof value!=="object")throw Error("INVALID_SURVEILLANCE_RESPONSE");
 const x=value as Partial<Surveillance>;
 if(x.schema_version!==1||x.mode!=="PAPER_RESEARCH_SURVEILLANCE"||
  x.run_id!==runId||x.public_observer!==publicOnly||
  x.eligible_for_real_trading!==false||x.statistical_significance_verified!==false||
  x.historical_strategy_changes_verified!==false||
  x.execution_risk_policy_version!=="NOT_ATTESTED"||
  !validPaperSurveillanceWindows(x)||!Array.isArray(x.windows)||x.windows.length!==2||
  typeof x.needs_review!=="boolean"||typeof x.review_reason!=="string"||
  typeof x.evaluator_source_version_status!=="string"||
  !numeric(x.versioned_ticks_48h)||!numeric(x.unversioned_ticks_48h))
  throw Error("INVALID_SURVEILLANCE_RESPONSE");
 for(const w of x.windows){
  if(!w||!["LATEST_24H","PRIOR_24H"].includes(w.label)||
    !numeric(w.observed_ticks)||!numeric(w.coverage_pct)||!numeric(w.closed_trades)||
    !numeric(w.max_drawdown_pct)||!numeric(w.largest_missing_minutes)||
    (w.return_pct!==null&&!numeric(w.return_pct)))
    throw Error("INVALID_SURVEILLANCE_WINDOW");
 }
 return x as Surveillance;
}
const pct=(value:number|null)=>value===null||!numeric(value)?"—":
 (value>=0?"+":"")+value.toFixed(2)+"%";
const time=(v:string|null)=>v&&Number.isFinite(Date.parse(v))?
 new Date(v).toLocaleString("ru-RU",{timeZone:"UTC",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"})+" UTC":"—";
export function VetoChartsPaperSurveillance({runId,publicObserver}:{
 runId:string;publicObserver:boolean;
}){
 const [data,setData]=useState<Surveillance|null>(null);
 const [loading,setLoading]=useState(false);
 const [error,setError]=useState("");
 const sequence=useRef(0);
 const verifiedOwner=useRef<string|null>(null);
 const refresh=useCallback(async()=>{
  const request=++sequence.current;setLoading(true);setError("");setData(null);
  try{
   if(!api)throw Error("PAPER_SERVER_NOT_CONFIGURED");
   const before=await withPaperReadDeadline(()=>api.auth.getUser(),12000);
   if(request!==sequence.current)return;
   const owner=before.error?null:before.data.user?.id??null;
   if(!owner)throw Error("PAPER_OWNER_UNVERIFIED");
   verifiedOwner.current=owner;
   const result=await withPaperReadDeadline(signal=>api.rpc("veto_chart_paper_surveillance",{p_run_id:runId}).abortSignal(signal),12000);
   if(request!==sequence.current)return;
   if(result.error)throw result.error;
   const after=await withPaperReadDeadline(()=>api.auth.getUser(),12000);
   if(request!==sequence.current)return;
   if(after.error||after.data.user?.id!==owner||verifiedOwner.current!==owner)throw Error("PAPER_OWNER_CHANGED");
   const parsed=parse(result.data,runId,publicObserver);
   setData(parsed);
  }catch{
   if(request===sequence.current){verifiedOwner.current=null;setData(null);setError("Surveillance unavailable / Монитор недоступен.");}
  }finally{if(request===sequence.current)setLoading(false);}
 },[runId,publicObserver]);
 useEffect(()=>{
  const subscription=api?.auth.onAuthStateChange((event,session)=>{
   if(event==="INITIAL_SESSION")return;
   const incoming=event==="SIGNED_OUT"?null:session?.user.id??null;
   if(verifiedOwner.current!==null&&incoming===verifiedOwner.current)return;
   sequence.current++;verifiedOwner.current=null;
   setData(null);setLoading(false);setError("Session changed / Сессия изменилась. Обновите журнал.");
  });
  void refresh();
  return()=>{sequence.current++;verifiedOwner.current=null;subscription?.data.subscription.unsubscribe();};
 },[refresh]);
 return <section className="vc116-surveillance" data-v116-surveillance>
  <header><div><span><Activity size={16}/> VETO / STRATEGY SURVEILLANCE</span>
   <h4>Контроль стратегии · 48 часов</h4>
   <p>Два заранее определённых 24-часовых периода. Изменения доходности и качества данных
    здесь обозначают повод для проверки, а не статистическое доказательство.</p></div>
   <button type="button" disabled={loading} onClick={()=>void refresh()}>
    <RefreshCw size={15}/>{loading?"Читаем…":"Обновить"}</button></header>
  {error&&<p className="vc116-error" role="alert"><AlertTriangle size={16}/>{error}</p>}
  {!data&&!error&&<div className="vc116-loading" role="status"><Clock3 size={17}/>Читаем наблюдения…</div>}
  {data&&<>
   <div className="vc116-flag" data-review={data.needs_review}>
    {data.needs_review?<AlertTriangle size={19}/>:<ShieldCheck size={19}/>}
    <div><strong>{labels[data.review_reason]??data.review_reason}</strong>
     <span>{data.fresh?"Текущий поток наблюдений свежий.":"Текущий поток не подтверждён как свежий."}
       {" "}Нет автоматического разрешения на реальные сделки.</span></div>
   </div>
   <div className="vc116-windows">
    {data.windows.map(w=><article key={w.label}>
     <div className="vc116-window-head"><small>{w.label==="LATEST_24H"?"ПОСЛЕДНИЕ 24 ЧАСА":"ПРЕДЫДУЩИЕ 24 ЧАСА"}</small>
       <span>{time(w.last_observed_at)}</span></div>
     <strong data-negative={(w.return_pct??0)<0}>{pct(w.return_pct)}</strong>
     <div className="vc116-window-grid">
      <span>Покрытие минут <b>{w.coverage_pct.toFixed(1)}%</b></span>
      <span>Закрытых сделок <b>{w.closed_trades}</b></span>
      <span>Наблюдений <b>{w.observed_ticks}</b></span>
      <span>Max DD <b>{w.max_drawdown_pct.toFixed(2)}%</b></span>
      <span>Макс. пропуск <b>{w.largest_missing_minutes.toFixed(0)} мин.</b></span>
     </div>
    </article>)}
   </div>
   <div className="vc116-provenance">
    <div><Code2 size={17}/><strong>История версий</strong></div>
    <p>{versions[data.evaluator_source_version_status]??data.evaluator_source_version_status}</p>
    <div className="vc116-version"><span>Исходный код анализатора</span><code>{data.evaluator_source_version??"НЕ ПОДТВЕРЖДЁН"}</code></div>
    <div className="vc116-version"><span>Наблюдения с меткой / без метки за 48 ч</span>
     <strong>{data.versioned_ticks_48h} / {data.unversioned_ticks_48h}</strong></div>
    <p>Метка версии относится только к исходному коду анализатора.
     Серверные правила исполнения и управления риском отдельно пока не версифицированы.
     Старым событиям версия задним числом не приписывается.</p>
   </div>
   <p className="vc116-disclosure"><ShieldCheck size={16}/>
    RESEARCH ONLY. Ни один сигнал не включает Real Trading. Внешний независимый
    неизменяемый аудит и статистическая значимость пока не подтверждены.</p>
  </>}
 </section>;
}
