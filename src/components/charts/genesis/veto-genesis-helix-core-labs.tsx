import {useState,useReducer,lazy,Suspense} from "react";
import {ArrowUpRight} from "lucide-react";
import {useI18n} from "@/lib/i18n";
import {localizedPublicHref} from "@/lib/veto-charts-public-seo";
import {VetoHelixOriginalMark} from "../veto-helix-original-mark";
import {VetoHelixKineticStory} from "../veto-helix-kinetic-story";
import {HELIX_PROTOCOL} from "@/domain/veto-helix-research";
import {GENESIS_EXECUTION_STAGES,initialExecutionDemo,advanceExecutionDemo} from "@/domain/veto-genesis-execution-demo";
const Foundry=lazy(()=>import("../veto-helix-foundry").then(m=>({default:m.VetoHelixFoundry})));
const Archive=lazy(()=>import("../veto-helix-backtest-archive").then(m=>({default:m.VetoHelixBacktestArchive})));
type Props={ru:boolean;onNavigate:(target:string)=>void};

export function VetoGenesisHelix({ru,onNavigate}:Props){
 const {locale}=useI18n();
 return <section data-genesis-chapter="08" id="veto-helix" className="genesis-band genesis-helix" aria-labelledby="genesis-helix-title">
  <div className="genesis-shell"><div className="genesis-helix-intro"><div>
   <p className="genesis-kicker">08 / {ru?"АЛГОРИТМИЧЕСКИЙ ИНТЕЛЛЕКТ":"ALGORITHMIC INTELLIGENCE"}</p>
   <h2 id="genesis-helix-title">HELIX <span>Private.</span></h2>
   <p>{ru?"Рыночные данные становятся гипотезой. Дальнейший шаг определяют стратегия и лимиты риска.":"Market observations become a thesis. Strategy and risk limits determine what happens next."}</p>
   <a className="genesis-link" href={localizedPublicHref("/helix-private",locale)} onClick={()=>onNavigate("genesis_helix")}>{ru?"Открыть HELIX Private":"Discover HELIX Private"}<ArrowUpRight size={15}/></a>
  </div><div className="genesis-helix-mark" aria-hidden="true"><VetoHelixOriginalMark/></div></div>
  <VetoHelixKineticStory ru={ru}/>
  </div></section>;
}
export function VetoGenesisFoundry({ru}:Pick<Props,"ru">){
 const [open,setOpen]=useState(false);
 return <section data-genesis-chapter="09" id="veto-foundry" className="genesis-band genesis-research" aria-labelledby="genesis-foundry-title"><div className="genesis-shell">
 <p className="genesis-kicker">09 / STRATEGY FOUNDRY</p><h2 id="genesis-foundry-title">{ru?"От гипотезы к протоколу.":"Turn a thesis into a protocol."}</h2>
 <p className="genesis-research-note">{ru?"Используйте тот же конструктор исследовательского плана, что в HELIX. Публичный черновик остаётся только в памяти страницы.":"Use the same research-plan builder as HELIX. Public drafts remain in page memory only."}</p>
 <div className="genesis-research-desk"><div className="genesis-research-panel"><button type="button" className="genesis-button" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?(ru?"Закрыть черновик":"Close draft"):(ru?"Создать исследовательский план":"Build research plan")}</button>
 {open?<Suspense fallback={<p role="status">{ru?"Загрузка конструктора…":"Loading foundry…"}</p>}><Foundry ru={ru} showArchive={false}/></Suspense>:<p>{ru?"Гипотеза, рынок, хронологический train/test, издержки, версии и JSON-паспорт. Закрытие конструктора удаляет временный черновик.":"Thesis, market, chronological train/test, costs, revisions and a JSON passport. Closing the builder clears the temporary draft."}</p>}
 </div></div></div></section>;
}
export function VetoGenesisExecution({ru}:Pick<Props,"ru">){
 const [demo,dispatch]=useReducer(advanceExecutionDemo,undefined,initialExecutionDemo);
 const descriptions=ru?[
  "Историческая проверка стратегии с издержками. Здесь расчёт не запускается.",
  "Независимая проверка данных, устойчивости и out-of-sample. Не проведена в демо.",
  "Виртуальное исполнение требует отдельно подтверждённого допуска. Здесь нет запуска Paper.",
  "Нет подтверждённых результатов, авторизации, лимитов и согласия. Маршрут остановлен."
 ]:[
  "Historical strategy test with costs. No calculation is run here.",
  "Independent data, robustness and out-of-sample validation. Not performed in this demo.",
  "Virtual execution requires separate verified admission. No Paper start here.",
  "No verified results, authorization, risk mandate or consent. The path stops here."
 ];
 return <section data-genesis-chapter="10" id="veto-execution-showcase" className="genesis-band genesis-living" aria-labelledby="genesis-execution-title"><span className="genesis-anchor" id="veto-risk"/><span className="genesis-anchor" id="veto-paper-helix"/><span className="genesis-anchor" id="workflow"/><div className="genesis-shell genesis-living-grid">
 <header><p className="genesis-kicker">10 / THE SCIENCE OF EXECUTION</p><h2 id="genesis-execution-title">{ru?"Риск решает, что дальше.":"Risk decides what proceeds."}</h2><p>{ru?"Пройдите методологический маршрут. Ни одна демонстрация не выдаёт торговое разрешение.":"Explore the methodology. No demonstration grants trading authority."}</p></header>
 <div className="genesis-memory-record" data-genesis-execution-demo data-risk-blocked={demo.blocked}>
 <small className="genesis-kicker">{ru?"ИЛЛЮСТРАТИВНЫЙ МАРШРУТ · НЕ LIVE":"ILLUSTRATIVE WORKFLOW · NOT LIVE"}</small>
 <ol className="genesis-execution-rail">{GENESIS_EXECUTION_STAGES.map((name,i)=><li key={name} aria-current={i===demo.stage?"step":undefined} data-state={i>3?"LOCKED":i===demo.stage?demo.blocked?"DENIED":"INSPECTING":i<demo.stage?"EXPLAINED":"PENDING"}><span>0{i+1}</span><strong>{name.replaceAll("_"," ")}</strong><small>{i===4?(ru?"Нет допуска":"Not authorized"):i===5?(ru?"Нет ордера":"No order"):i===3&&demo.blocked?"WAIT":i<demo.stage?(ru?"Изучено":"Explained"):i===demo.stage?(ru?"Методология":"Methodology"):"—"}</small></li>)}</ol>
 <p aria-live="polite">{descriptions[demo.stage]}</p>
 <div className="genesis-replay-actions"><button type="button" className="genesis-button" disabled={demo.blocked} onClick={()=>dispatch("NEXT")}>{demo.blocked?(ru?"Маршрут заблокирован":"Path blocked"):(ru?"Следующий этап":"Next stage")}</button><button type="button" className="genesis-link" onClick={()=>dispatch("RESET")}>{ru?"Сначала":"Reset"}</button></div>
 <p className="genesis-research-note">{ru?"Не результаты бэктеста, не Paper-сессия и не запись реального ledger.":"Not backtest results, a Paper session or a real ledger entry."}</p>
 </div></div></section>;
}
const capabilities=[
 {name:"Source integrity",ru:"Целостность источников",keys:["sourceMaxAgeMs","bookMaxAgeMs"]},
 {name:"Regime & structure",ru:"Режим и структура",keys:["dailyFast","dailySlow","fourHourEma","breakoutWindow"]},
 {name:"Risk & costs",ru:"Риск и издержки",keys:["maxRiskPct","maxGrossExposurePct","maxSpreadBps","maxCostBps","maxFundingAbsoluteBps"]}
] as const;
export function VetoGenesisCore({ru}:Pick<Props,"ru">){
 const [focus,setFocus]=useState(0);
 const item=capabilities[focus]??capabilities[0];
 return <section data-genesis-chapter="11" id="veto-technology" className="genesis-band genesis-living" aria-labelledby="genesis-core-title"><div className="genesis-shell genesis-living-grid">
 <header><p className="genesis-kicker">11 / VETO CORE</p><h2 id="genesis-core-title">{ru?"Интеллект, который можно проверить.":"Built differently."}</h2><p>{ru?"Откройте параметры одного существующего исследовательского протокола HELIX_RESEARCH_V1. Это не универсальная конфигурация VETO.":"Inspect parameters of the existing HELIX_RESEARCH_V1 research protocol, not a universal VETO configuration."}</p></header>
 <div className="genesis-memory-record"><div className="genesis-proof-tabs" role="group" aria-label={ru?"Компоненты протокола":"Protocol components"}>{capabilities.map((c,i)=><button type="button" key={c.name} aria-pressed={focus===i} onClick={()=>setFocus(i)}>{ru?c.ru:c.name}</button>)}</div>
 <dl className="genesis-core-parameters">{item.keys.map(key=><div key={key}><dt>{key}</dt><dd>{HELIX_PROTOCOL[key]}</dd></div>)}</dl>
 <p className="genesis-research-note">{ru?"Параметры исходного протокола; не подтверждение эффективности, разрешения на сделки или текущей конфигурации аккаунта.":"Baseline protocol values; not proof of performance, trading permission or current account configuration."}</p></div></div></section>;
}
export function VetoGenesisLabs({ru}:Pick<Props,"ru">){
 const [open,setOpen]=useState(false);const {locale}=useI18n();
 return <section data-genesis-chapter="12" id="veto-labs" className="genesis-band genesis-research" aria-labelledby="genesis-labs-title"><span className="genesis-anchor" id="veto-proof"/><div className="genesis-shell"><p className="genesis-kicker">12 / VETO LABS</p><h2 id="genesis-labs-title">{ru?"Исследования открыты проверке.":"Inside the intelligence."}</h2><p className="genesis-research-note">{ru?"Архив Q-002: ранее опубликованные экспериментальные результаты, источники, издержки и ограничения. Не новый бэктест и не доходность капитала.":"Q-002 archive: previously reported experimental results, sources, costs and limitations. Not a new backtest or capital return."}</p>
 <div className="genesis-research-desk"><div className="genesis-research-panel"><button type="button" className="genesis-button" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?(ru?"Закрыть архив":"Close archive"):(ru?"Изучить Q-002":"Inspect Q-002")}</button>
 {open&&<Suspense fallback={<p role="status">{ru?"Открываем архив…":"Opening archive…"}</p>}><Archive ru={ru}/></Suspense>}
 <a className="genesis-link" href={localizedPublicHref("/academy/evidence",locale)}>{ru?"Методология":"Methodology"}<ArrowUpRight size={15}/></a></div></div></div></section>;
}
