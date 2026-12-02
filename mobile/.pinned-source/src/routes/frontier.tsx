import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, BookOpen, Check, ChevronRight,
  CircleDashed, Clock3, Database, ExternalLink, FlaskConical, GitBranch,
  Layers3, Microscope, RefreshCw, ShieldAlert, ShieldCheck, Waves,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { PublicNav } from "@/components/public/public-nav";
import { ResearchSectionNav } from "@/components/research/research-section-nav";
import { ResearchFlowBeacon } from "@/components/research/research-flow-beacon";
import { useI18n } from "@/lib/i18n";
import "../frontier-research.css";

export const Route = createFileRoute("/frontier")({
  head: () => ({
    meta: [
      { title: "Financial Frontier — Margaryan Labs × VETO Intelligence" },
      { name: "description", content: "A public, evidence-first research ledger: hypotheses, failed tests, data provenance, uncertainty and the road from science to VETO Intelligence." },
      { property: "og:title", content: "Financial Frontier | Margaryan Labs" },
      { property: "og:description", content: "Research → Mathematics → Experiments → Evidence → VETO. No fabricated discoveries." },
    ],
  }),
  component: FinancialFrontierPage,
});

type StudyStatus = "NOT_CONFIRMED" | "INCONCLUSIVE" | "AWAITING_DATA" | "EXPLORATORY";
type Study = {
  id: string; date: string; title_ru: string; title_en: string;
  status: StudyStatus; type: string; universe: string; observations: number | null;
  window: string | null; result_ru: string; result_en: string;
  baseline_brier: number | null; challenger_brier: number | null;
  delta_ci_95: [number, number] | null; data_class: string; source: string;
};
type Frontier = {
  id: string; label_ru: string; label_en: string;
  question_ru: string; question_en: string; status: string;
};
type Ledger = {
  schema_version: "frontier-public-v1"; published_at: string;
  publication_mode: string; research_authority: string;
  studies: Study[]; frontiers: Frontier[];
  lab_bridge: { status: string; name: string; note_ru: string; note_en: string; source: string };
  method_steps: string[];
  links: { e1_pr: string; e1_doc: string; archive_docs: string; veto_research: string };
};

function isLedger(value: unknown): value is Ledger {
  if (value == null || typeof value !== "object") return false;
  const a = value as Record<string, unknown>;
  if (a["schema_version"] !== "frontier-public-v1" || typeof a["published_at"] !== "string" ||
      !Number.isFinite(Date.parse(a["published_at"])) || !Array.isArray(a["studies"]) ||
      !Array.isArray(a["frontiers"]) || typeof a["links"] !== "object" || a["links"] === null ||
      typeof a["lab_bridge"] !== "object" || a["lab_bridge"] === null) return false;
  return a["studies"].every((raw: unknown) => {
    if (raw === null || typeof raw !== "object") return false;
    const s = raw as Record<string, unknown>;
    return typeof s["id"] === "string" && typeof s["title_ru"] === "string" &&
      typeof s["title_en"] === "string" && typeof s["source"] === "string" &&
      ["NOT_CONFIRMED", "INCONCLUSIVE", "AWAITING_DATA", "EXPLORATORY"].includes(String(s["status"])) &&
      (s["observations"] === null || (typeof s["observations"] === "number" && Number.isFinite(s["observations"]))) &&
      (s["baseline_brier"] === null || (typeof s["baseline_brier"] === "number" && Number.isFinite(s["baseline_brier"]))) &&
      (s["challenger_brier"] === null || (typeof s["challenger_brier"] === "number" && Number.isFinite(s["challenger_brier"])));
  });
}
function formatDate(iso: string, ru: boolean) {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString(ru ? "ru-RU" : "en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
}
function statusLabel(value: StudyStatus, ru: boolean) {
  if (value === "NOT_CONFIRMED") return ru ? "НЕ ПОДТВЕРЖДЕНО" : "NOT CONFIRMED";
  if (value === "INCONCLUSIVE") return ru ? "НЕОДНОЗНАЧНО" : "INCONCLUSIVE";
  if (value === "EXPLORATORY") return ru ? "ЭКСПЕРИМЕНТАЛЬНО" : "EXPLORATORY";
  return ru ? "ОЖИДАНИЕ ДАННЫХ" : "AWAITING DATA";
}
function ResearchMark({ compact = false }: {compact?: boolean}) {
  return <div className={`frontier-brand ${compact ? "frontier-brand--compact" : ""}`} aria-label="Margaryan Labs Financial Frontier">
    <span className="frontier-brand__symbol" aria-hidden="true"><span /><span /><span /></span>
    <span className="frontier-brand__word">MARGARYAN <b>LABS</b><small>FINANCIAL FRONTIER</small></span>
  </div>;
}
function PhaseField() {
  return <div className="frontier-phase" aria-hidden="true">
    <div className="frontier-phase__glow" />
    <svg viewBox="0 0 560 520" role="presentation" focusable="false">
      <defs><linearGradient id="frontier-stroke" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ff5d4b" stopOpacity=".8"/><stop offset=".5" stopColor="#f8f8fa" stopOpacity=".32"/><stop offset="1" stopColor="#ff5d4b" stopOpacity=".13"/></linearGradient></defs>
      {Array.from({ length: 9 }, (_, n) => <ellipse key={n} cx="280" cy="260" rx={73+n*23} ry={48+n*20} fill="none" stroke="#ffffff" strokeOpacity={n%2?.07:.12} strokeWidth=".65" transform={`rotate(${n*19} 280 260)`}/>)}
      <circle cx="280" cy="260" r="144" fill="none" stroke="url(#frontier-stroke)" strokeWidth="1.4" strokeDasharray="6 12"/>
      <circle cx="280" cy="260" r="108" fill="none" stroke="#ff5d4b" strokeOpacity=".34" strokeWidth="1" />
      <path d="M30 325 C115 335 133 160 212 220 S331 394 383 241 S482 179 530 108" stroke="url(#frontier-stroke)" fill="none" strokeWidth="2"/>
      <path d="M46 190 C149 230 175 369 258 297 S381 103 500 314" stroke="#d8dbe2" strokeOpacity=".32" fill="none" strokeWidth="1"/>
      {[[212,220],[258,297],[383,241],[280,260],[412,219]].map(([cx,cy],i)=><g key={i}><circle cx={cx} cy={cy} r={i===3?7:4} fill={i===3?"#ff5d4b":"#eff0f2"}/><circle cx={cx} cy={cy} r={i===3?24:12} stroke="#ff5d4b" strokeOpacity=".30" fill="none"/></g>)}
      <text x="35" y="65" fill="#9298a5" fontSize="10" letterSpacing="2">MARKET STATE / LATENT SPACE</text>
      <text x="425" y="465" fill="#9298a5" fontSize="10" letterSpacing="2">E1 : OPEN</text>
      <path d="M28 452 H532 M45 30 V484" stroke="#ffffff" strokeOpacity=".11" strokeDasharray="3 9"/>
    </svg>
    <span className="frontier-phase__foot">01 / STRUCTURAL RESILIENCE</span>
  </div>;
}
function ResultBars({ study, ru }: { study: Study; ru: boolean }) {
  const first = study.baseline_brier, second = study.challenger_brier;
  if (first === null || second === null) return <div className="frontier-no-data"><CircleDashed size={20}/>{study.data_class==="PROSPECTIVE_PROTOCOL" ? (ru ? "Будущие результаты ещё не существуют. Модель заморожена, но эксперимент не завершён." : "Future results do not yet exist. The model is frozen; the experiment has not completed.") : (ru ? "Нет исторического L2-теста. Числа не показываются." : "No direct L2 historical test. No figures are displayed.")}</div>;
  return <div className="frontier-result" aria-label="Brier score comparison: lower is better">
    <div className="frontier-result__legend">{ru ? "Brier score · меньше = лучше" : "Brier score · lower is better"}</div>
    {[{label:ru?"Базовая модель":"Baseline",value:first,kind:"base"},{label:ru?"Расширенная":"Extended",value:second,kind:"challenger"}].map(row=><div className="frontier-result__row" key={row.kind}>
      <div className="frontier-result__label"><span>{row.label}</span><strong>{row.value.toFixed(6)}</strong></div>
      <div className="frontier-result__track"><div className={`frontier-result__fill frontier-result__fill--${row.kind}`} style={{width:`${Math.max(0,Math.min(100,row.value/.16*100))}%`}}/></div>
    </div>)}
    <div className="frontier-result__caveat">
      <ShieldAlert size={15}/>
      {study.delta_ci_95 == null
        ? (ru ? "Неопределённость изменения качества прогноза не опубликована." : "Prediction-difference uncertainty has not been published.")
        : study.delta_ci_95[0] > 0
          ? (ru ? "Дополнительные факторы ухудшили Brier на этой выборке. Интервал описательный; это не универсальный вывод." : "The added features worsened Brier in this sample. Interval is descriptive, not universal proof.")
          : study.delta_ci_95[1] < 0
            ? (ru ? "Дополнительные факторы улучшили Brier на выборке. Требуется независимая проверка." : "The added features improved Brier on this sample. Independent verification is still needed.")
            : (ru ? "95% описательный интервал разницы включает ноль: дополнительный эффект не подтверждён." : "The descriptive 95% difference interval crosses zero: incremental benefit is unconfirmed.")}
    </div>
  </div>;
}
function ResearchStatusOverview({ studies, loaded, ru }: { studies: Study[]; loaded: boolean; ru: boolean }) {
  const statuses: readonly StudyStatus[] = ["NOT_CONFIRMED", "INCONCLUSIVE", "AWAITING_DATA", "EXPLORATORY"];
  return <section className="frontier-status-chart" aria-label={ru ? "Распределение результатов исследований" : "Distribution of research outcomes"}>
    <div className="frontier-status-chart-head">
      <div><span className="frontier-micro">RESEARCH / EVIDENCE DISTRIBUTION</span>
        <h2>{ru ? "Что действительно показали исследования?" : "What does the research actually show?"}</h2>
        <p>{ru ? "Доли статусов в опубликованном журнале, не вероятность успеха стратегии и не доходность." : "Shares of published study statuses, not a strategy win rate or investment return."}</p>
      </div>
      <span className="frontier-status-total">{loaded ? String(studies.length).padStart(2, "0") : "—"}<small>{ru ? "исследований" : "studies"}</small></span>
    </div>
    {loaded && studies.length > 0 ? <div className="frontier-status-bars">
      {statuses.map(status => {
        const count = studies.filter(s => s.status === status).length;
        const percent = 100 * count / studies.length;
        return <div key={status} className="frontier-status-row">
          <div><span>{statusLabel(status,ru)}</span><strong>{count} / {studies.length}</strong></div>
          <div className="frontier-status-track" role="progressbar" aria-label={statusLabel(status,ru)} aria-valuemin={0} aria-valuemax={studies.length} aria-valuenow={count}>
            <span style={{ width: percent + "%" }} />
          </div>
        </div>;
      })}
    </div> : <div className="frontier-status-empty">{ru ? "Нет доступного проверенного журнала — визуализация не строится." : "No verified published ledger available — chart withheld."}</div>}
  </section>;
}

function FinancialFrontierPage() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const [ledger,setLedger] = useState<Ledger|null>(null);
  const [loadState,setLoadState] = useState<"loading"|"ready"|"unavailable">("loading");
  const [filter,setFilter] = useState<"ALL"|"HISTORICAL_TEST"|"DIRECT_L2_HYPOTHESIS">("ALL");
  const [selected,setSelected] = useState<string>("E2D");
  const [checkedAt,setCheckedAt] = useState<string|null>(null);
  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/research/frontier-ledger.json", { cache: "no-store" });
      if (!res.ok) throw new Error("Published evidence ledger unavailable");
      const response: unknown = await res.json();
      if (!isLedger(response)) throw new Error("Invalid evidence ledger schema");
      setLedger(response);
      setLoadState("ready");
    } catch {
      setLoadState(prev => prev === "ready" ? "ready" : "unavailable");
    } finally {
      setCheckedAt(new Date().toISOString());
    }
  },[]);
  useEffect(() => { void refresh(); const timer = window.setInterval(() => void refresh(),300000); return () => window.clearInterval(timer); },[refresh]);
  const studies = ledger?.studies ?? [];
  const filtered = studies.filter(s => filter === "ALL" || s.type === filter);
  const active = studies.find(s => s.id === selected) ?? studies[studies.length-1] ?? null;
  return <main className="frontier-root veto-research-detail">
    <PublicNav />
    <div className="veto-research-subnav-wrap mx-auto max-w-[1600px] min-w-0 px-3 min-[380px]:px-5 sm:px-8"><ResearchSectionNav/></div>
    <div className="frontier-wrap">
      <div className="frontier-topline"><ResearchMark compact/><div className="frontier-topline__right"><span className="frontier-live-dot"/>{ru?"ПУБЛИЧНЫЙ НАУЧНЫЙ ЖУРНАЛ":"PUBLIC RESEARCH LEDGER"} <span className="frontier-topline__slash">/</span> 2026</div></div>
      <header className="frontier-hero">
        <div className="frontier-hero__copy">
          <div className="frontier-overline"><span className="frontier-index">PROJECT ZERO</span><span className="frontier-separator"/> {ru?"НАУКА ПЕРЕД СИГНАЛОМ":"SCIENCE BEFORE SIGNALS"}</div>
          <h1>FINANCIAL<br/><em>FRONTIER</em><span className="frontier-hero__stop">.</span></h1>
          <p className="frontier-hero__lead">{ru?"Рынок может скрывать закономерности. Наша задача — попытаться их доказать, а не обещать прибыль.":"Markets may hide regularities. Our job is to test them—not to promise returns."}</p>
          <p className="frontier-hero__sub">{ru?"Независимый исследовательский контур Margaryan Labs. Математика, воспроизводимые эксперименты, отрицательные результаты и публичные границы знания. Только проверенное может претендовать на место в VETO.":"An independent Margaryan Labs research track. Mathematics, reproducible experiments, negative results, and explicit limits. Only validated methods may reach VETO."}</p>
          <div className="frontier-actions"><a href="#frontier-ledger" className="frontier-primary">{ru?"Открыть результаты":"Explore the evidence"}<ArrowRight size={17}/></a><a href="#frontier-method" className="frontier-secondary">{ru?"Как мы исследуем":"Our method"}<ChevronRight size={16}/></a></div>
          <div className="frontier-hero__assurance"><ShieldCheck size={16}/>{ru?"Без гарантированной доходности. Без фиктивных открытий.":"No guaranteed returns. No invented discoveries."}</div>
        </div>
        <PhaseField/>
      </header>
      <section className="frontier-ribbon" aria-label="Research process">{["RESEARCH","MATHEMATICS","EXPERIMENT","FALSIFICATION","EVIDENCE","VETO"].map((word,i)=><span key={word}><span>{String(i+1).padStart(2,"0")}</span>{word}{i!==5&&<ChevronRight size={14}/>}</span>)}</section>
      <section className="frontier-summary" aria-label="Research summary">
        <div><span className="frontier-micro">{ru?"ПРОВЕРКИ":"STUDIES IN LEDGER"}</span><strong>{ledger ? String(studies.length).padStart(2,"0") : "—"}</strong><small>{ru?"документированные исследования":"documented research records"}</small></div>
        <div><span className="frontier-micro">{ru?"ПОДТВЕРЖДЁННЫЙ EDGE":"CONFIRMED EDGE"}</span><strong>00</strong><small>{ru?"пока ни одного доказанного":"none established so far"}</small></div>
        <div><span className="frontier-micro">{ru?"ОСНОВНОЙ ЭКСПЕРИМЕНТ":"MAIN EXPERIMENT"}</span><strong>E1</strong><small>{ru?"L2 — ожидаются проверяемые данные":"L2 — awaiting verifiable data"}</small></div>
        <div><span className="frontier-micro">{ru?"ПОСЛЕДНЯЯ ПУБЛИКАЦИЯ":"LAST PUBLICATION"}</span><strong className="frontier-summary__date">{ledger ? formatDate(ledger.published_at,ru) : "—"}</strong><small>{ru?"Не потоковые рыночные данные":"Editorial timestamp, not market feed"}</small></div>
      </section>
      <ResearchFlowBeacon compact />
      <ResearchStatusOverview studies={studies} loaded={ledger !== null} ru={ru} />
      <section className="frontier-section" id="frontier-questions">
        <div className="frontier-section__header"><div><span className="frontier-micro">I. RESEARCH TERRITORIES</span><h2>{ru?"Вопросы, которые мы не знаем как решить.":"Questions we don't yet know how to answer."}</h2></div><span className="frontier-section__aside">MARGARYAN LABS / 001–003</span></div>
        <div className="frontier-directions">
          {(ledger?.frontiers ?? []).map((f,i)=><article className="frontier-direction" key={f.id}><div className="frontier-direction__top"><span>0{i+1} / {f.id}</span><Waves size={17}/></div><div className="frontier-direction__number">{String(i+1).padStart(2,"0")}</div><h3>{ru?f.label_ru:f.label_en}</h3><p>{ru?f.question_ru:f.question_en}</p><span className="frontier-direction__tag">{f.status.replaceAll("_"," ")}</span></article>)}
          {!ledger&&<div className="frontier-loading">{ru?"Загружается проверенный журнал…":"Loading the published evidence ledger…"}</div>}
        </div>
      </section>
      <section className="frontier-section" id="frontier-ledger">
        <div className="frontier-section__header"><div><span className="frontier-micro">II. THE EVIDENCE LEDGER</span><h2>{ru?"Каждая гипотеза оставляет след.":"Every hypothesis leaves a trace."}</h2></div><div className="frontier-published">{ledger ? <><Check size={14}/>{ru?"Публикация":"Published"} {formatDate(ledger.published_at,ru)}</> : <><CircleDashed size={14}/>{loadState==="unavailable"?(ru?"Журнал недоступен":"Ledger unavailable"):(ru?"Загрузка":"Loading")}</>}</div></div>
        <div className="frontier-ledger-controls">
          <div className="frontier-segment" role="group" aria-label="Study filter">
            {([{id:"ALL",ru:"Все",en:"All"},{id:"HISTORICAL_TEST",ru:"Исторические тесты",en:"Historical tests"},{id:"DIRECT_L2_HYPOTHESIS",ru:"Протоколы",en:"Protocols"}] as const).map(f=><button key={f.id} type="button" onClick={()=>setFilter(f.id)} aria-pressed={filter===f.id} className={filter===f.id?"is-active":""}>{ru?f.ru:f.en}</button>)}
          </div>
          <button type="button" className="frontier-refresh" onClick={()=>void refresh()} aria-label={ru?"Проверить обновления журнала":"Check for ledger updates"} title={checkedAt?(ru?"Последняя проверка: ":"Last checked: ")+new Date(checkedAt).toLocaleTimeString():undefined}><RefreshCw size={15}/>{ru?"Проверить обновления":"Check updates"}</button>
        </div>
        <div className="frontier-ledger-grid">
          <div className="frontier-study-list" role="list" aria-label="Published studies">
            {filtered.map(s=><button role="listitem" type="button" key={s.id} aria-pressed={active?.id===s.id} className={`frontier-study ${active?.id===s.id?"is-active":""}`} onClick={()=>setSelected(s.id)}>
              <span className="frontier-study__head"><span>{s.id} / {s.date}</span><span className={`frontier-badge frontier-badge--${s.status.toLowerCase()}`}>{statusLabel(s.status,ru)}</span></span>
              <strong>{ru?s.title_ru:s.title_en}</strong><span className="frontier-study__foot">{s.universe}<ArrowUpRight size={15}/></span>
            </button>)}
            {!ledger&&<div className="frontier-loading">{loadState==="unavailable"?(ru?"Данные не загружены. Никакие результаты не синтезируются.":"The ledger could not load. No results are fabricated."):(ru?"Загружаем фактические результаты…":"Loading actual research records…")}</div>}
          </div>
          <article className="frontier-evidence-card" aria-live="polite">
            {active ? <>
              <div className="frontier-evidence-card__header"><span className="frontier-micro">EXPERIMENT / {active.id}</span><span className={`frontier-badge frontier-badge--${active.status.toLowerCase()}`}>{statusLabel(active.status,ru)}</span></div>
              <h3>{ru?active.title_ru:active.title_en}</h3>
              <p className="frontier-evidence-card__summary">{ru?active.result_ru:active.result_en}</p>
              <div className="frontier-evidence-card__facts"><div><small>DATA CLASS</small><strong>{active.data_class.replaceAll("_"," ")}</strong></div><div><small>OBSERVATIONS</small><strong>{active.observations?.toLocaleString("en-US") ?? "NOT AVAILABLE"}</strong></div></div>
              <ResultBars study={active} ru={ru}/>
              <div className="frontier-evidence-card__footer"><span>{active.window ?? (ru?"Нет независимой исторической выборки":"No independent historical sample")}</span><span className="flex flex-wrap items-center gap-4">{active.id==="E1B" ? <Link to="/frontier/e1b" className="frontier-evidence-card__notebook">{ru?"Читать научный протокол":"Read the scientific notebook"}<ArrowRight size={14}/></Link> : active.id==="E2C" ? <Link to="/frontier/e2c" className="frontier-evidence-card__notebook">{ru?"Разобрать эксперимент":"Explore the experiment"}<ArrowRight size={14}/></Link> : active.id==="E2D" ? <Link to="/frontier/e2d" className="frontier-evidence-card__notebook">{ru?"Изучить будущий протокол":"View future protocol"}<ArrowRight size={14}/></Link> : null}<a href={active.source} target="_blank" rel="noopener noreferrer">{ru?"Исходные материалы":"Source and protocol"}<ExternalLink size={14}/></a></span></div>
            </> : <div className="frontier-no-data">{ru?"Для просмотра результатов загрузите журнал исследований.":"Load the research ledger to inspect results."}</div>}
          </article>
        </div>
        <div className="frontier-integrity"><ShieldAlert size={17}/><p>{ru?"Это публикационный журнал. Он обновляется при публикации новых проверенных записей, а не выдаёт непрерывную работу ИИ за открытие. Даты и статусы основаны на оформленных исследованиях; без нового доказательства статус не меняется.":"This is an editorial evidence ledger. It updates when reviewed records are published, not from simulated AI activity. Dates and statuses reflect documented studies; a hypothesis is not promoted without new evidence."}</p></div>
      </section>
      <section className="frontier-section" id="frontier-method">
        <div className="frontier-section__header"><div><span className="frontier-micro">III. OUR METHOD / NON-NEGOTIABLE</span><h2>{ru?"Мы пытаемся опровергнуть себя.":"We try to prove ourselves wrong."}</h2></div></div>
        <div className="frontier-method-grid">
          {[{icon:Microscope,n:"01",ru:"Сформулировать проверяемый вопрос",en:"Define a falsifiable question",detailRu:"Нулевая гипотеза, альтернативы, математическая постановка.",detailEn:"Null hypothesis, alternatives and mathematics."},
          {icon:Database,n:"02",ru:"Доказать происхождение данных",en:"Prove the data provenance",detailRu:"Источник, временные метки, целостность, лицензии, утечки.",detailEn:"Source, timestamps, integrity, data rights and leakage."},
          {icon:Layers3,n:"03",ru:"Победить сильную базовую модель",en:"Beat strong baselines",detailRu:"Хронологическая выборка, издержки, устойчивость режимов.",detailEn:"Chronological holdouts, costs, regime stability."},
          {icon:ShieldCheck,n:"04",ru:"Остановиться, если результат не выдержал тест",en:"Stop when evidence fails",detailRu:"Неудача — опубликованный результат. Production — отдельное решение.",detailEn:"A failed test is published. Production requires a separate gate."}].map(item=><div className="frontier-method-card" key={item.n}><div className="frontier-method-card__head"><span>{item.n}</span><item.icon size={21}/></div><h3>{ru?item.ru:item.en}</h3><p>{ru?item.detailRu:item.detailEn}</p></div>)}
        </div>
      </section>
      <section className="mx-auto mt-8 max-w-6xl rounded-[22px] border border-[#ff735f]/30 bg-[radial-gradient(ellipse_at_85%_10%,rgba(255,110,90,.095),transparent_60%),linear-gradient(120deg,#15161c,#0b0d11)] p-6 sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="max-w-3xl"><div className="font-mono text-[10px] font-black tracking-[.14em] text-[#ff8d7b]">H017 · PRE-REGISTERED FORWARD SCIENCE</div>
          <h2 className="mt-4 text-2xl font-black tracking-[-.055em] text-white sm:text-4xl">{ru?"Новые предсказания, не прошлые объяснения.":"New predictions. Not retrospective explanations."}</h2>
          <p className="mt-4 text-sm leading-7 text-white/55">{ru?"Впервые связываем наш действующий сервер наблюдений с заранее закреплённой математической гипотезой. Сравнение скользящей волатильности 8 против 32, без подмены научных выводов торговыми сигналами.":"One precommitted, falsifiable question on BTC source marks: does an eight-observation absolute-return estimate outperform the frozen 32-observation baseline at forecasting the next recorded movement? No real trades."}</p></div>
          <Link to="/frontier/h017" className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-[#ff735f]/35 bg-[#ff735f]/[.09] px-5 text-xs font-extrabold text-[#ffac9e]">{ru?"Открыть протокол H017":"Open H017 protocol"}<ArrowRight className="size-4"/></Link>
        </div>
      </section>
      <section className="mx-auto mt-8 max-w-6xl rounded-[22px] border border-[#a8bdc9]/25 bg-[radial-gradient(ellipse_at_10%_15%,rgba(153,191,214,.075),transparent_62%),linear-gradient(120deg,#121922,#0a0e13)] p-6 sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="max-w-3xl"><p className="font-mono text-[10px] font-black tracking-[.14em] text-[#bdcddc]">H022 · PRECOMMITTED EXTERNAL HOLDOUT · 11 OCT — 10 DEC 2026</p>
          <h2 className="mt-4 text-2xl font-black tracking-[-.055em] text-white sm:text-4xl">{ru?"Новый уровень: проверить на двух внешних биржах.":"A new level: test on two external venues."}</h2>
          <p className="mt-4 text-sm leading-7 text-white/55">{ru?"Независимые источники OKX и Coinbase, неизменяемый будущий период и правила оценки 8 против 32. Пока данные не получены, никаких нарисованных результатов.":"A fixed 60-day future window, OKX and Coinbase BTC source feeds and a frozen 8-versus-32 volatility question. The experiment is not completed and results are not invented."}</p></div>
          <Link to="/research-replication" className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-[#b1c6d8]/30 bg-[#afc0d0]/[.07] px-5 text-xs font-extrabold text-[#d0e1ed]">{ru?"Протокол Replication Lab":"Replication Lab 022"}<ArrowRight className="size-4"/></Link>
        </div>
      </section>
      <section className="frontier-lab-bridge" id="frontier-laboratory">
        <div className="frontier-lab-bridge__icon"><GitBranch size={30}/></div><div><span className="frontier-micro">IV. AI RESEARCH LABORATORY / CROSS-LAB PROTOCOL</span><h2>{ru?"Одна исследовательская экосистема. Разные научные дисциплины.":"One research ecosystem. Distinct scientific disciplines."}</h2><p>{ledger?(ru?ledger.lab_bridge.note_ru:ledger.lab_bridge.note_en):(ru?"Ожидается подтверждённый источник лаборатории.":"Waiting for a verified laboratory source.")}</p><div className="frontier-lab-bridge__chip">{ru?"ПРОТОТИП В ЧЕРНОВОМ PR":"DRAFT RESEARCH INTEGRATION"}</div>{ledger?.lab_bridge.source ? <a className="frontier-lab-bridge__source" href={ledger.lab_bridge.source} target="_blank" rel="noopener noreferrer">{ru?"Открыть лабораторию в GitHub":"View the laboratory in GitHub"}<ExternalLink size={15}/></a> : null}<Link className="frontier-lab-bridge__source" to="/academy/discovery">{ru?"Открыть учебный Discovery Bench — локальная проверка, без публикации":"Open educational Discovery Bench — local, not published"}<ArrowRight size={15}/></Link></div>
      </section>
      <footer className="frontier-footer"><ResearchMark compact/><div><span>SCIENCE → EVIDENCE → VETO</span><p>{ru?"Все вероятности требуют калибровки. Любая публикация может быть опровергнута.":"All probabilities require calibration. Every claim remains falsifiable."}</p></div><Link to="/intelligence" className="frontier-footer__link">{ru?"VETO Research":"VETO Research"}<ArrowUpRight size={17}/></Link></footer>
    </div>
  </main>;
}
