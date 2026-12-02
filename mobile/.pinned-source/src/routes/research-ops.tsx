import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  ArrowRight, ArrowUpRight, BookOpenCheck, ChartScatter,
  CircleDashed, Database, FlaskConical, GitBranch, Microscope, ShieldCheck, TrendingUp,
} from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { ResearchSectionNav } from "@/components/research/research-section-nav";
import { RegimeEvolution } from "@/components/markets/regime-evolution";
import { AlphaFactoryAutomation } from "@/components/research/alpha-factory-automation";
import { ProspectiveResearchMr05 } from "@/components/research/prospective-research-mr05";
import { ResearchSourceAtlas } from "@/components/research/research-source-atlas";
import { MarketSourceStatus } from "@/components/system/market-source-status";
import { CrossAssetResearchMr02 } from "@/components/research/cross-asset-research-mr02";
import { useMarketStateTimeline } from "@/data/intelligence/use-market-state-timeline";
import { analyzeMarketTransitions, MIN_VETO_TRANSITIONS } from "@/domain/research-transition-protocol";
import { PRODUCTION_DECISION_SYMBOLS } from "@/domain/instrument-identity";
import { useI18n } from "@/lib/i18n";
import "../research-mission.css";

export const Route = createFileRoute("/research-ops")({
  head: () => ({
    meta: [
      {title:"Research Mission Control — VETO Intelligence / Margaryan Labs"},
      {name:"description",content:"An actual read-only research bench on time-stamped VETO Market State observations: reproducible exploratory hypotheses, transparent limitations and linked paper-science workspaces."},
    ],
  }),
  component: ResearchMissionControl,
});

const ROUTES = [
  {n:"01",title:"FINANCIAL FRONTIER",ru:"Научный журнал",en:"Scientific ledger",to:"/frontier",kind:"PUBLISHED JOURNAL",icon:Microscope},
  {n:"02",title:"DISCOVERY BENCH",ru:"Проверка гипотез",en:"Hypothesis tests",to:"/academy/discovery",kind:"LOCAL SCIENCE",icon:FlaskConical},
  {n:"03",title:"EVIDENCE REVIEW",ru:"Воспроизводимость",en:"Reproducibility",to:"/academy/evidence",kind:"INDEPENDENT CHECK",icon:ShieldCheck},
  {n:"04",title:"PAPER OBSERVATORY",ru:"Будущие наблюдения",en:"Prospective observations",to:"/forward-paper",kind:"SOURCE-DEPENDENT",icon:TrendingUp},
  {n:"05",title:"HISTORICAL LAB",ru:"История решений",en:"Decision history",to:"/history-lab",kind:"PUBLIC RLS",icon:BookOpenCheck},
  {n:"06",title:"ALPHA FACTORY AF-01",ru:"Три автоматических исследования",en:"Run a frozen 3-asset batch",to:"/alpha-factory",kind:"ON-DEMAND BATCH",icon:FlaskConical},
  {n:"07",title:"DISCOVERY ENGINE MR-04",ru:"Проверка исследовательских гипотез",en:"Hypothesis falsification lab",to:"/research-discovery",kind:"FIXED NEGATIVE CONTROLS",icon:GitBranch},
  {n:"08",title:"PROSPECTIVE RESEARCH MR-05",ru:"Будущие исследования с фиксацией времени",en:"DB-clock prospective study",to:"/research-prospective",kind:"SERVER-REGISTERED PROTOCOL",icon:FlaskConical},
] as const;

function utc(value:number,ru:boolean) {
  return new Date(value).toLocaleString(ru?"ru-RU":"en-US",{
    timeZone:"UTC",month:"short",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",
  })+" UTC";
}
function Stat({label,value,note}:{label:string,value:string,note:string}){
  return <div className="veto-research-stat"><span>{label}</span><strong>{value}</strong><small>{note}</small></div>;
}
function ResearchMissionControl(){
  const {locale}=useI18n();const ru=locale==="ru";
  const [symbol,setSymbol]=useState("BTC");
  const data=useMarketStateTimeline(symbol,360);
  const study=analyzeMarketTransitions(data.points,symbol);
  const sampleAvailable=study.observedRows>0;
  // A truncated page cannot yield complete rate estimates for its time window:
  // show local sample details but withhold descriptive fraction as a "result".
  const ratio=study.reversalsPerVetoDeparture;
  const pct=ratio===null||data.sourceCapped?"—":(ratio*100).toFixed(1)+"%";
  const sampleTag=study.verdict==="NO_SAMPLE"?(ru?"НЕТ ВЫБОРКИ":"NO SAMPLE")
    :study.verdict==="UNDERPOWERED"?(ru?"НЕДОСТАТОЧНО СОБЫТИЙ":"UNDERPOWERED")
    :(ru?"ИССЛЕДОВАТЕЛЬСКИЙ СРЕЗ":"EXPLORATORY SAMPLE");

  return <div className="veto-research-mission min-h-screen bg-[#050607] text-white">
    <PublicNav/>
    <div className="veto-research-subnav-wrap mx-auto max-w-[1600px] min-w-0 px-3 min-[380px]:px-5 sm:px-8"><ResearchSectionNav/></div>
    <main className="mx-auto max-w-[1540px] min-w-0 px-4 pb-24 pt-10 sm:px-8">
      <header className="veto-research-mission__hero">
        <div className="veto-research-mission__eyebrow"><GitBranch size={16}/> MARGARYAN LABS / VETO INTELLIGENCE / FINANCIAL FRONTIER</div>
        <div className="veto-research-mission__hero-grid">
          <div>
            <h1>RESEARCH.<br/><em>IN MOTION.</em></h1>
            <p className="veto-research-mission__lead">{ru
              ?"Не коллекция текстовых карточек. Живая исследовательская мастерская на сохранённых наблюдениях VETO — с экспериментом, графиками, ограничениями и воспроизводимым вопросом."
              :"Not another wall of text. A research workbench built on recorded VETO observations — experiments, real charts, limitations and reproducible questions."}</p>
            <div className="veto-research-mission__hero-actions">
              <a href="#mission-experiment" className="veto-research-mission__primary">{ru?"Запустить исследование":"Inspect an experiment"}<ArrowRight size={16}/></a>
              <Link to="/research-terminal" className="veto-research-mission__secondary">{ru?"Единый научный терминал":"Unified Research Terminal"}<ArrowUpRight size={16}/></Link>
              <Link to="/alpha-factory" className="veto-research-mission__secondary">{ru?"Запустить Alpha Factory":"Run Alpha Factory"}<ArrowUpRight size={16}/></Link>
              <Link to="/frontier" className="veto-research-mission__secondary">{ru?"Научный журнал":"Research ledger"}<ArrowUpRight size={16}/></Link>
            </div>
          </div>
          <div className="veto-research-mission__hero-console" aria-label={ru?"Концептуальная цепочка исследования":"Research pipeline diagram"}>
            <div><span>VETO / SCIENTIFIC PIPELINE</span><span>WORKFLOW · CONCEPT</span></div>
            {(["01  OBSERVE","02  HYPOTHESIZE","03  EXPERIMENT","04  FALSIFY","05  REVIEW","06  GOVERN"] as const).map((name,index)=>
              <div key={name} className="veto-research-mission__pipeline-row" data-last={index===5}>
                <i/><b>{name}</b><span>{index===0?"RLS MARKET JOURNAL":index===2?"ACTUAL OBSERVATIONS":index===4?"HUMAN REVIEW":"PROTOCOL"}</span>
              </div>)}
            <p>{ru?"Схема процесса; не отчёт о выполненных исследованиях.":"Process architecture, not a claim that every stage was completed."}</p>
          </div>
        </div>
      </header>
      <section className="veto-research-mission__territories" aria-label={ru?"Карта исследовательских инструментов":"Research workspaces"}>
        {ROUTES.map(r=>{
          const Icon=r.icon;
          return <Link to={r.to} key={r.n} className="veto-research-mission__territory">
            <div><span>{r.n} / {r.kind}</span><Icon size={20}/></div>
            <strong>{r.title}</strong><small>{ru?r.ru:r.en}</small>
            <ArrowRight className="veto-research-mission__territory-arrow" size={17}/>
          </Link>;
        })}
      </section>
      <section id="mission-experiment" className="veto-research-mission__study">
        <div className="veto-research-mission__study-head">
          <div>
            <div className="veto-research-mission__eyebrow"><ChartScatter size={17}/> EXPERIMENT / MR-01 · RECORDED MARKET STATE</div>
            <h2>{ru?"Проверь гипотезу.":"Question the regime."}</h2>
            <p>{ru?"Вопрос: как часто состояние VETO сменяется WAIT в течение 120 секунд? Считаем только реально сохранённые переходы, без предположений о движении цены."
              :"Question: how often is an observed VETO state followed by WAIT within 120 seconds? Count only stored transitions, without inferring returns."}</p>
          </div>
          <span className="veto-research-mission__sample">{sampleTag}</span>
        </div>
        <div className="veto-research-mission__selector" role="group" aria-label={ru?"Выберите исследуемый актив":"Select research asset"}>
          {PRODUCTION_DECISION_SYMBOLS.map(s=><button key={s} type="button" aria-pressed={symbol===s} onClick={()=>setSymbol(s)}>{s}</button>)}
        </div>
        <div className="veto-research-mission__stats">
          <Stat label={ru?"ЗАПИСИ СРЕЗА":"OBSERVED RECORDS"} value={sampleAvailable?String(study.observedRows):"—"} note={ru?"Загружено за 6 часов":"Loaded in the 6h window"}/>
          <Stat label={ru?"ПЕРЕХОДЫ СОСТОЯНИЙ":"STATE TRANSITIONS"} value={sampleAvailable?String(study.transitionPairs):"—"} note={ru?"Только последовательные изменения":"Adjacent observed changes only"}/>
          <Stat label={ru?"ВЫХОДЫ ИЗ VETO":"VETO DEPARTURES"} value={sampleAvailable?String(study.vetoDepartures):"—"} note={ru?"Фактические пары событий":"Observed event pairs"}/>
          <Stat label="VETO → WAIT ≤ 120s" value={sampleAvailable?String(study.fastVetoToWait):"—"} note={ru?"Наблюдаемые быстрые переходы":"Observed fast transitions"}/>
          <Stat label={ru?"ДОЛЯ В ВЫБОРКЕ":"SAMPLE PROPORTION"} value={sampleAvailable?pct:"—"} note={ru?"Описание, не оценка прибыли":"Descriptive, not profit odds"}/>
        </div>
        <div className="veto-research-mission__study-grid">
          <div className="veto-research-mission__plot">
            <div className="veto-research-mission__plot-header"><span>MR-01 / VETO → WAIT</span><span>6H · {symbol}</span></div>
            <h3>{ru?"Когда происходили переходы?":"When did the transitions occur?"}</h3>
            {study.pairs.length ? <div className="veto-research-mission__transition-list">
              {study.pairs.slice(-12).reverse().map(p=><div key={p.id}>
                <span>{utc(p.at,ru)}</span><strong>{p.previous}<i/> {p.next}</strong>
                <span>{p.elapsedSeconds.toFixed(0)}s</span>
              </div>)}
            </div> : <div className="veto-research-mission__empty"><CircleDashed size={25}/>{data.transport==="CONNECTING"?(ru?"Читаем реальные события…":"Loading recorded observations…"):(ru?"В выбранном окне нет переходов":"No transitions in the selected window")}</div>}
            {data.sourceCapped&&<div className="veto-research-mission__warning">{ru?"Достигнут лимит выборки 720 записей — нельзя считать долю полной историей окна.":"720-row sample cap reached: fractions cannot describe the full interval."}</div>}
          </div>
          <div className="veto-research-mission__protocol">
            <div className="veto-research-mission__eyebrow"><Database size={16}/> PROTOCOL / REPRODUCIBILITY</div>
            <h3>{ru?"Что мы на самом деле доказали?":"What does this evidence establish?"}</h3>
            <div className="veto-research-mission__protocol-row"><span>INPUT</span><strong>veto_market_state_history · public RLS</strong></div>
            <div className="veto-research-mission__protocol-row"><span>WINDOW</span><strong>6H · UTC · {symbol}</strong></div>
            <div className="veto-research-mission__protocol-row"><span>PAIR RULE</span><strong>VETO → WAIT ≤ 120s</strong></div>
            <div className="veto-research-mission__protocol-row"><span>SAMPLE RULE</span><strong>≥ {MIN_VETO_TRANSITIONS} VETO departures</strong></div>
            <div className="veto-research-mission__protocol-row"><span>STATUS</span><strong>{sampleTag}</strong></div>
            <div className="veto-research-mission__protocol-note">
              <ShieldCheck size={17}/><p>{ru
                ?"Даже при достаточной выборке это только описательная статистика. Нужны независимая проверка, контроль смещения, holdout и реальные costs/outcomes прежде чем делать вывод о торговом преимуществе."
                :"Even with enough rows this is descriptive evidence only. Independent replication, bias controls, holdout and actual costs/outcomes are required before any trading-edge claim."}</p>
            </div>
          </div>
        </div>
      </section>
      <RegimeEvolution symbol={symbol}/>
      <CrossAssetResearchMr02 compact/>
      <MarketSourceStatus compact/>
      <ProspectiveResearchMr05 compact/>
      <ResearchSourceAtlas/>
      <AlphaFactoryAutomation compact/>
      <section className="veto-research-mission__future">
        <div><div className="veto-research-mission__eyebrow"><FlaskConical size={17}/> ALPHA FACTORY / RESEARCH ARENA</div>
          <h2>{ru?"Следующая граница — автоматизированная проверка гипотез.":"Next: automated hypothesis validation."}</h2>
          <p>{ru?"Research Arena и расширенный Paper Trading Lab пока рассматриваются отдельно. Здесь уже действует исследование на реальных архивных данных; это не означает, что автономная Alpha Factory запущена."
            :"Research Arena and expanded Paper Trading Lab remain separate review tracks. This experiment uses real archived data; it does not imply the autonomous Alpha Factory is running."}</p></div>
        <div className="veto-research-mission__future-links">
          <Link to="/alpha-factory">{ru?"Alpha Factory — запустить пакет":"Run Alpha Factory"}<ArrowRight size={16}/></Link>
          <Link to="/forward-paper">{ru?"Проспективный Paper Observatory":"Prospective Paper Observatory"}<ArrowRight size={16}/></Link>
          <Link to="/academy/discovery">{ru?"Discovery Bench":"Discovery Bench"}<ArrowRight size={16}/></Link>
          <Link to="/explore">{ru?"Все возможности VETO":"All VETO capabilities"}<ArrowRight size={16}/></Link>
        </div>
      </section>
    </main>
  </div>;
}
