import { Link } from "@tanstack/react-router";
import { Activity, ArrowRight, ArrowUpRight, BookOpen, Database, FlaskConical, ShieldCheck, Waypoints } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { useActiveAsset } from "@/lib/active-asset-context";
import { usePublicDatasetProof } from "@/data/intelligence/use-public-dataset-proof";
import { formatPublicEvidenceNumber, type PublicEvidenceNumber } from "@/domain/public-dataset-proof";
import { useDecisionRadar } from "@/data/intelligence/use-veto-live";
import "./public-intelligence.css";

function Time({ value, ru }: { value: string | null; ru: boolean }) {
  if (!value || !Number.isFinite(Date.parse(value))) return <span>—</span>;
  return <time dateTime={value}>{new Date(value).toLocaleString(ru ? "ru-RU" : "en-US", { timeZone: "UTC", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "short", year: "numeric" })} UTC</time>;
}
function EvidenceCard({ label, metric, ru, caption }: { label: string; metric: PublicEvidenceNumber; ru: boolean; caption: string }) {
  return <article className="veto-evidence-stat">
    <div className="veto-evidence-stat-top"><span>{label}</span><span className={metric.status === "CURRENT" ? "veto-evidence-indicator is-current" : "veto-evidence-indicator"}>{metric.status === "CURRENT" ? (ru ? "ПРОВЕРЕНО" : "REPORTED") : (ru ? "НЕТ СВЕЖИХ ДАННЫХ" : "NOT CURRENT")}</span></div>
    <div className="veto-evidence-number">{formatPublicEvidenceNumber(metric.value, ru ? "ru" : "en")}</div>
    <p>{caption}</p>
    <small>{ru ? "Источник обновлён: " : "Source refreshed: "}<Time value={metric.updatedAt} ru={ru}/></small>
  </article>;
}
export function PublicDataEvidence() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const { evidence, state } = usePublicDatasetProof();
  return <section className="veto-public-evidence" aria-labelledby="dataset-proof-heading" id="dataset">
    <div className="veto-evidence-intro">
      <div><div className="veto-evidence-kicker"><Database size={14}/>{ru ? "ПРОВЕРЯЕМАЯ ИНФРАСТРУКТУРА" : "MEASURABLE INFRASTRUCTURE"}</div>
      <h2 id="dataset-proof-heading">{ru ? "За каждым решением — данные. Не обещания." : "Behind every decision: evidence. Not promises."}</h2></div>
      <Link to="/data" className="veto-evidence-link">{ru ? "Открыть Data Observatory" : "Explore Data Observatory"}<ArrowUpRight size={17}/></Link>
    </div>
    <div className="veto-evidence-metrics" aria-busy={state === "LOADING"}>
      <EvidenceCard label="RAW + DERIVED RECORDS" metric={evidence.rawAndFeatureRows} ru={ru} caption={ru ? "Рыночные наблюдения и вычисленные факторы; это не сделки пользователей." : "Market observations and derived features; not user trades."}/>
      <EvidenceCard label="DECISION RECORDS" metric={evidence.decisionRecords} ru={ru} caption={ru ? "Записи системных решений; не исполненные ордера." : "System decision records, not executed orders."}/>
      <EvidenceCard label="MEASURED OUTCOMES" metric={evidence.measuredOutcomes} ru={ru} caption={ru ? "Наблюдения после решений, а не доказанная доходность." : "Post-decision observations, not verified investment returns."}/>
    </div>
    <div className="veto-evidence-foot">
      <span><ShieldCheck size={14}/>{ru ? "Агрегированные показатели из публичного каталога VETO · обновление источника отдельно от страницы" : "Aggregates from VETO's public catalog · source freshness shown per metric"}</span>
      <span>{ru ? "Реально наблюдаемые биржевые потоки: " : "Observed market-data feeds: "}{evidence.observedVenues.length > 0 ? evidence.observedVenues.join(" · ").toUpperCase() : (ru ? "не подтверждено" : "unavailable")}</span>
    </div>
  </section>;
}
export function PublicMarketPulse() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const radar = useDecisionRadar(["BTC", "ETH", "SOL"]);
  const {symbol:selectedSymbol,setSymbol}=useActiveAsset();
  const snapshots = [...radar.snapshots].sort((a,b)=>Number(b.symbol===selectedSymbol)-Number(a.symbol===selectedSymbol)).slice(0,3);
  return <section className="veto-market-pulse" aria-label={ru ? "Текущие решения VETO" : "VETO observed market decisions"}>
    <div className="veto-pulse-head"><div className="veto-evidence-kicker"><Activity size={14}/>VETO / LIVE OBSERVATORY</div><span className="veto-pulse-head-note">{ru ? "Публичные наблюдения · без торговых команд" : "Public observations · no trade execution"}</span></div>
    <div className="veto-pulse-statement">{ru ? "Решение важнее прогноза." : "Decision before prediction."}</div>
    <div className="veto-pulse-list">{snapshots.map(s => {
      const fresh = s.isLive && s.updatedAt > 0 && Date.now() - s.updatedAt <= 60_000 && s.updatedAt <= Date.now() + 5_000;
      const state = fresh ? s.state : "—";
      return <button type="button" className="veto-pulse-row" data-selected={s.symbol===selectedSymbol} aria-pressed={s.symbol===selectedSymbol} aria-label={ru?`Выбрать ${s.symbol} для всего VETO`:`Select ${s.symbol} across VETO`} onClick={()=>setSymbol(s.symbol)} key={s.symbol}>
        <div className="veto-pulse-symbol"><span className="veto-pulse-orb"/><b>{s.symbol}</b><small>{fresh ? (ru ? "ДАННЫЕ АКТУАЛЬНЫ" : "FRESH EVIDENCE") : (ru ? "ОЖИДАНИЕ ДАННЫХ" : "AWAITING EVIDENCE")}</small></div>
        <div className={fresh ? "veto-pulse-decision" : "veto-pulse-decision is-unavailable"}>{state}</div>
        <div className="veto-pulse-time">{s.updatedAt ? new Date(s.updatedAt).toLocaleTimeString(ru ? "ru-RU" : "en-US", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC" : "—"}</div>
      </button>;
    })}</div>
    <div className="veto-pulse-footer"><span>{ru ? "WAIT и VETO — допустимые результаты. Не торговый сигнал." : "WAIT and VETO are valid outcomes. Not trading signals."}</span><Link to="/live">{ru ? "Открыть решения и источники" : "Inspect decisions & evidence"}<ArrowRight size={15}/></Link></div>
  </section>;
}
const RESEARCH = [
  {number:"01", title:"Financial Frontier", descRu:"Публичный научный журнал, гипотезы, отрицательные результаты и методология.", descEn:"Published experiments, falsification, negative results and methodology.",statusRu:"ПУБЛИЧНЫЙ ЖУРНАЛ",statusEn:"PUBLIC JOURNAL",url:"/frontier" as const,icon:FlaskConical},
  {number:"02", title:"VETO Academy",descRu:"Книга, обучение риску и научные лаборатории. Без обещаний заработка.",descEn:"A book, risk education and research labs. No profit promises.",statusRu:"ПУБЛИЧНАЯ БЕТА",statusEn:"PUBLIC BETA",url:"/academy" as const,icon:BookOpen},
  {number:"03", title:"Discovery Bench",descRu:"Проверка гипотез и репликации; исследование отдельно от торговли.",descEn:"Hypothesis testing and replication; separate from capital allocation.",statusRu:"ИССЛЕДОВАНИЕ",statusEn:"RESEARCH",url:"/academy/discovery" as const,icon:Waypoints},
];
export function PublicResearchExperience(){
  const {locale}=useI18n(); const ru=locale==="ru";
  return <section className="veto-research-map" id="research" aria-labelledby="research-map-heading">
    <div className="veto-evidence-kicker"><FlaskConical size={14}/>VETO RESEARCH & DISCOVERY</div>
    <h2 id="research-map-heading">{ru ? "Мы публикуем не только результаты. Мы публикуем пределы наших знаний." : "Our research includes the results that did not work."}</h2>
    <p className="veto-research-intro">{ru ? "Исследовательский слой существует отдельно от торгового контура. Неподтверждённые гипотезы не получают право управлять капиталом." : "Research stays separate from trade authority. Unverified hypotheses never receive capital permission."}</p>
    <div className="veto-research-grid">{RESEARCH.map(({number,title,descRu,descEn,statusRu,statusEn,url,icon:Icon})=><Link to={url} className="veto-research-cell" key={number}>
      <div className="veto-research-cell-top"><span>{number} / RESEARCH DIVISION</span><Icon size={20}/></div>
      <h3>{title}</h3><p>{ru?descRu:descEn}</p><div className="veto-research-cell-bottom"><span>{ru?statusRu:statusEn}</span><ArrowUpRight size={19}/></div>
    </Link>)}</div>
    <p className="veto-research-warning">{ru ? "Alpha Factory и автономные научные циклы остаются экспериментальными и не представлены как запущенные production-сервисы." : "Alpha Factory and autonomous scientific cycles remain experimental; they are not represented as active production services."}</p>
  </section>;
}
