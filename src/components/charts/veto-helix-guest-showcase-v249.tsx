/**
 * HELIX V249 guest presentation. No auth, risk, billing or order mutations.
 * Visual decision sequences are illustrative, not live market observations.
 */
import {useState} from "react";
import {Link} from "@tanstack/react-router";
import {ArrowRight, ArrowUpRight, Compass, Activity, Shield, Wallet, LockKeyhole} from "lucide-react";
import {HELIX_MEMBERSHIP_PROPOSAL} from "@/domain/veto-helix-catalog";
import {VetoHelixMeshArt,VetoHelixLayerArt} from "./veto-helix-visual-art-v246";
import {HelixDecisionGraphic} from "./veto-helix-guest-decision-v250";
import "./veto-helix-guest-showcase-v249.css";

const stories={
 en:[
  {id:"observe",label:"Observe",title:"Understand the market before the trade.",description:"Market context, instrument, venue, regime and source evidence come before a trading hypothesis.",a:"MARKET",b:"CONTEXT",c:"OBSERVE"},
  {id:"research",label:"Research",title:"Make the hypothesis testable.",description:"Combine research and market structure. A signal is something to verify, never a promise of return.",a:"CONTEXT",b:"HYPOTHESIS",c:"RESEARCH"},
  {id:"challenge",label:"Challenge",title:"Test the argument against itself.",description:"Question alternative scenarios and invalidation conditions before a decision is made.",a:"IDEA",b:"CHALLENGE",c:"DECISION"},
  {id:"control",label:"Control",title:"Risk rules come before execution.",description:"Risk Mandate checks account-specific limits. WAIT is an intentional and valid outcome.",a:"DECISION",b:"RISK MANDATE",c:"WAIT / REVIEW"},
  {id:"execute",label:"Execute",title:"One place for connected execution.",description:"Authorized strategies work with connected accounts, positions and orders under independent exchange and risk checks.",a:"APPROVED",b:"EXCHANGE",c:"EXECUTION"},
 ],
 ru:[
  {id:"observe",label:"Наблюдение",title:"Сначала рынок. Потом сделка.",description:"Рыночный контекст, инструмент, биржа, режим и источники данных предшествуют торговой гипотезе.",a:"РЫНОК",b:"КОНТЕКСТ",c:"НАБЛЮДЕНИЕ"},
  {id:"research",label:"Исследование",title:"Гипотеза, которую можно проверить.",description:"Исследования и рыночная структура объединяются. Сигнал требует проверки, а не обещает доходность.",a:"КОНТЕКСТ",b:"ГИПОТЕЗА",c:"АНАЛИЗ"},
  {id:"challenge",label:"Проверка",title:"Проверка аргументов против сделки.",description:"Альтернативные сценарии и условия отмены идеи учитываются до решения.",a:"ГИПОТЕЗА",b:"ПРОВЕРКА",c:"РЕШЕНИЕ"},
  {id:"control",label:"Контроль",title:"Риск определяется до исполнения.",description:"Risk Mandate проверяет лимиты счёта. WAIT — полноценное решение системы.",a:"РЕШЕНИЕ",b:"RISK MANDATE",c:"WAIT / ПРОВЕРКА"},
  {id:"execute",label:"Исполнение",title:"Связь решения с биржевым счётом.",description:"Разрешённые стратегии и подключённые счета, позиции и ордера — с независимой проверкой права исполнения.",a:"РАЗРЕШЕНО",b:"БИРЖА",c:"ИСПОЛНЕНИЕ"},
 ]
} as const;

export function HelixGuestShowcase({ru,signedIn}:{ru:boolean;signedIn:boolean}){
 const [stage,setStage]=useState(0);
 const [layerStep,setLayerStep]=useState(0);
 const layers=ru?[
  {label:"Рынок",detail:"Источники, режимы и рыночный контекст"},
  {label:"Интеллект",detail:"Гипотезы, аргументы и опровержения"},
  {label:"Risk Mandate",detail:"Лимиты и подтверждение допуска"},
  {label:"Исполнение",detail:"Подключённые биржи и рабочие операции"},
 ]:[
  {label:"Market",detail:"Sources, regimes and market context"},
  {label:"Intelligence",detail:"Hypotheses, evidence and challenge"},
  {label:"Risk Mandate",detail:"Limits and permission checks"},
  {label:"Execution",detail:"Connected exchanges and operations"},
 ];
 const storiesForLocale=ru?stories.ru:stories.en;
 const current=storiesForLocale[stage]??storiesForLocale[0];
 const activeLayer=layers[layerStep] ?? {label:"HELIX",detail:""};
 const monthlyUsd=HELIX_MEMBERSHIP_PROPOSAL.monthlyUsd;
 return <div className="vh249" data-helix-guest-v249 data-active-stage={current.id}>
  <section className="vh249-hero" aria-labelledby="vh249-title">
   <div className="vh249-hero-copy">
    <span className="vh249-eyebrow">VETO / PRIVATE TRADING INTELLIGENCE</span>
    <span className="vh249-edition">HELIX PRIVATE</span>
    <h1 id="vh249-title">{ru?<>Интеллект до<br/>исполнения</>:<>Intelligence<br/>before execution</>}<span className="vh249-period">.</span></h1>
    <p>{ru?"Рыночный контекст. Проверка гипотез. Дисциплина риска. Работа через подключённые биржи — в едином интеллектуальном контуре.":"Market context, challenged hypotheses, disciplined risk and connected exchange execution — one intelligence system."}</p>
    <div className="vh249-hero-actions">
     <a className="vh249-cta" href="#vh249-process">{ru?"Как работает HELIX":"How HELIX works"} <ArrowUpRight size={17} aria-hidden="true"/></a>
     <a className="vh249-outline" href="#vh249-access">{ru?"Условия доступа":"Private access"} <ArrowRight size={17} aria-hidden="true"/></a>
    </div>
    <div className="vh249-hero-price"><span>{ru?"Частный доступ":"Private membership"}</span><strong>{"$"}{monthlyUsd}<small> / {ru?"месяц":"month"}</small></strong></div>
   </div>
   <div className="vh249-hero-visual" aria-label={ru?"Абстрактная геометрическая иллюстрация HELIX; не рыночные данные":"Abstract HELIX geometry; not market data"}>
    <div className="vh249-orbit" aria-hidden="true"/>
    <VetoHelixMeshArt/>
    <div className="vh250-hero-flow" data-helix-hero-signal="market-decision-risk" aria-hidden="true">
      <span className="vh251-flow-market">MARKET</span>
      <i className="vh251-flow-link vh251-flow-link-first"/>
      <span className="vh251-flow-decision">DECISION</span>
      <i className="vh251-flow-link vh251-flow-link-second"/>
      <span className="vh251-flow-risk">RISK</span>
    </div>
   </div>
   <span className="vh249-index" aria-hidden="true">01 / PRIVATE INTELLIGENCE</span>
  </section>

  <div className="vh249-capabilities">
   <p>{ru?"От наблюдения за рынком до дисциплинированного исполнения.":"From market observation to disciplined execution."}</p>
   <div role="list">
    <span role="listitem"><Compass size={16} aria-hidden="true"/>{ru?"Рынки":"Markets"}</span>
    <span role="listitem"><Activity size={16} aria-hidden="true"/>{ru?"Интеллект решений":"Intelligence"}</span>
    <span role="listitem"><Shield size={16} aria-hidden="true"/>Risk Mandate</span>
    <span role="listitem"><Wallet size={16} aria-hidden="true"/>{ru?"Биржи":"Exchanges"}</span>
   </div>
  </div>

  <section className="vh249-process" id="vh249-process" aria-labelledby="vh249-process-title">
   <div className="vh249-section-title">
    <span className="vh249-eyebrow">02 / DECISION INTELLIGENCE</span>
    <h2 id="vh249-process-title">{ru?"Решение — это процесс.":"A decision is a process."}</h2>
    <p>{ru?"Пять интерактивных сцен иллюстрируют подход к решению. Они не показывают текущую активность бота.":"Five interactive scenes illustrate the decision approach. They do not show current bot activity."}</p>
    <p data-helix-target-lifecycle>{ru?"Целевой цикл: наблюдать → исследовать → проверять → решать → защищать → сохранять опыт. Фактическая доступность этапов зависит от подтверждённых возможностей системы.":"Target lifecycle: Observe → Research → Challenge → Decide → Protect → Remember. Actual stage availability depends on verified system capabilities."}</p>
   </div>
   <div className="vh249-chapters" role="group" aria-label={ru?"Этапы решения":"Decision stages"}>
    {storiesForLocale.map((item,i)=><button key={item.id} type="button" className="vh249-chapter"
      aria-pressed={i===stage} onClick={()=>setStage(i)}>
      <small>0{i+1}</small><strong>{item.label}</strong><span aria-hidden="true"/>
    </button>)}
   </div>
   <div className="vh249-theatre" data-scene={current.id}>
    <div className="vh249-theatre-text" aria-live="polite">
     <span className="vh249-eyebrow">{ru?"ЭТАП":"STAGE"} 0{stage+1} / 05</span>
     <h3>{current.title}</h3>
     <p>{current.description}</p>
     <button type="button" className="vh249-next" onClick={()=>setStage(x=>(x+1)%storiesForLocale.length)}>
      {ru?"Следующий этап":"Next stage"} <ArrowRight size={17} aria-hidden="true"/>
     </button>
    </div>
    <div className="vh249-theatre-stage">
     <HelixDecisionGraphic stage={current.id} ru={ru}/>
    </div>
   </div>
  </section>

  <section className="vh249-inside" aria-labelledby="vh249-inside-title">
   <div className="vh249-inside-art" data-layer-active={layerStep}>
     <VetoHelixLayerArt/>
     <div className="vh250-layer-index" role="group" aria-label={ru?"Слои системы HELIX":"HELIX system layers"}>
      {layers.map((item,i)=><button key={item.label} type="button" aria-pressed={layerStep===i}
        onClick={()=>setLayerStep(i)}><span>0{i+1}</span><strong>{item.label}</strong></button>)}
     </div>
     <div className="vh250-layer-caption" aria-live="polite" key={layerStep}>
      <strong>{activeLayer.label}</strong><span>{activeLayer.detail}</span>
     </div>
     <small>HELIX / PRIVATE COMMAND</small>
    </div>
   <div className="vh249-inside-info">
    <span className="vh249-eyebrow">03 / INSIDE HELIX</span>
    <h2 id="vh249-inside-title">{ru?"Интеллект, контроль, действие.":"Intelligence. Control. Action."}</h2>
    <p>{ru?"HELIX связывает исследование рынков, решения, Risk Mandate и биржевые операции. Доступ и право отправлять реальные ордера проверяются отдельно.":"HELIX connects market research, decisions, Risk Mandate and exchange operations. Membership and real-order permissions are separately verified."}</p>
    <div className="vh249-inside-links">
     <Link to="/helix-private" search={{view:"explore",mode:"live"}}>{ru?"Исследовательский контур":"Research experience"} <ArrowUpRight size={16} aria-hidden="true"/></Link>
     <Link to="/helix-private" search={{view:"markets",mode:"live"}}>{ru?"Посмотреть рынки":"Explore markets"} <ArrowUpRight size={16} aria-hidden="true"/></Link>
    </div>
   </div>
  </section>

  <section id="vh249-access" className="vh249-access" aria-labelledby="vh249-access-title">
   <div>
    <span className="vh249-eyebrow">04 / PRIVATE ACCESS</span>
    <h2 id="vh249-access-title">{ru?"HELIX Private.":"HELIX Private."}<br/><span>{ru?"Для решений с контролем.":"Built for controlled decisions."}</span></h2>
    <p>{ru?"Получите доступ к HELIX. Подписка не отменяет обязательную проверку биржи, счёта и риск-лимитов.":"Access HELIX Private. Membership does not bypass account, exchange or risk checks."}</p>
   </div>
   <aside className="vh249-offer" aria-label={ru?"Условия подписки":"Membership details"}>
    <span>{ru?"Подписка HELIX Private":"HELIX Private membership"}</span>
    <strong>{"$"}{monthlyUsd}<small> / {ru?"месяц":"month"}</small></strong>
    <a href="/billing?plan=HELIX">{ru?"Условия подписки":"Membership details"} <ArrowUpRight size={17} aria-hidden="true"/></a>
    <small><LockKeyhole size={12} aria-hidden="true"/>{signedIn?(ru?"Подтверждение доступа для аккаунта отсутствует":"Access not confirmed for this account"):(ru?"Для подключения потребуется вход":"Sign in to join")}</small>
   </aside>
  </section>
 </div>;
}
