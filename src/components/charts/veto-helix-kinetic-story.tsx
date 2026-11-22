import { useEffect, useRef, useState } from "react";
import { VetoHelixOriginalMark } from "./veto-helix-original-mark";
import "./veto-helix-kinetic-story.css";

/* VETO Kinetic Intelligence design language: exact line/node/contour idiom.
   Original illustrative geometry, NOT market data or live trading. */
type Stage = 0 | 1 | 2 | 3 | 4;
type Scenario = "pass" | "shock";
const ids = ["observe","reason","protect","act","remember"] as const;
const copy = {
  en: [
    ["Observe","01 / INPUT","Evidence enters the system.","Structure, volume, volatility and context converge. Sources are checked before HELIX forms a view.","SOURCE CHECK"],
    ["Reason","02 / ANALYSIS","A thesis must survive a challenge.","The input branches into a primary hypothesis and a competing alternative, each with a condition that could invalidate it.","TWO HYPOTHESES"],
    ["Protect","03 / RISK","Risk has the final word.","The route reaches the Risk Firewall. A breached limit closes the path instead of forcing a trade.","RISK FIREWALL"],
    ["Act","04 / DECISION","Only an approved route proceeds.","A passed example can continue to Paper simulation. A veto means WAIT. This illustration never places an order.","PAPER / WAIT"],
    ["Remember","05 / MEMORY","The outcome becomes part of the evidence.","Source, thesis, risk verdict and outcome become a linked decision record for later review.","DECISION MEMORY"],
  ],
  ru: [
    ["Наблюдение","01 / ДАННЫЕ","Данные входят в систему.","Структура рынка, объём, волатильность и контекст собираются вместе. Источники проверяются до формирования гипотезы.","ПРОВЕРКА ДАННЫХ"],
    ["Анализ","02 / АНАЛИЗ","Гипотеза должна выдержать проверку.","Данные разделяются на основную и альтернативную версии. У каждой есть условия отмены.","ДВЕ ГИПОТЕЗЫ"],
    ["Защита","03 / РИСК","Риск решает, какой путь открыт.","Маршрут проходит через Risk Firewall. Нарушение лимитов закрывает путь вместо принудительного входа в сделку.","RISK FIREWALL"],
    ["Действие","04 / РЕШЕНИЕ","Дальше проходит только разрешённый путь.","При положительной проверке открывается Paper-симуляция. При запрете — WAIT. Реальных ордеров здесь нет.","PAPER / WAIT"],
    ["Память","05 / ПАМЯТЬ","Результат остаётся в памяти решений.","Источник, гипотеза, вердикт риска и исход связываются в проверяемую запись.","ПАМЯТЬ РЕШЕНИЙ"],
  ],
} as const;

function useVisibleMotion() {
  const ref = useRef<HTMLDivElement>(null);
  const [motion,setMotion] = useState(false);
  useEffect(()=>{
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
    let inView=typeof IntersectionObserver==="undefined";
    const update=()=>setMotion(!reduced.matches && inView && document.visibilityState==="visible");
    const obs=typeof IntersectionObserver!=="undefined"
      ? new IntersectionObserver(([entry])=>{inView=Boolean(entry?.isIntersecting && entry.intersectionRatio>=.3);update()}, {threshold:.3}) : null;
    if(obs&&ref.current)obs.observe(ref.current);
    reduced.addEventListener("change",update);
    document.addEventListener("visibilitychange",update);
    update();
    return ()=>{obs?.disconnect();reduced.removeEventListener("change",update);document.removeEventListener("visibilitychange",update)};
  },[]);
  return {ref,motion};
}

function KineticGeometry({stage,blocked,ru,compact,motion}:{
  stage:Stage;blocked:boolean;ru:boolean;compact:boolean;motion:boolean;
}) {
  const w=compact?560:1000, h=compact?340:385, y=compact?171:188;
  const core=compact?272:483, inp=compact?52:62, junction=compact?151:293, gate=compact?406:714, end=compact?516:932;
  const r=compact?54:75;
  const rows=compact?[90,143,198,251]:[79,148,229,302];
  const labels=ru?["СТРУКТУРА","ОБЪЁМ","ВОЛАТИЛЬНОСТЬ","КОНТЕКСТ"]:["STRUCTURE","VOLUME","VOLATILITY","CONTEXT"];
  const memory=ru?["ИСТОЧНИК","ГИПОТЕЗА","РИСК","ИСХОД"]:["SOURCE","THESIS","RISK","OUTCOME"];
  const left="M"+junction+" "+y+" H"+(core-r-9);
  const forward="M"+(core+r+9)+" "+y+" H"+(gate-14);
  const exit="M"+(gate+13)+" "+y+" H"+(end-12);
  const trace=(d:string,extra="",delay=0)=><path d={d} pathLength={1} className={"hkg-kinetic-trace "+extra} style={{animationDelay:delay+"ms"}}/>;
  const packet=(d:string,delay=0,extra="")=>motion?<circle className={"hkg-particle "+extra} r={compact?2.4:2.6}>
    <animateMotion path={d} begin={(delay/1000)+"s"} dur="3.4s" repeatCount="indefinite"/>
  </circle>:null;
  return <svg className={"hkg-geometry "+(compact?"hkg-geometry-mobile":"hkg-geometry-desktop")}
    viewBox={"0 0 "+w+" "+h} role="img" focusable="false" aria-label={ru?"Геометрическая схема HELIX":"HELIX geometric decision diagram"}>
    <g className="hkg-kinetic-grid">
      {[.16,.32,.5,.68,.84].map(p=><path key={p} d={"M"+(w*p)+" 22V"+(h-23)}/>)}
      {[.2,.4,.6,.8].map(p=><path key={p} d={"M18 "+(h*p)+"H"+(w-18)}/>)}
    </g>
    <g className="hkg-kinetic-contours">
      <path d={"M"+(core-147)+" "+y+" L"+core+" "+(y-110)+" L"+(core+147)+" "+y+" L"+core+" "+(y+110)+" Z"}/>
      <path d={"M"+core+" "+(y-110)+"V"+(y+110)}/>
      <ellipse cx={core} cy={y} rx={compact?108:178} ry={compact?82:106}
        transform={"rotate(-16 "+core+" "+y+")"}/>
      <ellipse cx={core} cy={y} rx={compact?81:125} ry={compact?104:129}
        transform={"rotate(23 "+core+" "+y+")"}/>
    </g>
    <circle cx={core} cy={y} r={r+9} className="hkg-kinetic-core-outer"/>
    <circle cx={core} cy={y} r={r} className="hkg-kinetic-core"/>
    <circle cx={core} cy={y} r={r-10} className="hkg-kinetic-core-inner"/>
    <g className="hkg-kinetic-phase" key={stage+"-"+blocked}>
      {stage===0 && <g className="hkg-kinetic-observe">
        {rows.map((row,i)=>{
          const path="M"+inp+" "+row+"H"+(junction-25)+"Q"+(junction+9)+" "+row+" "+(junction+28)+" "+y+"H"+(core-r-10);
          return <g key={row}>
            {trace(path,"",i*140)}{packet(path,i*230)}
            <circle cx={inp} cy={row} r="3.7" className="hkg-kinetic-node-active"/>
            {!compact&&<text x={inp+12} y={row-12} className="hkg-kinetic-label">{labels[i]}</text>}
          </g>;
        })}
        {trace("M"+(core+r+10)+" "+y+"H"+end,"hkg-kinetic-quiet",440)}
        <circle cx={end-7} cy={y} r="8" className="hkg-kinetic-halo"/>
      </g>}
      {stage===1 && <g className="hkg-kinetic-reason">
        {trace(left)}{packet(left)}
        {trace("M"+(core+r+8)+" "+y+"Q"+(gate-46)+" "+y+" "+(gate-25)+" "+(y-72)+"H"+end,"",160)}
        {trace("M"+(core+r+8)+" "+y+"Q"+(gate-46)+" "+y+" "+(gate-25)+" "+(y+72)+"H"+end,"hkg-kinetic-alt",250)}
        <circle cx={end-9} cy={y-72} r="6" className="hkg-kinetic-node-active"/>
        <circle cx={end-9} cy={y+72} r="6" className="hkg-kinetic-node-secondary"/>
        {!compact&&<>
          <text x={end-18} y={y-89} textAnchor="end" className="hkg-kinetic-label">{ru?"ОСНОВНАЯ":"PRIMARY THESIS"}</text>
          <text x={end-18} y={y+101} textAnchor="end" className="hkg-kinetic-label">{ru?"АЛЬТЕРНАТИВА":"ALTERNATIVE"}</text>
        </>}
        {packet("M"+(core+r+8)+" "+y+"Q"+(gate-46)+" "+y+" "+(gate-25)+" "+(y-72)+"H"+end,610)}
      </g>}
      {stage===2 && <g className="hkg-kinetic-protect">
        {trace(left)}{trace(forward,"",170)}
        <path d={"M"+gate+" "+(y-96)+"V"+(y+96)} className={"hkg-kinetic-gate "+(blocked?"hkg-kinetic-gate-veto":"hkg-kinetic-gate-pass")}/>
        <path d={"M"+(gate-11)+" "+(y-83)+"L"+gate+" "+(y-96)+"L"+(gate+11)+" "+(y-83)} className="hkg-kinetic-gate-cap"/>
        <path d={"M"+(gate-11)+" "+(y+83)+"L"+gate+" "+(y+96)+"L"+(gate+11)+" "+(y+83)} className="hkg-kinetic-gate-cap"/>
        {blocked?<g>
          <path d={"M"+(gate+20)+" "+(y-16)+"l31 32m0 -32l-31 32"} className="hkg-kinetic-x"/>
          <path d={"M"+(gate+61)+" "+y+"H"+(end-10)} className="hkg-kinetic-blocked"/>
          <text x={gate+26} y={y-35} className="hkg-kinetic-status hkg-kinetic-status-veto">WAIT</text>
        </g>:<g>{trace(exit,"hkg-kinetic-pass",310)}{packet(exit,600,"hkg-kinetic-particle-pass")}
          <circle cx={gate+30} cy={y} r="10" className="hkg-kinetic-halo-pass"/>
          <path d={"M"+(gate+23)+" "+y+"l5 5l9 -10"} className="hkg-kinetic-tick"/>
          <text x={gate+24} y={y-35} className="hkg-kinetic-status hkg-kinetic-status-pass">PASS</text>
        </g>}
      </g>}
      {stage===3 && <g className="hkg-kinetic-act">
        {trace(left,"hkg-kinetic-quiet")}{trace(forward)}
        <path d={"M"+gate+" "+(y-83)+"V"+(y+83)} className={"hkg-kinetic-gate "+(blocked?"hkg-kinetic-gate-veto":"hkg-kinetic-gate-pass")}/>
        {blocked?<g>
          <path d={"M"+(gate+15)+" "+(y-15)+"l29 30m0 -30l-29 30"} className="hkg-kinetic-x"/>
          <path d={"M"+(gate+56)+" "+y+"H"+(end-10)} className="hkg-kinetic-blocked"/>
          <text x={end-9} y={y-32} textAnchor="end" className="hkg-kinetic-label hkg-kinetic-status-veto">NO ORDER</text>
        </g>:<g>{trace(exit,"hkg-kinetic-pass",130)}{packet(exit,320,"hkg-kinetic-particle-pass")}
          <rect x={end-48} y={y-19} width="50" height="38" rx="5" className="hkg-kinetic-paper"/>
          <path d={"M"+(end-36)+" "+(y-6)+"h26m-26 12h26"} className="hkg-kinetic-paper-engraving"/>
          <text x={end-24} y={y-33} textAnchor="middle" className="hkg-kinetic-label">PAPER</text>
        </g>}
      </g>}
      {stage===4 && <g className="hkg-kinetic-remember">
        {trace(left,"hkg-kinetic-quiet")}{trace(forward,"",110)}
        <path d={"M"+gate+" "+(y-100)+"V"+(y+100)} className="hkg-kinetic-memory-spine"/>
        {[0,1,2,3].map(i=>{
          const yy=y+(i-1.5)*(compact?45:52);
          const path="M"+gate+" "+yy+"H"+(end-15);
          return <g key={i}>
            {trace(path,"hkg-kinetic-memory-path",i*125)}
            <circle cx={gate} cy={yy} r="3.2" className="hkg-kinetic-node-active"/>
            <path d={"M"+(end-28)+" "+yy+"l11 -11l11 11l-11 11Z"} className="hkg-kinetic-memory-diamond"/>
            {!compact&&<text x={end-37} y={yy-14} textAnchor="end" className="hkg-kinetic-label">{memory[i]}</text>}
          </g>;
        })}
        {packet(forward,260)}
      </g>}
    </g>
    <g className="hkg-kinetic-coordinates">
      <text x={compact?22:45} y={h-15}>{ru?"ВХОД":"INPUT"}</text>
      <text x={core} y={h-15} textAnchor="middle">HELIX / CORE</text>
      <text x={w-23} y={h-15} textAnchor="end">{stage===4?"MEMORY":blocked&&stage>=2?"VETO / WAIT":"DECISION"}</text>
    </g>
  </svg>;
}

export function VetoHelixKineticStory({ru}:{ru:boolean}) {
  const [stage,setStage]=useState<Stage>(0);
  const [scenario,setScenario]=useState<Scenario>("pass");
  const [guided,setGuided]=useState(true);
  const {ref,motion}=useVisibleMotion();
  // Play the story once, only while meaningfully visible. A visitor's choice always wins.
  useEffect(()=>{
    if(!guided || !motion)return;
    const timer=window.setTimeout(()=>{
      if(stage===4){setGuided(false);return;}
      setStage(current=>(current+1) as Stage);
    },4600);
    return ()=>window.clearTimeout(timer);
  },[guided,motion,stage]);
  const chooseStage=(next:Stage)=>{setGuided(false);setStage(next);};
  const chooseScenario=(next:Scenario)=>{
    setGuided(false);setScenario(next);
    // Reveal the gate when the visitor changes an illustrative risk example.
    setStage(current=>current===2||current===3?current:2);
  };
  const replay=()=>{setScenario("pass");setStage(0);setGuided(true);};
  const blocked=scenario==="shock";
  const lang=ru?"ru":"en";
  const current=copy[lang][stage]!;
  const state=stage<2?"—":blocked?"WAIT / NO TRADE":"PASS";
  return <section id="inside-helix" className="hkg-section" lang={lang} aria-labelledby="hkg-title">
    <div className="hkg-container">
      <header className="hkg-introduction">
        <div><p className="hkg-overline">HELIX PRIVATE <span aria-hidden="true">/</span> {ru?"ИНТЕЛЛЕКТ РЕШЕНИЙ":"DECISION INTELLIGENCE"}</p>
          <h2 id="hkg-title">{ru?"Интеллект, который можно увидеть.":"Intelligence you can see."}</h2></div>
        <p>{ru?"От рыночных данных до проверенного решения. Посмотрите, где HELIX анализирует, контролирует риск и сохраняет результат.":"From market evidence to accountable decisions. See where HELIX challenges assumptions, controls risk and remembers the outcome."}</p>
      </header>
      <div className="hkg-theatre" ref={ref} data-stage={ids[stage]} data-risk={scenario} data-in-view={motion} data-guide={guided&&motion?"playing":"idle"} onFocusCapture={()=>setGuided(false)}>
        <div className="hkg-theatre-top">
          <span className="hkg-brand"><span className="hkg-brand-mark"><VetoHelixOriginalMark/></span>HELIX <small>/ KINETIC INTELLIGENCE</small></span>
          <div className="hkg-top-controls">
            <span className="hkg-theatre-kind">{ru?"ВИЗУАЛИЗАЦИЯ АРХИТЕКТУРЫ":"DECISION ARCHITECTURE / ILLUSTRATED"}</span>
            {!guided&&<button type="button" className="hkg-replay" onClick={replay} aria-label={ru?"Повторить историю HELIX с начала":"Replay the HELIX story from the beginning"}><span aria-hidden="true">↶</span>{ru?"ПОВТОРИТЬ":"REPLAY STORY"}</button>}
          </div>
        </div>
        <div className="hkg-artwork">
          <KineticGeometry stage={stage} blocked={blocked} ru={ru} compact={false} motion={motion}/>
          <KineticGeometry stage={stage} blocked={blocked} ru={ru} compact={true} motion={motion}/>
          <div className="hkg-core-mark" aria-hidden="true"><VetoHelixOriginalMark/></div>
        </div>
        <div className="hkg-tabs" role="tablist" aria-label={ru?"Этапы работы HELIX":"Stages of the HELIX decision"}>
          {copy[lang].map((entry,i)=><button key={i} type="button" role="tab"
            id={"hkg-step-"+i} aria-controls="hkg-details" aria-selected={stage===i}
            tabIndex={stage===i?0:-1} onClick={()=>chooseStage(i as Stage)}
            onKeyDown={event=>{
              if(!["ArrowLeft","ArrowRight","Home","End"].includes(event.key))return;
              event.preventDefault();
              const next=event.key==="Home"?0:event.key==="End"?4:(i+(event.key==="ArrowRight"?1:4))%5;
              chooseStage(next as Stage);
              event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>("button")[next]?.focus();
            }}>
            <span className="hkg-tab-index">0{i+1}</span><span className="hkg-tab-name">{entry[0]}</span><i aria-hidden="true"/>
          </button>)}
        </div>
        <div className="hkg-stage-description" id="hkg-details" role="tabpanel" aria-labelledby={"hkg-step-"+stage}>
          <div className="hkg-stage-utility">
            <p className="hkg-stage-eyebrow">{current[1]}</p>
            <div className="hkg-scenario-panel" data-scenario={scenario}>
              <span className="hkg-scenario-kicker">RISK <span aria-hidden="true">/</span> {ru?"ДЕМО":"DEMO"}</span>
              <div className="hkg-scenarios" role="group" aria-label={ru?"Сценарий проверки Risk Firewall":"Risk Firewall example"}>
                <button type="button" className="hkg-case hkg-case-pass" aria-pressed={scenario==="pass"} aria-label={ru?"Риск пройден":"Risk passed"} onClick={()=>chooseScenario("pass")}>
                  <span className="hkg-case-long">{ru?"Риск пройден":"Risk passed"}</span><span className="hkg-case-short" aria-hidden="true">PASS</span>
                </button>
                <button type="button" className="hkg-case hkg-case-shock" aria-pressed={scenario==="shock"} aria-label={ru?"Шок волатильности":"Volatility shock"} onClick={()=>chooseScenario("shock")}>
                  <span className="hkg-case-long">{ru?"Шок волатильности":"Volatility shock"}</span><span className="hkg-case-short" aria-hidden="true">VETO</span>
                </button>
              </div>
              <output className="hkg-scenario-result" aria-live="polite" aria-atomic="true">
                <span className="hkg-scenario-result-dot" aria-hidden="true"/>
                {blocked?"WAIT / NO TRADE":ru?"PAPER ДОСТУПЕН":"PAPER PATH OPEN"}
              </output>
            </div>
          </div>
          <div className="hkg-stage-copy" key={lang+"-"+stage}>
            <h3>{current[2]}</h3><p>{current[3]}</p>
            {(stage===2||stage===3)&&<p className={"hkg-risk-explain "+(blocked?"hkg-risk-explain-veto":"hkg-risk-explain-pass")}>
              <span aria-hidden="true" className="hkg-risk-explain-dot"/>
              {blocked?(ru?"ДЕМО · ЛИМИТ НАРУШЕН — ПУТЬ К PAPER ЗАКРЫТ":"DEMO · LIMIT BREACHED — PAPER ROUTE BLOCKED"):(ru?"ДЕМО · ПРОВЕРКА ПРОЙДЕНА — ДОСТУПНА PAPER-СИМУЛЯЦИЯ":"DEMO · RISK GATE PASSED — PAPER ROUTE AVAILABLE")}
            </p>}
          </div>
          <div className="hkg-stage-result">
            <span>{current[4]}</span>
            <strong className={stage<2?"hkg-result-pending":blocked?"hkg-result-veto":"hkg-result-pass"}>
              {stage===0?(ru?"ПРОВЕРКА":"VALIDATION"):stage===1?(ru?"ДВЕ ВЕРСИИ":"TWO THESES"):
                stage===3?blocked?"WAIT / NO TRADE":"PAPER / SIMULATION":
                stage===4?(ru?"ЗАПИСЬ РЕШЕНИЯ":"DECISION RECORD"):state}
            </strong>
          </div>
        </div>
        <div className="hkg-theatre-bottom">
          <p className="hkg-caveat">{ru?"Иллюстрация архитектуры · без реальных котировок и ордеров":"Architecture illustration · no live quotes or orders"}</p>
        </div>
      </div>
    </div>
  </section>;
}
