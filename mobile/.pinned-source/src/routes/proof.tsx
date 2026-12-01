import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  Activity, ArrowRight, ArrowUpRight, CheckCircle2, Clock3, Database,
  FlaskConical, History, Scale, ShieldAlert, ShieldCheck, Waypoints,
} from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { usePublicProofOfIntelligence } from "@/data/intelligence/use-public-proof-of-intelligence";
import {
  PROOF_HORIZONS, baselineChartSegments,
  type ProofHorizon, type BaselineKind, type ProofStatus,
} from "@/domain/public-proof-of-intelligence";
import { useI18n } from "@/lib/i18n";
import "../public-proof.css";

export const Route = createFileRoute("/proof")({
  head: () => ({ meta: [
    {title:"VETO — Proof of Intelligence | Observable Decisions & Scientific Limits"},
    {name:"description",content:"Inspect model validation status, overlapping decision-outcome baseline evidence and timestamped historical decisions. No manufactured win rate or PnL claims."},
  ]}),
  component: PublicProofPage,
});

const barNames: Record<BaselineKind,{en:string;ru:string}> = {
  veto: {en:"VETO selected",ru:"VETO: выбранные решения"},
  long: {en:"Always Long",ru:"Всегда Long"},
  short: {en:"Always Short",ru:"Всегда Short"},
  wait: {en:"Always Wait",ru:"Всегда Wait"},
};
const HORIZON_LABEL: Record<ProofHorizon,string> = {"5m":"5 MIN","15m":"15 MIN","30m":"30 MIN","1h":"1 HOUR","4h":"4 HOURS","24h":"24 HOURS","ALL":"ALL WINDOWS"};
function Timestamp({date,ru}:{date:string|null;ru:boolean}){
  if(!date)return <span>—</span>;
  return <time dateTime={date}>{new Date(date).toLocaleString(ru?"ru-RU":"en-US",{timeZone:"UTC",dateStyle:"medium",timeStyle:"short"})} UTC</time>;
}
function StatusChip({status,ru}:{status:ProofStatus;ru:boolean}){
  const label=status==="CURRENT"?(ru?"СВЕЖИЙ ОТЧЁТ":"RECENT REPORT"):status==="ARCHIVE"?(ru?"АРХИВНЫЙ СНИМОК":"ARCHIVED SNAPSHOT"):(ru?"НЕТ ДАННЫХ":"UNAVAILABLE");
  return <span className={`veto-proof-status ${status==="CURRENT"?"is-current":status==="ARCHIVE"?"is-archive":"is-unavailable"}`}>{status==="CURRENT"?<CheckCircle2 size={13}/>:<Clock3 size={13}/>} {label}</span>;
}
function Bps({value}:{value:number}){
  return <span className={value>0?"veto-proof-positive":value<0?"veto-proof-negative":"veto-proof-neutral"}>{value>0?"+":""}{value.toFixed(2)} bps</span>;
}
function PublicProofPage(){
  const {locale}=useI18n();
  const ru=locale==="ru";
  const [horizon,setHorizon]=useState<ProofHorizon>("ALL");
  const [symbol,setSymbol]=useState("BTC");
  const {quality,edge,traces,transports,symbols}=usePublicProofOfIntelligence(symbol);
  const currentCohort=quality.horizons.find(h=>h.horizon===horizon)??null;
  const segments=currentCohort?baselineChartSegments(currentCohort.rows):[];
  const noVerifiedEdge=edge.verdict!=="PROVEN"||edge.status!=="CURRENT";
  return <div className="veto-proof-page min-h-screen bg-[#050607] text-white">
    <PublicNav/>
    <main className="mx-auto max-w-[1500px] px-4 pb-28 pt-9 sm:px-8 sm:pt-16">
      <header className="veto-proof-hero">
        <div className="veto-proof-kicker"><ShieldCheck size={15}/> VETO INTELLIGENCE / SCIENTIFIC ACCOUNTABILITY</div>
        <div className="veto-proof-hero-grid">
          <div><h1>PROOF <i>OF</i><br/>INTELLIGENCE<span>.</span></h1>
            <p className="veto-proof-lede">{ru?"Мы сохраняем решения до того, как знаем их последствия. Затем сравниваем их с альтернативами — включая результаты, которые нам невыгодно показывать.":"We preserve decisions before outcomes are known. Then compare them with alternatives — including the results that challenge our own models."}</p>
            <div className="veto-proof-hero-actions">
              <a href="#baselines" className="veto-proof-primary">{ru?"Проверить сравнения":"Inspect the comparisons"} <ArrowRight size={17}/></a>
              <Link to="/frontier" className="veto-proof-secondary">{ru?"Научный журнал":"Research ledger"} <ArrowUpRight size={16}/></Link>
              <Link to="/history-lab" className="veto-proof-secondary">H016 · {ru?"Историческая лаборатория":"Historical Decision Lab"} <ArrowUpRight size={16}/></Link>
            </div>
          </div>
          <div className="veto-proof-summary">
            <div className="veto-proof-summary-top"><span>MODEL / EVIDENCE STATUS</span><StatusChip status={edge.status} ru={ru}/></div>
            <div className="veto-proof-verdict">{edge.verdict==="WATCH"?"WATCH":edge.verdict==="DISQUALIFIED"?"DISQUALIFIED":edge.verdict==="PROVEN"?"REPORTED: PROVEN":"NO REPORT"}</div>
            <p>{noVerifiedEdge?(ru?"Подтверждённое торговое преимущество пока не установлено.":"No independently confirmed trading advantage is established here."):(ru?"Поставщик модели сообщает PROVEN; проверяйте выборку и методику.":"Source reports PROVEN; review sampling and methodology before interpretation.")}</p>
            <div className="veto-proof-micro-grid"><div><small>MODEL</small><b>{edge.modelVersion??"—"}</b></div><div><small>{ru?"НАБЛЮДЕНИЙ":"OBSERVATIONS"}</small><b>{edge.sampleCount?.toLocaleString(ru?"ru-RU":"en-US")??"—"}</b></div></div>
            <div className="veto-proof-asof"><Clock3 size={12}/> {ru?"Отчёт":"Report"}: <Timestamp date={edge.asOf} ru={ru}/></div>
          </div>
        </div>
      </header>
      <section className="veto-proof-index" aria-label={ru?"Открытые статусы":"Open validation status"}>
        <div><span>01 / CANONICAL SAMPLE</span><b>{quality.closedLoopCount?.toLocaleString(ru?"ru-RU":"en-US")??"—"}</b><small>{ru?"Наблюдений замкнутого цикла, не независимых сделок":"Closed-loop observations; not independent trades"}</small></div>
        <div><span>02 / QUALITY CERTAINTY</span><b className="veto-proof-index-long">{quality.sampleStatus==="INSUFFICIENT"?(ru?"НЕДОСТАТОЧНО":"INSUFFICIENT"):quality.sampleStatus}</b><small>{ru?"Нет выдуманного общего рейтинга":"No invented quality score"}</small></div>
        <div><span>03 / EDGE EXPECTANCY</span><b>{edge.expectancy===null?"—":edge.expectancy.toFixed(2)+" bps"}</b><small>{ru?"Отсутствующее измерение не приравнивается к нулю":"Missing expectancy is not zero expectancy"}</small></div>
        <div><span>04 / AUDIT REFERENCE</span><b className="veto-proof-index-long">{quality.methodology??"—"}</b><small>{ru?"Версия методики":"Methodology version"}</small></div>
      </section>

      <section id="baselines" className="veto-proof-section" aria-labelledby="veto-proof-baselines-title">
        <div className="veto-proof-section-head"><div><div className="veto-proof-kicker"><Scale size={16}/> 01 / BASELINE COMPARISON</div>
          <h2 id="veto-proof-baselines-title">{ru?"Насколько VETO лучше простой альтернативы?":"Does VETO beat doing something simpler?"}</h2>
          <p>{ru?"Публикуем сравнения из существующего канонического отчёта — без выбора только удачных периодов. Данные перекрываются во времени, поэтому не представляют независимую выборку и не являются доходностью реального портфеля.":"Existing canonical report with fixed comparison policies, not cherry-picked winners. Observations overlap in time; these are neither independent trades nor an executable portfolio PnL."}</p>
        </div><StatusChip status={quality.status} ru={ru}/></div>
        <div className="veto-proof-compare">
          <div className="veto-proof-controls" role="group" aria-label={ru?"Горизонт":"Evaluation horizon"}>
            {PROOF_HORIZONS.map(h=><button key={h} type="button" onClick={()=>setHorizon(h)} aria-pressed={horizon===h} className={horizon===h?"selected":""}>{HORIZON_LABEL[h]}</button>)}
          </div>
          <div className="veto-proof-compare-inner">
            {currentCohort ? <>
              <div className="veto-proof-caption"><span>{ru?"ГОРИЗОНТ":"WINDOW"} / {HORIZON_LABEL[horizon]}</span><span>N = {currentCohort.sampleCount.toLocaleString(ru?"ru-RU":"en-US")}</span></div>
              <div className="veto-proof-chart-label">{ru?"Средний описательный net bps · нулевая линия в центре":"Descriptive average net bps · zero reference at center"}</div>
              <div className="veto-proof-bars">
                {segments.map(seg=><div key={seg.id} className="veto-proof-bar-row">
                  <div className="veto-proof-bar-name">{barNames[seg.id][ru?"ru":"en"]}</div>
                  <div className="veto-proof-track"><div className="veto-proof-zero"/><div className={`veto-proof-fill ${seg.id==="veto"?"is-veto":seg.value>0?"is-positive":"is-negative"}`} style={{left:`${seg.left}%`,width:`${seg.width}%`}}/></div>
                  <div className="veto-proof-bar-value"><Bps value={seg.value}/></div>
                </div>)}
              </div>
              <div className="veto-proof-smallprint"><ShieldAlert size={15}/><span>{ru?"Нельзя интерпретировать эти значения как результаты реальных исполненных сделок. Лучший baseline нельзя выбирать задним числом и выдавать за торговое преимущество.":"Not executable trades. Selecting the best baseline after observing outcomes introduces hindsight bias. No strategy profit claim is made."}</span></div>
            </>:<div className="veto-proof-unavailable"><ShieldAlert size={24}/><b>{ru?"Надёжный отчёт для горизонта отсутствует":"No eligible report for this window"}</b><p>{ru?"Нужна выборка минимум 100 записей, точные значения и указанная методика. Пустой график не заменяется примерными числами.":"Requires 100+ observations, valid values and an explicit comparable methodology. Missing data is never replaced by synthetic performance."}</p></div>}
          </div>
          <div className="veto-proof-source-strip"><span>{ru?"Модель":"Model"}: {quality.modelVersion??"—"}</span><span>{ru?"Источник":"Report"}: <Timestamp date={quality.asOf} ru={ru}/></span><span>{ru?"Транспорт":"Transport"}: {transports.quality}</span></div>
        </div>
      </section>

      <section className="veto-proof-section" aria-labelledby="veto-proof-timeline-title">
        <div className="veto-proof-section-head"><div><div className="veto-proof-kicker"><History size={16}/> 02 / IMMUTABLE DECISION TRACE</div>
          <h2 id="veto-proof-timeline-title">{ru?"Посмотрите, что система действительно записала.":"See what the system actually recorded."}</h2>
          <p>{ru?"Публичный журнал сохранённых решений, а не отобранные истории успеха. Ссылка ведёт к конкретному доказательству с исходными временными метками.":"A chronological public decision trail, not a highlight reel. Each record links to its timestamped evidence page."}</p>
        </div><span className="veto-proof-status"><Activity size={14}/>{ru?"ИСТОРИЯ, НЕ PNL":"HISTORY, NOT PNL"}</span></div>
        <div className="veto-proof-traces">
          <div className="veto-proof-symbols" role="group" aria-label={ru?"Монета":"Asset"}>
            {symbols.map(s=><button key={s} type="button" aria-pressed={symbol===s} onClick={()=>setSymbol(s)} className={symbol===s?"selected":""}>{s}</button>)}
          </div>
          {traces.length>0?<div className="veto-proof-trace-list">{traces.slice(0,12).map((trace)=>(
            <Link to="/live/$proofSlug" params={{proofSlug:trace.slug}} key={trace.slug} className="veto-proof-trace">
              <span className="veto-proof-trace-date"><Timestamp date={trace.at} ru={ru}/></span>
              <span className="veto-proof-trace-content"><strong>{trace.explanation.replaceAll("_"," ")}</strong><small>{trace.eventKind.replaceAll("_"," ")} · {trace.modelVersion??"MARKET SAFETY"}</small></span>
              <span className={`veto-proof-trace-state ${trace.decision==="VETO"?"is-veto":""}`}>{trace.decision}</span><ArrowUpRight className="veto-proof-trace-arrow" size={17}/>
            </Link>
          ))}</div>:<div className="veto-proof-unavailable"><Database size={24}/><b>{ru?"История недоступна":"No verified history received"}</b><p>{ru?"Проверьте соединение и источники данных.":"Verify the data transport; no records are being fabricated."}</p></div>}
          <div className="veto-proof-source-strip"><span>{ru?"Источник":"Source"}: veto_live_decision_history</span><span>{ru?"Транспорт":"Transport"}: {transports.history}</span><Link to="/live">{ru?"Текущий терминал":"Live observatory"} <ArrowUpRight size={13}/></Link></div>
        </div>
      </section>

      <section className="veto-proof-section">
        <div className="veto-proof-kicker"><FlaskConical size={16}/> 03 / SCIENTIFIC HONESTY</div>
        <h2 className="mt-4 max-w-4xl text-3xl font-semibold tracking-[-.05em] sm:text-5xl">{ru?"Важнее знать, чего мы пока не доказали.":"A serious laboratory publishes its limits."}</h2>
        <div className="veto-proof-limit-grid">
          <Limit icon={Waypoints} name={ru?"Пересечение наблюдений":"Overlapping windows"} text={ru?"Одна рыночная ситуация может дать несколько результатов в разных горизонтах. Простое сложение выборок будет вводить в заблуждение.":"Several horizon outcomes may come from the same market moment. Adding them as independent samples would inflate confidence."}/>
          <Limit icon={Scale} name={ru?"Контрольные стратегии":"Fixed reference policies"} text={ru?"Always Long, Short и Wait — описательные сравнения, не симулированные полноценные портфели с риском, ликвидностью и ограничениями.":"Always Long, Short and Wait are descriptive reference policies, not full portfolio simulations with capacity and risk."}/>
          <Limit icon={ShieldAlert} name={ru?"Нет гарантии преимущества":"No guaranteed edge"} text={ru?"Отчёт WATCH или недостаточная выборка не дают основания говорить о подтверждённой доходности.":"WATCH and insufficient evidence are not a verified profitable trading strategy."}/>
        </div>
        <div className="veto-proof-end"><div><span>FINANCIAL FRONTIER / VETO RESEARCH</span><h3>{ru?"Следующий шаг — репликация на будущих данных.":"The next test is independent, future-data replication."}</h3><p>{ru?"Гипотеза → фиксированная методика → независимый тест → опубликованный результат.":"Hypothesis → frozen protocol → independent test → published evidence."}</p></div><Link to="/frontier">{ru?"Открыть исследования":"Open the scientific ledger"} <ArrowRight size={18}/></Link></div>
      </section>
    </main>
  </div>;
}
function Limit({icon:Icon,name,text}:{icon:typeof Scale;name:string;text:string}){
  return <article className="veto-proof-limit"><Icon size={22}/><h3>{name}</h3><p>{text}</p></article>;
}
