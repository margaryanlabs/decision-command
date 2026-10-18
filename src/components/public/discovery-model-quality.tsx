import { Activity, AlertTriangle, ArrowDownRight, BrainCircuit, ClipboardCheck, Clock3, FlaskConical, GitBranch, LockKeyhole, ShieldCheck } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { usePublicEvidence } from "@/data/intelligence/use-public-evidence";
import "./discovery-model-quality.css";

type QualitySummary = {
  model_protocol: string; pattern: string; evidence_origin: string | null;
  registered_cases: number; pending_cases: number; missing_followups: number;
  observed_followups: number; observed_conditions: number; wrong_direction: number;
  below_threshold: number; below_absolute_threshold: number; diagnosed_missing: number;
  not_yet_diagnosed: number; paired_controls: number; positive_relative_moves: number;
  observed_utc_weeks: number; validation_week_cases: number; exploration_week_cases: number;
  minimum_mature_cases: number | null; minimum_utc_weeks: number | null;
  review_status: "INSUFFICIENT_EVIDENCE" | "READY_FOR_HUMAN_REVIEW";
  independently_validated: false; eligible_for_trading: false;
};
type Diagnostic = {
  hypothesis_id: string; symbol: string; model_protocol: string;
  pattern: string; direction: string;
  registered_at: string; outcome_status: string; classification: string;
  raw_source_move_pct: number | null; scored_move_pct: number | null;
  frozen_threshold_pct: number;
  logged_at: string;
};
type RegisteredModel = {
  protocol: string; evaluation_protocol: string;
  evidence_origin: "EXISTING_PROTOCOL" | "PREREGISTERED_FUTURE";
  registered_in_registry_at: string;
  minimum_mature_cases: number; minimum_utc_weeks: number;
  automatic_model_promotion: boolean;
};
const names: Record<string, [string,string]> = {
  PRICE_DISLOCATION: ["Price dislocation", "Отклонение цены"],
  FUNDING_PRESSURE: ["Funding pressure", "Аномалия funding"],
  HIGH_TURNOVER: ["High turnover", "Высокая оборачиваемость"],
};
const diagnosisLabels: Record<string,[string,string]> = {
  WRONG_DIRECTION: ["Wrong direction", "Ошибка направления"],
  BELOW_MOVE_THRESHOLD: ["Move below threshold", "Недостаточное движение"],
  BELOW_ABSOLUTE_THRESHOLD: ["Absolute move too small", "Недостаточная амплитуда"],
  CONDITION_OBSERVED: ["Price condition observed", "Условие по цене выполнено"],
  MISSING_FUTURE_RECEIPT: ["Missing future receipt", "Нет будущей котировки"],
};
const fmt=(n:number|null)=> n===null||!Number.isFinite(n) ? "—" : (n>=0?"+":"")+n.toFixed(3)+"%";
const time=(x:string,ru:boolean)=>{
  const t=Date.parse(x);
  return Number.isFinite(t) ? new Date(t).toLocaleString(ru?"ru-RU":"en-GB",{
    timeZone:"UTC",day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit",
  })+" UTC" : "—";
};
export function DiscoveryModelQuality() {
  const {locale}=useI18n();
  const ru=locale==="ru";
  const summaries=usePublicEvidence<QualitySummary>(
    "/veto_discovery_sr_quality_summary?select=*&order=model_protocol.asc,pattern.asc&limit=50",30_000);
  const diagnostics=usePublicEvidence<Diagnostic>(
    "/veto_discovery_sr_quality_diagnostics?select=hypothesis_id,symbol,model_protocol,pattern,direction,registered_at,outcome_status,classification,raw_source_move_pct,scored_move_pct,frozen_threshold_pct,logged_at&order=logged_at.desc&limit=15",30_000);
  const registry=usePublicEvidence<RegisteredModel>(
    "/veto_discovery_sr_model_registry?select=protocol,evaluation_protocol,evidence_origin,registered_in_registry_at,minimum_mature_cases,minimum_utc_weeks,automatic_model_promotion&order=registered_in_registry_at.desc&limit=10",60_000);
  const loading=[summaries,diagnostics,registry].some(x=>x.transport==="CONNECTING");
  const error=[summaries,diagnostics,registry].some(x=>["MISSING_ENV","DEGRADED"].includes(x.transport));
  const active=registry.rows[0];
  const total=summaries.rows.reduce((acc,x)=>{
    acc.registered+=x.registered_cases;acc.observed+=x.observed_followups;
    acc.wrong+=x.wrong_direction;acc.missing+=x.missing_followups;
    return acc;
  },{registered:0,observed:0,wrong:0,missing:0});
  const reviewReady=summaries.rows.some(x=>x.review_status==="READY_FOR_HUMAN_REVIEW");
  return <section className="veto-quality" aria-labelledby="veto-quality-title">
    <div className="veto-quality__header">
      <div>
        <div className="veto-quality__eyebrow"><BrainCircuit size={15}/> VETO / PROSPECTIVE MODEL QUALITY / 06</div>
        <h4 id="veto-quality-title">{ru?"Проверка качества исследовательских моделей":"Prospective model-quality diagnostics"}</h4>
        <p>{ru
          ?"Система самостоятельно классифицирует причины ошибок только после получения проверенной будущей котировки. Исследования разделены по версиям протокола и датам; автоматического изменения модели или торговли нет."
          :"The server classifies failures only after verifying a genuinely future source quote. Evidence is grouped by immutable model protocol and UTC research weeks; no automatic retuning or trade authorization."}</p>
      </div>
      <div className="veto-quality__state" data-state={reviewReady?"ready":"locked"}>
        {reviewReady?<ClipboardCheck size={15}/>:<LockKeyhole size={15}/>}
        {reviewReady?(ru?"ДОСТУПЕН РУЧНОЙ РАЗБОР":"MANUAL REVIEW ELIGIBLE"):
          (ru?"ПРОВЕРКА МОДЕЛИ НЕ ЗАВЕРШЕНА":"MODEL NOT VALIDATED")}
      </div>
    </div>
    {error?<div className="veto-quality__notice"><AlertTriangle size={16}/>
      {ru?"Нельзя прочитать серверную статистику; анализ скрыт.":"Cannot verify server quality records; statistics are suppressed."}</div>:
    loading?<div className="veto-quality__notice"><Clock3 size={16}/>
      {ru?"Загружаются реальные диагностические записи…" : "Loading source-backed model diagnostics…"}</div>:<>
      <div className="veto-quality__summary">
        <div><small><GitBranch size={14}/>{ru?"ЗАРЕГИСТРИРОВАНО":"REGISTERED"}</small><strong>{total.registered}</strong></div>
        <div><small><Activity size={14}/>{ru?"С БУДУЩИМИ ДАННЫМИ":"OBSERVED"}</small><strong>{total.observed}</strong></div>
        <div><small><ArrowDownRight size={14}/>{ru?"НЕВЕРНОЕ НАПРАВЛЕНИЕ":"WRONG DIRECTION"}</small><strong>{total.wrong}</strong></div>
        <div><small><Clock3 size={14}/>{ru?"ПРОПУСКИ КОТИРОВОК":"MISSING QUOTES"}</small><strong>{total.missing}</strong></div>
      </div>
      <div className="veto-quality__protocol">
        <div><small>{ru?"ИССЛЕДУЕМЫЙ ПРОТОКОЛ":"REGISTERED RESEARCH PROTOCOL"}</small>
          <strong>{active?.protocol??"—"}</strong>
          <p>{active?.evidence_origin==="EXISTING_PROTOCOL"
            ?(ru?"Протокол существовал до создания этого регистра. Не выдаём его за заранее зарегистрированную новую версию.":"This protocol predated the model registry; NOT retroactively claimed as a newly preregistered model.")
            :(ru?"Версии исследуются отдельно, без объединения несопоставимых результатов.":"Model versions are evaluated separately without mixing noncomparable results.")}</p>
        </div>
        <span><ShieldCheck size={15}/>{ru?"АВТОПОВЫШЕНИЕ ЗАПРЕЩЕНО":"NO AUTOMATIC PROMOTION"}</span>
      </div>
      {summaries.rows.length?<div className="veto-quality__cards">
        {summaries.rows.map(row=>{
          const minimum=row.minimum_mature_cases??30;
          const weeks=row.minimum_utc_weeks??3;
          const enough=row.review_status==="READY_FOR_HUMAN_REVIEW";
          return <article className="veto-quality__card" key={row.model_protocol+"/"+row.pattern}>
            <div className="veto-quality__card-top">
              <strong>{names[row.pattern]?.[ru?1:0]??row.pattern}</strong>
              <span>{enough?(ru?"ТРЕБУЕТ РАЗБОРА":"READY TO REVIEW"):(ru?"МАЛАЯ ВЫБОРКА":"INSUFFICIENT SAMPLE")}</span>
            </div>
            <div className="veto-quality__count"><strong>{row.observed_followups}</strong>
              <span> / {minimum} {ru?"проверенных случаев":"observed cases"}</span></div>
            <div className="veto-quality__track"><div style={{width:Math.min(100,100*row.observed_followups/Math.max(1,minimum))+"%"}}/></div>
            <div className="veto-quality__details">
              <span>{ru?"Недель UTC":"UTC weeks"} <b>{row.observed_utc_weeks}/{weeks}</b></span>
              <span>{ru?"Неверное направление":"Wrong direction"} <b>{row.wrong_direction}</b></span>
              <span>{ru?"Меньше порога":"Below threshold"} <b>{row.below_threshold+row.below_absolute_threshold}</b></span>
              <span>{ru?"Условие цены выполнено":"Price threshold reached"} <b>{row.observed_conditions}</b></span>
              <span>{ru?"Не удалось проверить":"Missing / unclassified"} <b>{row.missing_followups+row.not_yet_diagnosed}</b></span>
              <span>{ru?"Парные контроля":"Peer controls"} <b>{row.paired_controls}</b></span>
            </div>
            <div className="veto-quality__cohort">
              {ru?"Исследовательские / контрольные недели":"Exploration / validation-week observations"}
              <b>{row.exploration_week_cases} / {row.validation_week_cases}</b>
            </div>
          </article>;
        })}
      </div>:<div className="veto-quality__notice">
        {ru?"Пока нет зарегистрированных исследовательских случаев.":"No registered research cases yet."}
      </div>}
      <div className="veto-quality__history">
        <strong>{ru?"ПОСЛЕДНИЕ РАЗОБРАННЫЕ НАБЛЮДЕНИЯ":"LATEST DIAGNOSED CASES"}</strong>
        {diagnostics.rows.slice(0,6).map(row=><div className="veto-quality__event" key={row.hypothesis_id}>
          <div><b>{row.symbol} · {row.pattern.replaceAll("_"," ")}</b>
            <small>{time(row.registered_at,ru)} · {row.direction}</small></div>
          <div><span data-result={row.classification==="CONDITION_OBSERVED"?"observed":"other"}>
            {diagnosisLabels[row.classification]?.[ru?1:0]??row.classification}</span>
            <small>{ru?"Движение":"Observed move"} {fmt(row.raw_source_move_pct)}</small></div>
        </div>)}
        {!diagnostics.rows.length?<p>{ru?"Пока ни одной завершённой диагностики.":"No completed diagnostic records yet."}</p>:null}
      </div>
    </>}
    <footer className="veto-quality__footer">
      <FlaskConical size={17}/>
      <span>{ru
        ?"Отрицательный результат сохраняется как отрицательный. Проверка минимум 30 завершённых наблюдений за 3 недели — лишь допуск к ручному изучению, а НЕ доказательство прогностического преимущества. Будущие версии должны регистрироваться до первых прогнозов и тестироваться отдельно; нельзя выбирать пороги по результатам этих же наблюдений."
        :"A failed observation stays failed. At least 30 outcomes across 3 UTC weeks is only a gate for manual review, NOT proof of predictive edge. Future candidate versions must be registered before their first forecasts and evaluated separately; no hindsight threshold optimization."}</span>
    </footer>
  </section>;
}
