/** Guest-only product education. No private data, fabricated results or trading actions. */
import {Link} from "@tanstack/react-router";
import {ArrowUpRight,BrainCircuit,Shield,Wallet,BookOpen,BarChart3,FlaskConical,Check} from "lucide-react";
import {HelixDecisionGraphic} from "./veto-helix-guest-decision-v250";

const modules=[
 {name:"Strategy Intelligence",icon:BrainCircuit,en:"Strategy releases, market regimes and research evidence.",ru:"Версии стратегий, режимы рынка и доказательства.",state:"research",exampleEn:"Market regime → candidate strategy → supporting and opposing evidence → independent release check.",exampleRu:"Режим → гипотеза → подтверждающие и противоположные аргументы → проверка допуска."},
 {name:"Risk Mandate",icon:Shield,en:"Account-specific risk limits and protective controls.",ru:"Лимиты конкретного счёта и защитные инструменты.",state:"review",exampleEn:"Capital allocation → position limit → daily loss limit → authorization boundary.",exampleRu:"Распределение капитала → лимит позиции → дневной лимит потерь → проверка допуска."},
 {name:"Paper Observatory",icon:FlaskConical,en:"Virtual capital and owner-scoped experiment records.",ru:"Виртуальный капитал и записи экспериментов владельца.",state:"review",exampleEn:"Experiment → virtual capital → modeled decisions and fills → cost assumptions.",exampleRu:"Эксперимент → виртуальный капитал → модель решений и сделок → допущения расходов."},
 {name:"Portfolio",icon:Wallet,en:"Exchange-scoped position evidence; unknown aggregates remain unknown.",ru:"Биржевые данные по позициям; неизвестные агрегаты не заменяются нулями.",state:"review",exampleEn:"Select account → select instrument → verify exchange snapshot → review positions and orders.",exampleRu:"Выбор счёта → выбор инструмента → проверка снимка биржи → позиции и ордера."},
 {name:"Decision Ledger",icon:BookOpen,en:"Research decisions, reasons, and execution records.",ru:"Исследовательские решения, причины и записи исполнения.",state:"review",exampleEn:"Hypothesis → counterevidence → decision → outcome and next observation.",exampleRu:"Гипотеза → контраргументы → решение → результат и следующее наблюдение."},
 {name:"Performance",icon:BarChart3,en:"Separate historical, paper and live results; net returns require reconciliation.",ru:"Раздельные исторические, Paper и Live результаты; чистая доходность требует сверки.",state:"research",exampleEn:"Separate evidence sources → reconcile fills, fees and funding → report verified results only.",exampleRu:"Раздельные источники → сверка исполнений, комиссий и funding → только подтверждённые результаты."},
] as const;

export function HelixGuestV3Details({ru}:{ru:boolean}){
 const regimes=ru?["Тренд","Диапазон","Высокая волатильность"]:["Trend","Range","High volatility"];
 const outcomes=ru?[["EXECUTE","Только при подтверждённом допуске"],["WAIT","Нет доказанного преимущества"],["REJECT","Риск или контраргументы"]]:[["EXECUTE","Only if independently authorized"],["WAIT","No established edge"],["REJECT","Risk or counterevidence"]];
 const evidence=ru?[["Методология","Данные, комиссии, funding, проскальзывание"],["Исторические исследования","Гипотезы и воспроизводимость"],["Forward / Paper","Наблюдения вне исходной выборки"],["Отклонённые гипотезы","Почему идея не выдержала проверку"]]:[["Methodology","Data, fees, funding and slippage"],["Historical research","Hypotheses and reproducibility"],["Forward / Paper","Out-of-sample observations"],["Rejected hypotheses","Why an idea failed its tests"]];
 const comparison=ru?[["Фиксированные правила","Адаптация к режиму"],["Сигнал","Проверяемая гипотеза"],["Вход в сделку","Право отказаться"],["История ордеров","Аргументы и история решений"]]:[["Fixed rules","Regime adaptation"],["Signal","Testable hypothesis"],["Trade entry","Option to abstain"],["Order history","Decision evidence"]];
 return <>
  <section className="vh3-section" id="vh3-adaptive" aria-labelledby="vh3-adaptive-title">
   <div className="vh249-section-title"><span className="vh249-eyebrow">04 / ADAPTIVE INTELLIGENCE</span><h2 id="vh3-adaptive-title">{ru?"Рынок меняется. Подход тоже.":"Markets change. So should the approach."}</h2><p>{ru?"Целевая архитектура HELIX Logic. Выбор алгоритма зависит от режима рынка и проверки преимущества после расходов.":"Target HELIX Logic architecture. Strategy selection depends on market regime and evidence of edge after costs."}</p></div>
   <div className="vh3-architecture" data-helix-target-architecture aria-label={ru?"Иллюстрация целевой архитектуры HELIX":"Illustration of target HELIX architecture"}>
    <div className="vh3-branches">{regimes.map(item=><div key={item}>{item}</div>)}</div>
    <span className="vh3-flow-line" aria-hidden="true"/>
    <div className="vh3-core"><BrainCircuit size={22} aria-hidden="true"/><strong>HELIX Intelligence</strong><small>{ru?"Выбор гипотезы":"Hypothesis selection"}</small></div>
    <span className="vh3-flow-line" aria-hidden="true"/><div className="vh3-gate">Challenge + Risk</div><span className="vh3-flow-line" aria-hidden="true"/>
    <div className="vh3-branches">{outcomes.map(([name,detail])=><div key={name}><strong>{name}</strong><small>{detail}</small></div>)}</div>
   </div>
   <p className="vh3-note">{ru?"Режим и волатильность — разные характеристики рынка; схема упрощает процесс выбора стратегии. Ни одна ветвь не является торговым сигналом.":"Regime and volatility are different market characteristics; the diagram simplifies strategy selection. No branch represents a trading signal."}</p>
   <details className="vh3-execution"><summary>{ru?"Как работает отдельный контур исполнения":"How the separate execution pathway works"}</summary><HelixDecisionGraphic stage="execute" ru={ru}/></details>
  </section>
  <section className="vh3-section" id="vh3-tools" aria-labelledby="vh3-tools-title">
   <div className="vh249-section-title"><span className="vh249-eyebrow">05 / PRIVATE WORKSPACE</span><h2 id="vh3-tools-title">{ru?"Внутри HELIX.":"Inside HELIX."}</h2><p>{ru?"Назначение модулей, не подтверждение их готовности. Реальные рабочие интерфейсы проходят приёмку.":"Module purposes, not readiness claims. The real workspace is undergoing acceptance."}</p></div>
   <div className="vh3-modules" data-helix-guest-tools>{modules.map(({name,icon:Icon,en,ru:description,state,exampleEn,exampleRu})=><article key={name}><Icon size={22} aria-hidden="true"/><h3>{name}</h3><p>{ru?description:en}</p><details className="vh3-module-example"><summary>{ru?"Пример процесса":"Workflow preview"}</summary><p>{ru?exampleRu:exampleEn}</p><small>{ru?"Схема, не данные счёта":"Illustration, not account data"}</small></details><small>{state==="research"?(ru?"Исследовательский контур":"Research scope"):(ru?"На технической приёмке":"Acceptance pending")}</small></article>)}</div>
   <div className="vh3-public-links"><Link className="vh249-outline" to="/helix-private" search={{view:"markets",mode:"live"}}>{ru?"Открыть публичные рынки":"Explore public markets"} <ArrowUpRight size={16} aria-hidden="true"/></Link><a className="vh249-outline" href="#vh3-research">{ru?"Изучить доказательства":"Explore evidence"} <ArrowUpRight size={16} aria-hidden="true"/></a></div>
  </section>
  <section className="vh3-section" id="vh3-research" aria-labelledby="vh3-research-title">
   <div className="vh249-section-title"><span className="vh249-eyebrow">06 / RESEARCH & EVIDENCE</span><h2 id="vh3-research-title">{ru?"Доказательства важнее обещаний.":"Evidence before promises."}</h2><p>{ru?"Подтверждённое торговое преимущество пока не заявлено. Публичный архив и методология должны показывать как успешные, так и отклонённые гипотезы.":"Verified trading edge is not claimed. The public archive and methodology should explain both supported and rejected hypotheses."}</p></div>
   <div className="vh3-evidence">{evidence.map(([name,description])=><article key={name}><BookOpen size={18} aria-hidden="true"/><div><h3>{name}</h3><p>{description}</p></div></article>)}</div>
   <p className="vh3-note">{ru?"Категории планируемой исследовательской прозрачности; опубликованные материалы доступны в отдельном разделе.":"Planned research transparency categories; published material is in the separate research experience."}</p>
   <Link className="vh249-cta" to="/helix-private" search={{view:"explore",mode:"live"}}>{ru?"Посмотреть опубликованные материалы":"See published research"} <ArrowUpRight size={16} aria-hidden="true"/></Link>
  </section>
  <section className="vh3-section" aria-labelledby="vh3-difference-title">
   <div className="vh249-section-title"><span className="vh249-eyebrow">07 / DESIGN PHILOSOPHY</span><h2 id="vh3-difference-title">{ru?"Не просто сигнал.":"More than a signal."}</h2><p>{ru?"Сравнение подходов, не утверждение превосходства над конкурентами.":"A comparison of approaches, not a claim of superiority over competitors."}</p></div>
   <div className="vh3-comparison"><div><strong>{ru?"Фиксированный подход":"Fixed-rule approach"}</strong><strong>{ru?"Целевой HELIX":"Target HELIX"}</strong></div>{comparison.map(([before,after])=><div key={before}><span>{before}</span><span><Check size={15} aria-hidden="true"/>{after}</span></div>)}</div>
  </section>
 </>;
}
