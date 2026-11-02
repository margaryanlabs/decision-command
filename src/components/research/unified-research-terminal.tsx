import {useEffect,useState,type KeyboardEvent as ReactKeyboardEvent} from "react";
import {Link} from "@tanstack/react-router";
import {
  Activity, ArrowRight, ArrowUpRight, BarChart3, BookOpen, CheckCircle2,
  Clock3, Database, FlaskConical, GitBranch, LockKeyhole, Microscope,
  Radio, ShieldAlert, ShieldCheck, Workflow,
} from "lucide-react";
import {useI18n} from "@/lib/i18n";
import {usePublicEvidence} from "@/data/intelligence/use-public-evidence";
import {MR05_ID,projectMr05,type Mr05Hour,type Mr05Protocol} from "@/domain/research-mr05-prospective";
import {ResearchSourceAtlas} from "@/components/research/research-source-atlas";
import {CrossAssetResearchMr02} from "@/components/research/cross-asset-research-mr02";
import {ProspectiveResearchMr05} from "@/components/research/prospective-research-mr05";
import {AlphaFactoryConsole} from "@/components/research/alpha-factory-console";
import {AlphaFactoryAutomation} from "@/components/research/alpha-factory-automation";
import "./unified-research-terminal.css";
import { RESEARCH_TAB_IDS, nextResearchTab, type ResearchTabId } from "@/domain/research-tab-navigation";

const workspaceKeys=RESEARCH_TAB_IDS;
export type ResearchTerminalWorkspace=ResearchTabId;
const workspaces=[
  {id:"overview",icon:BarChart3,code:"00",en:"Overview",ru:"Обзор",captionEn:"Evidence command center",captionRu:"Центр наблюдений"},
  {id:"market",icon:Activity,code:"01",en:"Market states",ru:"Состояния рынков",captionEn:"MR-02 / MR-03",captionRu:"MR-02 / MR-03"},
  {id:"discovery",icon:Microscope,code:"02",en:"Hypothesis lab",ru:"Лаборатория гипотез",captionEn:"MR-04 / retrospective",captionRu:"MR-04 / ретроспектива"},
  {id:"prospective",icon:Clock3,code:"03",en:"Future evidence",ru:"Будущие наблюдения",captionEn:"MR-05 / DB-clock",captionRu:"MR-05 / время базы"},
  {id:"factory",icon:FlaskConical,code:"04",en:"Alpha Factory",ru:"Alpha Factory",captionEn:"On-demand / schedule review",captionRu:"По запросу / проверка запуска"},
  {id:"governance",icon:ShieldCheck,code:"05",en:"Scientific review",ru:"Научная проверка",captionEn:"Methods / authority / audit",captionRu:"Методика / допуск / аудит"},
] as const;
const isWorkspace=(v:unknown):v is ResearchTerminalWorkspace=>
  typeof v==="string"&&workspaceKeys.some(x=>x===v);

function formatUtc(value:number|null,ru:boolean){
  return value===null?"—":new Date(value).toLocaleString(ru?"ru-RU":"en-US",{
    timeZone:"UTC",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit",
  })+" UTC";
}
function SourceReadiness({ru}:{ru:boolean}){
  const protocol=usePublicEvidence<Mr05Protocol>(
    "/veto_research_mr05_protocol?select=protocol_id,registered_at,first_window_start,source_class,preregistration_class,frozen_controls,independently_replicated,statistically_validated,trading_enabled&protocol_id=eq."+MR05_ID+"&limit=1",60_000);
  const hours=usePublicEvidence<Mr05Hour>(
    "/veto_research_mr05_hourly?select=protocol_id,window_start,window_end,captured_at,source_status,observed_sources,source_signed,statistically_validated,trading_enabled&order=window_start.desc&limit=48",60_000);
  const transport=protocol.transport==="CONNECTING"||hours.transport==="CONNECTING"
    ?"CONNECTING":protocol.transport!=="LIVE"?protocol.transport:hours.transport==="EMPTY"?"LIVE":hours.transport;
  const report=projectMr05(protocol.rows[0]??null,hours.rows,transport);
  const pending=report.stage==="CONNECTING"||report.stage==="UNTRUSTED";
  const registered=report.registeredByDbClock;
  const latest=report.rows.at(-1)?.capturedAt??null;
  const incomplete=report.capturedWindows-report.completeWindows;
  const status=report.stage==="CONNECTING"?(ru?"Подключение":"Connecting"):
    report.stage==="UNTRUSTED"?(ru?"Проверить источник":"Source check required"):
    report.stage==="NOT_REGISTERED"?(ru?"Нет регистрации":"Registration missing"):
    report.stage==="AWAITING_FIRST_FUTURE_HOUR"?(ru?"Ожидает наблюдений":"Awaiting evidence"):
    report.stage==="SOURCE_QUALITY_HOLD"?(ru?"Низкое качество данных":"Quality restricted"):
    ru?"Сбор будущих наблюдений":"Future evidence captured";
  return <div className="vrt-readiness" aria-label={ru?"Состояние подтверждённых исследований":"Observed research evidence status"}>
    <div className="vrt-readiness__top">
      <div><Radio size={16}/><span>{ru?"СОСТОЯНИЕ ИССЛЕДОВАТЕЛЬСКОГО КОНТУРА":"OBSERVED RESEARCH STATE"}</span></div>
      <strong data-stage={report.stage}><i/>{status}</strong>
    </div>
    <div className="vrt-readiness__numbers">
      <div><span>{ru?"Протокол MR-05":"MR-05 protocol"}</span><strong className="vrt-readiness__label">{pending?"—":registered?(ru?"Зарегистрирован":"Registered"):(ru?"Нет":"Missing")}</strong><small>{ru?"Действительное время сервера":"Recorded server time"}</small></div>
      <div><span>{ru?"Сохранённые часы":"Captured hours"}</span><strong>{pending?"—":report.capturedWindows}</strong><small>{ru?"Фактические записи базы":"Observed database entries"}</small></div>
      <div><span>{ru?"Полные источники":"Complete-source hours"}</span><strong>{pending?"—":report.completeWindows}</strong><small>{ru?"Все 3 рынка по правилам":"All three assets pass checks"}</small></div>
      <div><span>{ru?"Ограниченные часы":"Restricted hours"}</span><strong>{pending?"—":incomplete}</strong><small>{ru?"Не объявляем подтверждением":"Excluded from validation"}</small></div>
    </div>
    <div className="vrt-readiness__base">
      <span><Database size={15}/>{ru?"Последняя сохранённая запись":"Latest stored capture"}: <b>{formatUtc(latest,ru)}</b></span>
      <span><LockKeyhole size={15}/>{ru?"Торговый допуск: ОТКЛЮЧЁН":"Trade authority: DISABLED"}</span>
    </div>
    {report.error&&<div className="vrt-readiness__alert" role="status"><ShieldAlert size={15}/>{report.error}</div>}
  </div>;
}
function Methodology({ru}:{ru:boolean}){
  const rows=[
    {icon:ShieldCheck,to:"/research-review" as const,label:ru?"Независимая проверка методологии":"Methodology and evidence review",sub:"REVIEW 021 / SCIENCE"},
    {icon:Database,to:"/research-health" as const,label:ru?"Проверка состояния источников":"Evidence transport & health",sub:"SOURCE INTEGRITY"},
    {icon:GitBranch,to:"/research-replication" as const,label:ru?"Регистрация будущего эксперимента":"External venue replication protocol",sub:"H022 / PROSPECTIVE"},
    {icon:BookOpen,to:"/frontier" as const,label:ru?"Научные публикации":"Financial Frontier journal",sub:"RESEARCH PUBLICATIONS"},
    {icon:FlaskConical,to:"/forward-paper" as const,label:ru?"Бумажные наблюдения":"Forward Paper Observatory",sub:"NO LIVE TRADING"},
    {icon:Activity,to:"/research-ops" as const,label:ru?"Классический центр исследований":"Research Mission Control",sub:"ORIGINAL WORKSPACE"},
  ];
  return <div className="vrt-audit">
    <div className="vrt-audit__statement"><ShieldAlert size={24}/><div><strong>{ru?"Наука не подтверждает доходность автоматически.":"Scientific evidence is not a trading signal."}</strong><p>{ru?"Даже сохранённые будущие данные и согласованность нескольких рынков не доказывают причинность, прибыльность или независимость источников.":"Even prospectively stored observations do not establish causality, profitability or independent venue attestation."}</p></div></div>
    <div className="vrt-audit__grid">{rows.map(x=>{
      const Icon=x.icon;
      return <Link to={x.to} key={x.to} className="vrt-audit__card">
        <div><Icon size={21}/><ArrowUpRight size={17}/></div>
        <span>{x.sub}</span><strong>{x.label}</strong>
      </Link>;
    })}</div>
    <AlphaFactoryAutomation compact/>
  </div>;
}
export function UnifiedResearchTerminal(){
  const {locale}=useI18n(),ru=locale==="ru";
  const [workspace,setWorkspace]=useState<ResearchTerminalWorkspace>("overview");
  useEffect(()=>{
    const sync=()=>{
      const next=new URLSearchParams(window.location.search).get("view");
      setWorkspace(isWorkspace(next)?next:"overview");
    };
    sync();
    window.addEventListener("popstate",sync);
    return ()=>window.removeEventListener("popstate",sync);
  },[]);
  // Back/forward navigation restores the matching workspace. No accidental
  // query-related data changes or reload of research pipeline services.
  const selected=workspaces.find(w=>w.id===workspace)??workspaces[0];
  function activate(next:ResearchTerminalWorkspace){
    setWorkspace(next);
    if(typeof window!=="undefined"){
      const u=new URL(window.location.href);
      if(next==="overview")u.searchParams.delete("view");else u.searchParams.set("view",next);
      window.history.replaceState(window.history.state,"",u.pathname+u.search+u.hash);
    }
  }
  function onResearchTabKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    const next = nextResearchTab(workspace, event.key);
    if (!next) return;
    event.preventDefault();
    activate(next);
    // Only the selected tab belongs in the regular Tab order. Arrow/Home/End
    // can still move focus between all six actual tab buttons.
    event.currentTarget.parentElement
      ?.querySelector<HTMLButtonElement>("#vrt-tab-" + next)
      ?.focus();
  }
  const CurrentIcon=selected.icon;
  return <div className="vrt" aria-label={ru?"Единый научно-исследовательский терминал VETO":"VETO unified scientific research terminal"}>
    <header className="vrt-hero">
      <div><div className="vrt-eyebrow"><Activity size={17}/> MARGARYAN LABS / VETO INTELLIGENCE / SCIENCE OS</div>
        <h1>RESEARCH<span className="vrt-hero__slash">/</span><br/><em>TERMINAL.</em></h1>
        <p>{ru?"Все исследовательские инструменты VETO в одной системе: наблюдаем, проверяем гипотезы, фиксируем будущие данные и контролируем границу между наукой и торговлей.":"One environment for VETO's research: observe markets, challenge hypotheses, record future evidence and enforce the boundary between science and trading."}</p>
      </div>
      <div className="vrt-hero__seal"><div><ShieldCheck size={17}/> RESEARCH-ONLY AUTHORITY</div><strong>06</strong><span>{ru?"рабочих режимов":"integrated workspaces"}</span><small>{ru?"Существующие MR-02 / MR-03 / MR-04 / MR-05 / AF-01 / AF-02":"Existing MR-02 / MR-03 / MR-04 / MR-05 / AF-01 / AF-02"}</small></div>
    </header>
    <div className="vrt-layout">
      <aside className="vrt-sidebar">
        <div className="vrt-sidebar__head"><span>{ru?"РАБОЧИЕ ОБЛАСТИ":"WORKSPACES"}</span><small>SCIENCE / 06</small></div>
        <div role="tablist" className="vrt-sidebar__tabs" aria-label={ru?"Разделы терминала":"Research terminal workspaces"}>
          {workspaces.map(row=>{
            const Icon=row.icon;
            return <button key={row.id} type="button"
              id={"vrt-tab-"+row.id}
              role="tab" aria-selected={workspace===row.id}
              tabIndex={workspace===row.id ? 0 : -1}
              aria-controls="vrt-workspace-panel"
              className="vrt-sidebar__tab" data-active={workspace===row.id}
              onClick={()=>activate(row.id)} onKeyDown={onResearchTabKeyDown}>
              <span className="vrt-sidebar__icon"><Icon size={20}/></span>
              <span className="vrt-sidebar__tabcopy"><strong>{ru?row.ru:row.en}</strong><small>{ru?row.captionRu:row.captionEn}</small></span>
              <span className="vrt-sidebar__index">{row.code}</span>
            </button>;
          })}
        </div>
        <div className="vrt-sidebar__foot"><LockKeyhole size={17}/>
          <div><b>OBSERVE ≠ EXECUTE</b><small>{ru?"Никакой передачи полномочий боту или торговому движку":"No authority delegated to an execution bot"}</small></div>
        </div>
      </aside>
      <main id="vrt-workspace-panel" className="vrt-stage" role="tabpanel" aria-labelledby={"vrt-tab-"+workspace}>
        <header className="vrt-stage__head"><div><span>VETO / {selected.code} / {workspace.toUpperCase()}</span><h2><CurrentIcon size={22}/>{ru?selected.ru:selected.en}</h2></div><Link to="/research-review">{ru?"Методология и источники":"Methodology & source controls"}<ArrowUpRight size={15}/></Link></header>
        {workspace==="overview"&&<div className="vrt-view" key="overview">
          <SourceReadiness ru={ru}/>
          <div className="vrt-context"><div><Workflow size={20}/><strong>{ru?"Наблюдение → контроль → проверка":"Observation → controls → review"}</strong><p>{ru?"Числа и графики ниже строятся из сохранённых наблюдений, а не из демонстрационных сценариев.":"The charts below are derived from retained observations, not fictional demo scenarios."}</p></div><button onClick={()=>activate("market")}>{ru?"Рыночные наблюдения":"Market evidence"}<ArrowRight size={16}/></button></div>
          <ResearchSourceAtlas/>
          <div className="vrt-next">
            {[workspaces[1],workspaces[2],workspaces[3]].map(r=>{
              const Icon=r.icon;
              return <button type="button" key={r.id} onClick={()=>activate(r.id)}><Icon size={21}/><span>{ru?r.ru:r.en}</span><ArrowRight size={16}/></button>;
            })}
          </div>
        </div>}
        {workspace==="market"&&<div className="vrt-view" key="market">
          <div className="vrt-context"><div><Activity size={21}/><strong>MR-02 + MR-03 / OBSERVED MARKET STATES</strong><p>{ru?"Часовая шкала BTC / ETH / SOL, переходы состояний и научный контроль синхронности.":"BTC / ETH / SOL recorded-state timelines, transitions and descriptive synchrony controls."}</p></div><button onClick={()=>activate("discovery")}>{ru?"Проверить гипотезы":"Inspect hypotheses"}<ArrowRight size={16}/></button></div>
          <CrossAssetResearchMr02 compact/>
        </div>}
        {workspace==="discovery"&&<div className="vrt-view" key="discovery">
          <div className="vrt-context"><div><Microscope size={21}/><strong>MR-04 / RETROSPECTIVE FALSIFICATION</strong><p>{ru?"Три фиксированные пары, две половины уже записанной истории и восемь отрицательных контролей. Не перспективное доказательство.":"Three fixed pairs, two already-observed halves and eight negative controls. Not prospective validation."}</p></div><button onClick={()=>activate("prospective")}>{ru?"Будущие данные":"Future evidence"}<ArrowRight size={16}/></button></div>
          <CrossAssetResearchMr02 showDiscovery/>
        </div>}
        {workspace==="prospective"&&<div className="vrt-view" key="prospective">
          <ProspectiveResearchMr05/>
        </div>}
        {workspace==="factory"&&<div className="vrt-view" key="factory">
          <div className="vrt-context"><div><FlaskConical size={21}/><strong>ALPHA FACTORY / EXPERIMENT WORKBENCH</strong><p>{ru?"Запуск исследовательского пакета вручную; запланированный GitHub workflow показывается только по фактическим запускам.":"Run a bounded research batch on demand; scheduled GitHub runs are displayed only if actually observed."}</p></div><button onClick={()=>activate("governance")}>{ru?"Научные ограничения":"Scientific safeguards"}<ArrowRight size={16}/></button></div>
          <AlphaFactoryConsole/>
          <AlphaFactoryAutomation/>
        </div>}
        {workspace==="governance"&&<div className="vrt-view" key="governance"><Methodology ru={ru}/></div>}
      </main>
    </div>
    <footer className="vrt-footer"><span><ShieldCheck size={17}/>{ru?"Весь терминал использует существующие публичные наблюдения. Данные неполных часов, подтверждённая доходность и новые научные открытия не выдумываются.":"Existing read-only public evidence only. Missing sources, hypothetical returns and unverified scientific discoveries are never fabricated."}</span><Link to="/research-ops">{ru?"Старый центр исследований":"Original Research Mission Control"}<ArrowUpRight size={15}/></Link></footer>
  </div>;
}
