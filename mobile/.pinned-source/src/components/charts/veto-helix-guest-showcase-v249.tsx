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
import {HelixGuestV3Details} from "./veto-helix-guest-v3-details";

// One explicitly hypothetical market case, shared by every stage. No live data.
const stories={
 en:[
  {id:"observe",label:"Observe",title:"A breakout is not yet an opportunity.",description:"In this example BTC is approaching a range boundary. Volatility is rising, while liquidity confirmation is missing.",result:"Market context: uncertain breakout"},
  {id:"research",label:"Research",title:"Form a falsifiable hypothesis.",description:"A continuation strategy would require a confirmed break, sufficient liquidity and a positive expected return after costs.",result:"Candidate: breakout continuation"},
  {id:"challenge",label:"Challenge",title:"Look for reasons not to trade.",description:"A failed breakout is plausible. Fees, slippage and uncertain liquidity may eliminate the expected advantage.",result:"Trading edge not established"},
  {id:"decide",label:"Decide",title:"WAIT is a decision, not an error.",description:"The example does not establish an advantage. The system should wait for new evidence rather than force a signal.",result:"WAIT"},
  {id:"control",label:"Protect",title:"Protect capital before execution.",description:"Even a valid hypothesis must pass independent account, strategy and risk checks. In this case no position is opened.",result:"NO NEW POSITION"},
  {id:"remember",label:"Remember",title:"Turn decisions into research evidence.",description:"Record the hypothesis, missing evidence, reasons to wait and the next observation needed. A rejected idea is useful information.",result:"Research record · awaiting evidence"},
 ],
 ru:[
  {id:"observe",label:"Наблюдение",title:"Пробой — ещё не торговая возможность.",description:"В условном примере BTC приближается к границе диапазона. Волатильность растёт, подтверждения ликвидности нет.",result:"Контекст: неопределённый пробой"},
  {id:"research",label:"Исследование",title:"Формируем проверяемую гипотезу.",description:"Стратегия продолжения движения требует подтверждения пробоя, ликвидности и положительного ожидания после расходов.",result:"Гипотеза: продолжение пробоя"},
  {id:"challenge",label:"Проверка",title:"Ищем причины не торговать.",description:"Возможен ложный пробой. Комиссии, проскальзывание и неопределённая ликвидность могут устранить преимущество.",result:"Преимущество не подтверждено"},
  {id:"decide",label:"Решение",title:"WAIT — решение, а не ошибка.",description:"В этом примере преимущество не доказано. Вместо принудительного сигнала следует дождаться новых доказательств.",result:"WAIT"},
  {id:"control",label:"Защита",title:"Капитал защищается до исполнения.",description:"Даже обоснованная гипотеза требует независимой проверки счёта, стратегии и риска. Здесь новая позиция не открывается.",result:"НОВАЯ ПОЗИЦИЯ НЕ ОТКРЫВАЕТСЯ"},
  {id:"remember",label:"Память",title:"Решения становятся материалом исследования.",description:"Фиксируем гипотезу, недостающие доказательства, причины ожидания и следующее необходимое наблюдение. Отказ от идеи тоже полезен.",result:"Запись исследования · ожидаем данные"},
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
 return <div className="vh249" data-helix-guest-v249 data-helix-guest-v3 data-active-stage={current.id}>
  <section className="vh249-hero" aria-labelledby="vh249-title">
   <div className="vh249-hero-copy">
    <span className="vh249-eyebrow">VETO / PRIVATE TRADING INTELLIGENCE</span>
    <span className="vh249-edition">HELIX PRIVATE</span>
    <h1 id="vh249-title">{ru?<>За пределами<br/>сигналов</>:<>Beyond<br/>signals</>}<span className="vh249-period">.</span></h1>
    <p>{ru?"Адаптивный количественный интеллект: исследование рынка, проверка торговых гипотез и защита капитала до исполнения.":"Adaptive quantitative intelligence: research the market, challenge trading hypotheses and protect capital before execution."}</p>
    <div className="vh249-hero-actions">
     <a className="vh249-cta" href="#vh249-process">{ru?"Попробовать сценарий":"Explore the demo"} <ArrowUpRight size={17} aria-hidden="true"/></a>
     <a className="vh249-outline" href="#vh3-research">{ru?"Исследования и доказательства":"Research & evidence"} <ArrowRight size={17} aria-hidden="true"/></a>
    </div>
    <p className="vh3-hero-notice">{ru?"Исследовательский продукт · торговое преимущество ещё не подтверждено":"Research-stage product · trading edge not yet established"}</p>
    <div className="vh249-hero-price"><span>{ru?"Частный доступ":"Private membership"}</span><strong>{"$"}{monthlyUsd}<small> / {ru?"месяц":"month"}</small></strong><a className="vh3-hero-membership" href="#vh249-access">{ru?"Условия доступа":"Access details"} <ArrowRight size={14} aria-hidden="true"/></a></div>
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

  <nav className="vh3-section-nav" aria-label={ru?"Разделы презентации HELIX":"HELIX experience sections"} data-helix-guest-navigation>
   {[
    ["#vh249-process",ru?"Демонстрация":"Experience"],
    ["#vh3-adaptive",ru?"Архитектура":"Architecture"],
    ["#vh3-tools",ru?"Инструменты":"Workspace"],
    ["#vh3-research",ru?"Исследования":"Research"],
    ["#vh249-access",ru?"Подписка":"Membership"],
   ].map(([href,label])=><a key={href} href={href}>{label}</a>)}
  </nav>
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
    <p>{ru?"Пройдите шесть этапов на одном условном сценарии BTC/USDT. Это модель целевого процесса, не текущая аналитика и не сигнал.":"Explore six stages of one hypothetical BTC/USDT case. This is a target workflow illustration, not current analysis or a signal."}</p>
    <p data-helix-target-lifecycle>{ru?"Модель цикла HELIX: доступность этапов зависит от подтверждённых возможностей системы.":"HELIX lifecycle model: stage availability depends on verified system capabilities."}</p>
   </div>
   <div className="vh3-case" data-helix-demo-case><span>BTC / USDT</span><span>{ru?"Условный сценарий · без рыночных данных":"Illustrative case · no market data"}</span></div>
   <div className="vh249-chapters" role="group" aria-label={ru?"Этапы решения":"Decision stages"}>
    {storiesForLocale.map((item,i)=><button key={item.id} type="button" className="vh249-chapter"
      aria-pressed={i===stage} onClick={()=>setStage(i)}>
      <small>0{i+1}</small><strong>{item.label}</strong><span aria-hidden="true"/>
    </button>)}
   </div>
   <div className="vh249-theatre" data-scene={current.id}>
    <div className="vh249-theatre-text">
     <div className="vh3-stage-copy" aria-live="polite" aria-atomic="true">
     <span className="vh249-eyebrow">{ru?"ЭТАП":"STAGE"} 0{stage+1} / 06</span>
     <h3>{current.title}</h3>
     <p>{current.description}</p>
     <div className="vh3-output" data-helix-demo-result><small>{ru?"Результат этапа":"Stage output"}</small><strong>{current.result}</strong></div>
     </div>
     <div className="vh3-stage-actions"><button type="button" className="vh249-outline" disabled={stage===0} onClick={()=>setStage(x=>Math.max(0,x-1))}>{ru?"Назад":"Back"}</button><button type="button" className="vh249-cta" onClick={()=>setStage(x=>(x+1)%storiesForLocale.length)}>{stage===storiesForLocale.length-1?(ru?"Начать заново":"Restart"):(ru?"Следующий этап":"Next stage")} <ArrowRight size={16} aria-hidden="true"/></button></div>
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

  <HelixGuestV3Details ru={ru}/>
  <section id="vh249-access" className="vh249-access" aria-labelledby="vh249-access-title">
   <div>
    <span className="vh249-eyebrow">08 / PRIVATE ACCESS</span>
    <h2 id="vh249-access-title">{ru?"HELIX Private.":"HELIX Private."}<br/><span>{ru?"Для решений с контролем.":"Built for controlled decisions."}</span></h2>
    <p>{ru?"Изучите условия членства. HELIX находится на исследовательском этапе; подтверждённое преимущество и готовность Live не заявлены. Подписка не разрешает реальные ордера.":"Explore membership terms. HELIX is in research; verified edge and Live readiness are not claimed. Membership does not authorize real orders."}</p>
   </div>
   <aside className="vh249-offer" aria-label={ru?"Условия подписки":"Membership details"}>
    <span>{ru?"Подписка HELIX Private":"HELIX Private membership"}</span>
    <strong>{"$"}{monthlyUsd}<small> / {ru?"месяц":"month"}</small></strong>
    <a href="/billing?plan=HELIX">{ru?"Условия подписки":"Membership details"} <ArrowUpRight size={17} aria-hidden="true"/></a>
    <ul className="vh3-membership-list">{(ru?["Торговый центр","Исследовательские инструменты","Risk Mandate и портфель","Журнал решений и исполнений"]:["Private Command Center","Research tools","Risk Mandate & portfolio","Decision & execution records"]).map(item=><li key={item}>{item}</li>)}</ul>
    <small><LockKeyhole size={12} aria-hidden="true"/>{signedIn?(ru?"Подтверждение доступа для аккаунта отсутствует":"Access not confirmed for this account"):(ru?"Для подключения потребуется вход":"Sign in to join")}</small>
   </aside>
  </section>
 </div>;
}
