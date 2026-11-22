/**
 * HELIX Decision Theatre — native, isolated React story.
 *
 * No embedded legacy presentation; no account calls, real market data or trade effects.
 * Five discrete semantic states; shock blocks Act; original HELIX mark.
 */
import { useState } from "react";
import { ArrowUpRight, Check, LockKeyhole, ShieldCheck } from "lucide-react";
import { VetoHelixOriginalMark } from "./veto-helix-original-mark";
import "./veto-helix-decision-theatre.css";

type Step = 0 | 1 | 2 | 3 | 4;
type Scenario = "normal" | "shock";
type Language = "en" | "ru";
type StageText = { label: string; title: string; description: string; primary: string; secondary: string };
const steps: Record<Language, StageText[]> = {
  en: [
    { label: "Observe", title: "First, verify the evidence.", description: "Market structure, volume and context enter a common, source-aware view. Unverified input does not become a signal.", primary: "MARKET INPUTS", secondary: "SOURCE INTEGRITY" },
    { label: "Reason", title: "Challenge every hypothesis.", description: "HELIX considers a primary thesis, an alternative and the conditions that would invalidate either case.", primary: "THESIS A / PRIMARY", secondary: "THESIS B / ALTERNATIVE" },
    { label: "Protect", title: "Risk has the final word.", description: "The Risk Firewall checks the mandate before any decision can travel further. A valid outcome is to wait.", primary: "RISK FIREWALL", secondary: "MANDATE CHECK" },
    { label: "Act", title: "Only an approved route proceeds.", description: "A passed example can enter Paper simulation. A veto closes the route. No real order is placed here.", primary: "PERMISSION GATE", secondary: "PAPER SIMULATION" },
    { label: "Remember", title: "Every decision leaves evidence.", description: "The input, competing thesis, risk verdict and resulting action form a traceable decision record.", primary: "DECISION RECORD", secondary: "EVIDENCE LINKED" },
  ],
  ru: [
    { label: "Наблюдение", title: "Сначала — проверка данных.", description: "Структура рынка, объём и контекст собираются в единую картину с проверкой источников. Сырые данные не становятся сигналом.", primary: "РЫНОЧНЫЕ ДАННЫЕ", secondary: "ПРОВЕРКА ИСТОЧНИКОВ" },
    { label: "Анализ", title: "Каждая гипотеза проходит проверку.", description: "HELIX сопоставляет основную версию, альтернативный сценарий и условия, при которых гипотеза теряет силу.", primary: "ГИПОТЕЗА A / ОСНОВНАЯ", secondary: "ГИПОТЕЗА B / АЛЬТЕРНАТИВА" },
    { label: "Защита", title: "Последнее слово — за риском.", description: "Risk Firewall проверяет ограничения до разрешения действия. Отказ и ожидание — полноценные результаты анализа.", primary: "RISK FIREWALL", secondary: "ПРОВЕРКА ЛИМИТОВ" },
    { label: "Действие", title: "Дальше проходит только разрешённый путь.", description: "При успешной проверке открывается маршрут Paper-симуляции. При запрете путь закрыт. Реальных ордеров здесь нет.", primary: "КОНТРОЛЬ ДОПУСКА", secondary: "PAPER-СИМУЛЯЦИЯ" },
    { label: "Память", title: "У каждого решения остаются доказательства.", description: "Источники, гипотезы, вердикт риска и исход связываются в проверяемую запись решения.", primary: "ЖУРНАЛ РЕШЕНИЙ", secondary: "ДОКАЗАТЕЛЬСТВА" },
  ],
};
const phases = ["observe", "reason", "protect", "act", "remember"] as const;
const miniTags: Record<Language, string[]> = {
  en: ["SOURCES", "HYPOTHESES", "RISK", "PAPER", "MEMORY"],
  ru: ["ИСТОЧНИКИ", "ГИПОТЕЗЫ", "РИСК", "PAPER", "ПАМЯТЬ"],
};

function Spark({x,y,accent="cyan"}: {x:number;y:number;accent?:"cyan"|"white"|"rose"|"green"}) {
  return <g transform={'translate('+x+' '+y+')'} className={"hds-spark hds-spark-"+accent} aria-hidden="true">
    <circle r="3.5" fill="currentColor"/>
    <circle r="11" fill="none" stroke="currentColor" strokeOpacity=".34"/>
  </g>;
}

function TheatreArtwork({ step, blocked, ru }:{step:Step;blocked:boolean;ru:boolean}) {
  const outputColor = blocked ? "#c57887" : "#80d3b6";
  return <div className={"hds-artwork hds-artwork-"+phases[step]} data-risk={blocked ? "veto" : "pass"}>
    <svg className="hds-map" viewBox="0 0 1080 452" preserveAspectRatio="xMidYMid meet" role="img"
      aria-label={ru ? "Схема: рыночные данные поступают в HELIX, затем проверяются риском и сохраняются" : "Diagram: market input flows to HELIX, through risk control, into the decision record"}>
      <defs>
        <linearGradient id="hds-input-gradient" x1="0" y1="0" x2="1" y2="0">
          <stop stopColor="#4b8795" stopOpacity=".08"/><stop offset=".55" stopColor="#83cde0"/><stop offset="1" stopColor="#ddeef0"/>
        </linearGradient>
        <linearGradient id="hds-output-gradient" x1="0" x2="1" y1="0" y2="0">
          <stop stopColor="#d1e2ea"/><stop offset="1" stopColor={outputColor}/>
        </linearGradient>
        <radialGradient id="hds-halo"><stop stopColor="#8a3452" stopOpacity=".25"/><stop offset=".50" stopColor="#405765" stopOpacity=".08"/><stop offset="1" stopColor="#0a0d12" stopOpacity="0"/></radialGradient>
        <pattern id="hds-microgrid" width="36" height="36" patternUnits="userSpaceOnUse">
          <path d="M36 0H0V36" stroke="#9aa5b5" strokeOpacity=".055" fill="none"/>
        </pattern>
        <filter id="hds-glow"><feGaussianBlur stdDeviation="4"/></filter>
      </defs>
      <rect width="1080" height="452" fill="url(#hds-microgrid)"/>
      <ellipse cx="537" cy="226" rx="330" ry="200" fill="url(#hds-halo)"/>
      <path d="M46 225H1034" stroke="#a7b6c8" strokeOpacity=".055"/>
      <path d="M538 21V436" stroke="#a7b6c8" strokeOpacity=".055"/>
      <g className="hds-quiet-lines" fill="none" stroke="#b6c6d8" strokeOpacity=".12">
        <path d="M45 98H300M45 362H305M765 98H1035M770 360H1035"/>
        <path d="M230 226H375M702 226H858"/>
      </g>

      {/* OBSERVE: four real paths converge; labels describe categories, not invented live quotes. */}
      {step===0 && <g className="hds-phase hds-phase-observe">
        {([112,180,267,337] as const).map((y,i)=><g key={y}>
          <text x="66" y={y-11} className="hds-svg-eyebrow">{(ru?["ЦЕНА / СТРУКТУРА","ОБЪЁМ","ВОЛАТИЛЬНОСТЬ","КОНТЕКСТ"]:["PRICE / STRUCTURE","VOLUME","VOLATILITY","CONTEXT"])[i]}</text>
          <path d={'M70 '+y+'H286 Q328 '+y+' 367 225 H418'} className="hds-flow-main" stroke="url(#hds-input-gradient)" style={{animationDelay:(i*.22)+"s"}}/>
          <circle cx="286" cy={y} r="3.2" fill="#8cd4e2"/>
        </g>)}
        <path d="M652 225H819" className="hds-line-dim"/>
        <g transform="translate(837 209)"><rect width="181" height="38" rx="7" className="hds-svg-tag"/><text x="90" y="24" textAnchor="middle" className="hds-svg-tag-label">{ru?"ДАННЫЕ СОБРАНЫ":"INPUT VALIDATED"}</text></g>
        <Spark x={389} y={225}/>
      </g>}

      {/* REASON: explicit alternative paths, not a color-only mode. */}
      {step===1 && <g className="hds-phase hds-phase-reason">
        <path d="M70 225H430" className="hds-flow-main" stroke="url(#hds-input-gradient)"/>
        <path d="M658 225C735 225 755 135 840 129H1004" className="hds-flow-main" stroke="#a5d0da"/>
        <path d="M658 225C735 225 754 315 840 319H1004" className="hds-flow-secondary" stroke="#bd7b91"/>
        <g transform="translate(823 77)"><rect width="197" height="76" rx="9" className="hds-svg-card"/><text x="14" y="26" className="hds-svg-eyebrow">01 / {ru?"ОСНОВНАЯ":"PRIMARY"}</text><text x="14" y="51" className="hds-svg-strong">{ru?"Проверка условий":"Confirmation needed"}</text></g>
        <g transform="translate(823 289)"><rect width="197" height="76" rx="9" className="hds-svg-card hds-svg-card-alt"/><text x="14" y="26" className="hds-svg-eyebrow">02 / {ru?"АЛЬТЕРНАТИВА":"ALTERNATIVE"}</text><text x="14" y="51" className="hds-svg-strong">{ru?"Условие отмены":"Invalidation defined"}</text></g>
        <Spark x={767} y={159}/><Spark x={765} y={290} accent="rose"/>
      </g>}

      {/* PROTECT: a physical gate, clear blocked vs approved. */}
      {step===2 && <g className="hds-phase hds-phase-protect">
        <path d="M75 225H433" className="hds-flow-main" stroke="url(#hds-input-gradient)"/>
        <path d="M655 225H782" className="hds-flow-main" stroke="#b2c6ce"/>
        <rect x="791" y="121" width="16" height="214" rx="7" stroke={outputColor} strokeWidth="1" fill={outputColor} fillOpacity=".17"/>
        <path d="M807 225H1017" className={blocked?"hds-line-blocked":"hds-flow-main"} stroke={outputColor}/>
        {blocked ? <g><path d="M814 202L858 246M858 202L814 246" stroke="#d39a9b" strokeWidth="6" strokeLinecap="round"/><text x="867" y="195" className="hds-svg-veto">WAIT / NO TRADE</text><text x="867" y="222" className="hds-svg-eyebrow">{ru?"ЛИМИТ НЕ ПРОЙДЕН":"MANDATE FAILED"}</text></g>
        : <g><circle cx="835" cy="225" r="18" stroke="#8de0c5" fill="#0c251e"/><path d="m827 224 6 6 12-13" stroke="#9af1d0" strokeWidth="3.5" fill="none"/><text x="876" y="212" className="hds-svg-approved">PASS / ALLOWED</text><text x="876" y="235" className="hds-svg-eyebrow">{ru?"ПРОВЕРКА ПРОЙДЕНА":"MANDATE CHECKED"}</text></g>}
        <text x="782" y="98" className="hds-svg-eyebrow" textAnchor="middle">RISK FIREWALL</text>
        <Spark x={771} y={225} accent={blocked?"rose":"green"}/>
      </g>}

      {/* ACT: approval only permits a Paper example; shock contains no route to Paper. */}
      {step===3 && <g className="hds-phase hds-phase-act">
        <path d="M76 225H432" className="hds-line-dim"/>
        <path d="M656 225H785" className="hds-flow-main" stroke="#c3d5dd"/>
        <rect x="783" y="155" width="16" height="140" rx="7" fill={outputColor} fillOpacity=".20" stroke={outputColor} strokeOpacity=".60"/>
        {!blocked ? <>
          <path d="M801 225H995" className="hds-flow-main hds-approved-route" stroke="#9be5c5"/>
          <g transform="translate(837 151)"><rect width="181" height="146" rx="12" className="hds-svg-card hds-svg-card-green"/>
            <text x="19" y="34" className="hds-svg-eyebrow">01 / {ru?"РАЗРЕШЁННЫЙ ПУТЬ":"APPROVED PATH"}</text>
            <text x="19" y="79" className="hds-svg-hero">PAPER</text><text x="19" y="103" className="hds-svg-strong">{ru?"Симуляция":"Simulation"}</text>
            <text x="19" y="125" className="hds-svg-eyebrow">{ru?"НЕ РЕАЛЬНЫЙ ОРДЕР":"NOT A LIVE ORDER"}</text>
          </g>
        </> : <>
          <path d="M802 225H840" className="hds-line-blocked" stroke="#b66e7c"/>
          <g transform="translate(848 160)"><rect width="170" height="135" rx="12" className="hds-svg-card hds-svg-card-veto"/><text x="19" y="35" className="hds-svg-eyebrow">{ru?"ПУТЬ ЗАКРЫТ":"ROUTE CLOSED"}</text><text x="19" y="83" className="hds-svg-hero hds-svg-veto">WAIT</text><text x="19" y="111" className="hds-svg-strong">{ru?"Нет действия":"No action"}</text></g>
        </>}
        <Spark x={768} y={225} accent={blocked?"rose":"green"}/>
      </g>}

      {/* REMEMBER: trace explicitly contains four linked evidence nodes. */}
      {step===4 && <g className="hds-phase hds-phase-remember">
        <path d="M77 225H433" className="hds-line-dim"/>
        <path d="M655 225H755" className="hds-flow-main" stroke="#a3b7c1"/>
        <path d="M755 124V326" stroke="#91b3c1" strokeWidth="1.5"/>
        {([125,192,259,326] as const).map((y,i)=><g key={i}>
          <path d={'M755 '+y+'H842'} stroke="#9ac9d5" strokeWidth="1.4" className="hds-memory-route"/>
          <circle cx="755" cy={y} r="5" fill="#9fd1da"/>
          <g transform={'translate(841 '+(y-23)+')'}><rect width="188" height="48" rx="7" className="hds-svg-card"/><text x="12" y="18" className="hds-svg-eyebrow">{["01","02","03","04"][i]} / {(ru?["ИСТОЧНИК","ГИПОТЕЗА","РИСК","РЕЗУЛЬТАТ"]:["SOURCE","THESIS","RISK VERDICT","OUTCOME"])[i]}</text><text x="12" y="37" className="hds-svg-strong">{(ru?["Приложен","Сохранена",blocked?"WAIT":"PASS",blocked?"Не исполнено":"Paper-симуляция"]:["Linked","Stored",blocked?"WAIT":"PASS",blocked?"Not executed":"Paper simulation"])[i]}</text></g>
        </g>)}
      </g>}

      {/* fixed original identity occupies the real visual center, not a decorative ball */}
      <g className="hds-node-rim">
        <circle cx="539" cy="225" r="99" fill="#0c0e13" stroke="#8d6673" strokeOpacity=".55"/>
        <circle cx="539" cy="225" r="85" fill="none" stroke="#bed3df" strokeOpacity=".13" strokeDasharray="2 10"/>
        <circle cx="539" cy="225" r="111" fill="none" stroke="#9bb6c7" strokeOpacity=".10"/>
      </g>
      <circle cx="539" cy="225" r="100" fill="none" stroke="#a56d7c" strokeOpacity=".25" strokeWidth="6" filter="url(#hds-glow)"/>
      {step===2 && <circle cx="539" cy="225" r="115" fill="none" stroke={outputColor} strokeOpacity=".67" strokeWidth="2.5" strokeDasharray="12 9" className="hds-gate-halo"/>}
    </svg>
    <div className="hds-mobile-diagram" aria-hidden="true">
      <div className="hds-mobile-core-ring"/>
      <div className="hds-mobile-path-in"/><div className={"hds-mobile-path-out"+(blocked&&step>=2?" hds-mobile-path-veto":"")}/>
      <div className="hds-mobile-source">
        <small>{step===0?(ru?"ВХОДНЫЕ ДАННЫЕ":"MARKET INPUT"):step===1?(ru?"ВХОДНАЯ МОДЕЛЬ":"DATA MODEL"):step===2?"RISK MANDATE":step===3?(ru?"УСЛОВИЯ":"EVIDENCE"):(ru?"РЕШЕНИЕ":"DECISION")}</small>
        {step===0 ? <><strong>{ru?"Структура":"Structure"}</strong><strong>{ru?"Объём":"Volume"}</strong><strong>{ru?"Контекст":"Context"}</strong></>:
          step===1 ? <><strong>{ru?"Гипотеза":"Thesis"}</strong><strong>{ru?"Альтернатива":"Alternative"}</strong></>:
          step===2 ? <><strong>{ru?"Лимиты":"Limits"}</strong><strong>{ru?"Допуск":"Mandate"}</strong></>:
          step===3 ? <strong>{ru?"Проверка":"Risk check"}</strong>:
          <><strong>{ru?"Источники":"Sources"}</strong><strong>{ru?"Риск":"Risk verdict"}</strong></>}
      </div>
      <div className={"hds-mobile-output"+(blocked&&step>=2?" hds-mobile-output-veto":"")}>
        <small>{step===0?(ru?"ПРОВЕРЕНО":"VALIDATED"):step===1?(ru?"СЦЕНАРИИ":"SCENARIOS"):step===2?"RISK FIREWALL":step===3?(ru?"РЕШЕНИЕ":"DECISION"):"MEMORY"}</small>
        {step===0 ? <strong>{ru?"Источники":"Input OK"}</strong>:
          step===1 ? <><strong>THESIS A</strong><strong>THESIS B</strong></>:
          step===2 ? <strong className={blocked?"hds-mobile-result-veto":"hds-mobile-result-pass"}>{blocked?"WAIT":"PASS"}</strong>:
          step===3 ? <strong className={blocked?"hds-mobile-result-veto":"hds-mobile-result-pass"}>{blocked?"HALTED":"PAPER"}</strong>:
          <><strong>THESIS</strong><strong>{blocked?"WAIT":"PASS"}</strong><strong>{ru?"ИСХОД":"OUTCOME"}</strong></>}
      </div>
      {blocked&&step>=2 && <span className="hds-mobile-veto-cross" aria-hidden="true">×</span>}
    </div>
    <div className="hds-core-emblem" aria-label="HELIX"><VetoHelixOriginalMark/></div>
    <div className="hds-axis-caption hds-axis-caption-left">{ru?"ВХОДНЫЕ ДАННЫЕ":"INPUT / EVIDENCE"}</div>
    <div className="hds-axis-caption hds-axis-caption-right">{blocked && step>=2 ? "VETO / WAIT" : step===4 ? "DECISION MEMORY" : "DECISION / CONTROL"}</div>
    <span className="hds-core-caption">HELIX <i/> CORE</span>
  </div>;
}

export function VetoHelixDecisionTheatre({ru}:{ru:boolean}) {
  const [step,setStep]=useState<Step>(0);
  const [scenario,setScenario]=useState<Scenario>("normal");
  const blocked=scenario==="shock";
  const lang:Language=ru?"ru":"en";
  const current=steps[lang][step]!;
  const verdict=step<2?"—":blocked?"WAIT / NO TRADE":"PASS / ALLOWED";
  const verdictTone=step<2?"neutral":blocked?"blocked":"allowed";
  return <section id="inside-helix" className="hds-section" lang={lang} aria-labelledby="hds-title">
    <div className="hds-intro">
      <div className="hds-intro-copy">
        <span className="hds-eyebrow"><span className="hds-eyebrow-dot"/> HELIX PRIVATE <span className="hds-eyebrow-sep">/</span>{ru?"ИНТЕЛЛЕКТ РЕШЕНИЯ":"DECISION INTELLIGENCE"}</span>
        <h2 id="hds-title">{ru?"Увидьте, как HELIX принимает решение.":"Watch a decision earn its way through."}</h2>
      </div>
      <p className="hds-lead">{ru?"От проверенных рыночных данных до гипотезы, контроля риска и памяти решений. Не каждый сценарий должен стать сделкой.":"From validated market data to a challenged thesis, a risk gate and a lasting decision record. Not every scenario should become a trade."}</p>
    </div>
    <div className="hds-shell" data-step={phases[step]} data-scenario={scenario}>
      <div className="hds-topline">
        <div className="hds-product"><span className="hds-product-mark"><VetoHelixOriginalMark/></span><span><strong>HELIX</strong><small>DECISION ENGINE / 01—05</small></span></div>
        <span className="hds-demo-indicator"><span/> {ru?"ИЛЛЮСТРАЦИЯ АРХИТЕКТУРЫ":"ARCHITECTURE EXPLAINED"}</span>
      </div>
      <nav className="hds-stepnav" aria-label={ru?"Пять этапов работы HELIX":"Five HELIX decision steps"}>
        {steps[lang].map((item,i)=><button key={i} type="button"
          aria-pressed={i===step} onClick={()=>setStep(i as Step)}
          className={i===step?"hds-active":""}>
          <span className="hds-step-number">0{i+1}</span><span className="hds-step-name">{item.label}</span>
          <span className="hds-step-track"/>
        </button>)}
      </nav>
      <div className="hds-theatre">
        <div className="hds-theatre-eyebrow"><span>0{step+1} / 05</span><span>{miniTags[lang][step]}</span></div>
        <TheatreArtwork step={step} blocked={blocked} ru={ru}/>
        <div className="hds-scene-foot">
          <span>{ru?"ПРИЧИНА → ПРОВЕРКА → РЕШЕНИЕ":"EVIDENCE → CHALLENGE → VERDICT"}</span>
          <span className={"hds-verdict hds-verdict-"+verdictTone}>
            {step>=2&&<span className="hds-verdict-dot"/>}{verdict}
          </span>
        </div>
      </div>
      <div className="hds-story">
        <div className="hds-story-copy" key={lang+"-"+step}>
          <p className="hds-story-kicker">0{step+1} / {current.label}</p>
          <h3>{current.title}</h3>
          <p>{current.description}</p>
        </div>
        <div className="hds-evidence" aria-live="polite">
          <span className="hds-evidence-label">{ru?"ЧТО ПОКАЗЫВАЕТ СЦЕНА":"WHAT THIS STAGE SHOWS"}</span>
          <div><Check size={15} aria-hidden="true"/>{current.primary}</div>
          <div><Check size={15} aria-hidden="true"/>{current.secondary}</div>
          {step===3 && blocked && <div className="hds-evidence-stop"><LockKeyhole size={15} aria-hidden="true"/>WAIT / NO TRADE · {ru?"ПУТЬ ЗАКРЫТ":"ROUTE CLOSED"}</div>}
          {step===2 && <div className={blocked?"hds-evidence-stop":"hds-evidence-good"}><ShieldCheck size={15} aria-hidden="true"/>{blocked?"RISK VETO":"RISK PASSED"}</div>}
        </div>
      </div>
      <div className="hds-bottomline">
        <p>{ru?"Выберите проверочный сценарий:":"Choose a decision scenario:"}</p>
        <div className="hds-scenario-control" role="group" aria-label={ru?"Сценарий проверки":"Risk demonstration scenario"}>
          <button type="button" aria-pressed={scenario==="normal"} onClick={()=>setScenario("normal")}>{ru?"Риск пройден":"Risk passed"}</button>
          <button type="button" aria-pressed={scenario==="shock"} onClick={()=>setScenario("shock")}>{ru?"Шок волатильности":"Volatility shock"}</button>
        </div>
        <span className="hds-bottom-note">{ru?"Демонстрация · без рыночных котировок и ордеров":"Illustration · no live quotes or orders"} <ArrowUpRight size={13} aria-hidden="true"/></span>
      </div>
    </div>
  </section>;
}
