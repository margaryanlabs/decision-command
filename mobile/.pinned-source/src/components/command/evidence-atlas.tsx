import { ArrowRight, CircleDashed, Clock3, Database, Eye, ShieldAlert } from "lucide-react";
import { Link } from "@tanstack/react-router";
import type { VetoLiveSnapshot, VetoLiveTimelineEvent } from "@/data/intelligence/use-veto-live";
import type { EvidenceAtlasPoint, EvidenceEventDot } from "@/domain/evidence-atlas";
import { projectEvidenceAtlas, projectEvidenceEvents } from "@/domain/evidence-atlas";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import { useI18n } from "@/lib/i18n";
import "./evidence-atlas.css";

type AtlasProps = {
  snapshots: readonly VetoLiveSnapshot[];
  selected: string;
  onSelect?: (symbol: string) => void;
  events?: readonly VetoLiveTimelineEvent[];
  mode?: "full" | "focus";
};

const scoreTypes = [
  { key: "coverage", en: "Evidence coverage", ru: "Покрытие доказательств", abbr: "COV" },
  { key: "integrity", en: "Data integrity", ru: "Целостность данных", abbr: "INT" },
  { key: "feed", en: "Feed integrity", ru: "Качество потока", abbr: "FEED" },
  { key: "time", en: "Time integrity", ru: "Качество времени", abbr: "TIME" },
  { key: "venues", en: "Venue health", ru: "Состояние бирж", abbr: "VEN" },
] as const;
const stateLabel: Record<EvidenceEventDot["state"], string> = {
  ENTER_LONG: "LONG",
  ENTER_SHORT: "SHORT",
  WAIT: "WAIT",
  VETO: "VETO",
};
const dateText = (date: number, ru: boolean) => new Date(date).toLocaleString(
  ru ? "ru-RU" : "en-US",
  { timeZone: "UTC", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" },
) + " UTC";
function AtlasMeter({ label, value, compact = false }: { label: string; value: number | null; compact?: boolean }) {
  return <div className={"veto-atlas-meter" + (compact ? " is-compact" : "")} aria-label={label}>
    <div className="veto-atlas-meter__caption"><span>{label}</span><strong>{value === null ? "—" : value.toFixed(0) + "%"}</strong></div>
    <div className="veto-atlas-meter__track" role={value === null ? undefined : "progressbar"}
      aria-valuemin={value === null ? undefined : 0}
      aria-valuemax={value === null ? undefined : 100}
      aria-valuenow={value === null ? undefined : value}
      aria-label={value === null ? undefined : label}>
      {value !== null ? <span style={{ width: value + "%" }} /> : <em aria-hidden="true" />}
    </div>
  </div>;
}
function AtlasDotTimeline({ dots, ru }: { dots: EvidenceEventDot[]; ru: boolean }) {
  const ordered = [...dots].reverse();
  return <div className="veto-atlas-history">
    <div className="veto-atlas-history__heading">
      <div><strong>{ru ? "Хронология наблюдаемых решений" : "Observed decision chronology"}</strong>
        <small>{ru ? "Фактические события за 24 часа. Между точками состояние неизвестно." : "Observed events in the last 24h. No inferred state between dots."}</small>
      </div>
      <span>{dots.length} {ru ? "событий" : "events"}</span>
    </div>
    {dots.length ? <>
      <div className="veto-atlas-history__plot" role="img"
        aria-label={ru ? `Распределение ${dots.length} событий решений по времени и типу` : `Distribution of ${dots.length} decision events by time and state`}>
        <div className="veto-atlas-history__labels" aria-hidden="true">
          <span>LONG</span><span>WAIT</span><span>VETO</span><span>SHORT</span>
        </div>
        <svg viewBox="0 0 600 210" preserveAspectRatio="none" aria-hidden="true">
          {[14,38,62,86].map(y=><line key={y} x1="0" x2="600" y1={y * 2.1} y2={y * 2.1} stroke="#ffffff" strokeOpacity=".09" strokeDasharray="3 7"/>)}
          {[0,150,300,450,600].map(x=><line key={x} x1={x} x2={x} y1="0" y2="210" stroke="#ffffff" strokeOpacity=".06"/>)}
          {dots.map((dot)=><g key={dot.id}>
            <circle cx={dot.x * 6} cy={dot.y * 2.1} r="9" fill="#06080b" stroke={dot.state==="VETO"?"#fa6b58":dot.state==="WAIT"?"#edba83":"#9dcdb5"} strokeWidth="2"/>
            <circle cx={dot.x * 6} cy={dot.y * 2.1} r="3.5" fill={dot.state==="VETO"?"#fa6b58":dot.state==="WAIT"?"#edba83":"#9dcdb5"}/>
          </g>)}
        </svg>
      </div>
      <div className="veto-atlas-history__axis"><span>{dateText(dots[0]!.timestamp,ru)}</span><span>{dateText(dots[dots.length-1]!.timestamp,ru)}</span></div>
      <div className="veto-atlas-history__events" aria-label={ru?"Последние события":"Recent observations"}>
        {ordered.slice(0,4).map(e=><div key={e.id}><time dateTime={e.observedAt}>{dateText(e.timestamp,ru)}</time><strong data-state={e.state}>{stateLabel[e.state]}</strong><span>{e.source==="MARKET_SAFETY"?"Market Safety":"Trade Admission"}</span></div>)}
      </div>
    </> : <div className="veto-atlas-history__empty">
      <CircleDashed size={24}/><strong>{ru ? "Нет доступных проверяемых событий" : "No observed decision events available"}</strong>
      <span>{ru ? "История не заменяется случайными точками или демонстрационным P&L." : "No synthetic points or demo P&L substitute for missing history."}</span>
    </div>}
    <p className="veto-atlas-history__caveat">{ru
      ? "События могут объединять опубликованную историю и локальную историю текущего браузера. График не показывает исполненные сделки, непрерывный рыночный режим или доходность."
      : "Events may combine published and this-browser session history. Dots are not executed trades, continuous regimes, or performance results."}</p>
  </div>;
}
function AtlasFocus({ point, ru }: { point: EvidenceAtlasPoint; ru: boolean }) {
  const valid = scoreTypes.filter(row => point[row.key] !== null);
  return <div className="veto-atlas-focus">
    <div className="veto-atlas-focus__heading"><div>
      <div className="veto-atlas-kicker"><Eye size={15}/> {point.symbol} / SOURCE EVIDENCE</div>
      <h3>{ru ? "Из чего складывается достоверность?" : "What evidence is available?"}</h3>
      <p>{ru ? "Отдельные измерения качества: они не являются вероятностью прибыли или оценкой покупки." : "Separate evidence quality measures, not probability of profit or a buy score."}</p>
    </div><div className="veto-atlas-focus__time"><Clock3 size={14}/>{point.current && point.observedAt !== null?dateText(point.observedAt,ru):(ru?"НЕТ СВЕЖЕГО РЕШЕНИЯ":"NO FRESH DECISION")}</div></div>
    <div className="veto-atlas-focus__metrics">
      {scoreTypes.map(item=><AtlasMeter key={item.key} label={ru?item.ru:item.en} value={point[item.key]} />)}
    </div>
    {!valid.length && <div className="veto-atlas-focus__missing"><ShieldAlert size={15}/>{ru?"Нет измерений, прошедших проверку свежести. Пропуски не означают 0%.":"No freshness-qualified measurements. Missing does not mean 0%."}</div>}
    <div className="veto-atlas-focus__footer">
      <span>{ru?"ИСТОЧНИК РЕШЕНИЯ":"DECISION SOURCE"} · {point.current?point.source:"UNAVAILABLE"}</span>
      <span>{point.current?(ru?"НАБЛЮДАЕТСЯ":"OBSERVED"):(ru?"НЕ ПОДТВЕРЖДЕНО СЕЙЧАС":"NOT CURRENT")} · {point.phase}</span>
    </div>
  </div>;
}

/**
 * Visual evidence-only panel: consumes the canonical live projection instead
 * of issuing duplicate market queries. This is NOT a new decision engine.
 */
export function EvidenceAtlas({snapshots,selected,onSelect,events,mode="full"}:AtlasProps) {
  const {locale}=useI18n();
  const ru=locale==="ru";
  const now=useEvidenceClock();
  const points=projectEvidenceAtlas(snapshots,now);
  const current=points.find(p=>p.symbol===selected)??points[0];
  if(!current) return null;
  const dots=events?projectEvidenceEvents(events,current.symbol,now):[];
  return <section className={"veto-atlas veto-atlas--"+mode}
    aria-label={ru?"Визуальные доказательства VETO":"VETO visual evidence"}>
    <div className="veto-atlas__header">
      <div><div className="veto-atlas-kicker"><Database size={15}/> VETO / VISUAL EVIDENCE ATLAS</div>
        <h2>{ru?"Интеллект должен быть видимым.":"Evidence you can inspect."}</h2>
        <p>{ru?"Видим реальную структуру источников, а не графики ради эффектов.":"Inspect the data behind the decision, not decorative market predictions."}</p>
      </div>
      <span className="veto-atlas__live"><i/>{points.filter(p=>p.current).length} / {points.length} {ru?"свежих решений":"current decisions"}</span>
    </div>
    {mode==="full"&&<div className="veto-atlas__universe" role="group" aria-label={ru?"Выбрать актив для анализа":"Choose asset to inspect"}>
      {points.map(point=><button key={point.symbol} type="button" aria-pressed={point.symbol===current.symbol}
        data-current={point.current} onClick={()=>onSelect?.(point.symbol)} disabled={!onSelect}>
        <span className="veto-atlas__asset-head"><strong>{point.symbol}</strong><b data-state={point.decision}>{point.current?point.decision.replace("ENTER_",""):"—"}</b></span>
        <AtlasMeter label={ru?"Покрытие":"Coverage"} value={point.coverage} compact/>
        <AtlasMeter label={ru?"Целостность":"Integrity"} value={point.integrity} compact/>
      </button>)}
    </div>}
    <div className="veto-atlas__below">
      <AtlasFocus point={current} ru={ru}/>
      {mode==="full"&&events&&<AtlasDotTimeline dots={dots} ru={ru}/>}
    </div>
    <footer className="veto-atlas__foot"><span>{ru?"Нет свежих данных ≠ нулевой риск. Старая история ≠ торговый сигнал." : "Missing data ≠ zero risk. Historical records ≠ trading signals."}</span>
      {mode==="full"&&<Link to="/data">{ru?"Источники и ограничения":"Source provenance"}<ArrowRight size={14}/></Link>}
    </footer>
  </section>;
}
