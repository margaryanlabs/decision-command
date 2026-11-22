/**
 * HELIX Intelligence Nexus — isolated, illustrative landing scene.
 * Native WebGL2; no third-party runtime, private endpoints or execution effects.
 * Market values, trade outcomes and source connectivity are deliberately NOT simulated.
 */
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, BrainCircuit, Database, Eye, Pause, Play, ShieldCheck, Workflow, ScanEye, MousePointer2, ScrollText } from "lucide-react";
import { VetoHelixOriginalMark } from "./veto-helix-original-mark";
import { VetoHelixPremium3D } from "./veto-helix-nexus-premium-3d";
import { VetoHelixVectorFallback } from "./veto-helix-vector-fallback";
import "./veto-helix-intelligence-nexus.css";
import "./veto-helix-nexus-premium.css";

type SceneStep = 0 | 1 | 2 | 3 | 4;
const chapters = [
  { id: "observe", title: ["Observe", "Наблюдение"], eyebrow: ["01 / OBSERVE", "01 / НАБЛЮДЕНИЕ"],
    desc: ["Market structure, exchange feeds and source freshness become evidence, not unquestioned signals.", "Рыночная структура, биржевые потоки и свежесть источников превращаются в проверяемые наблюдения."],
    trace: ["SOURCE → CONTEXT", "ИСТОЧНИК → КОНТЕКСТ"], Icon: Eye },
  { id: "reason", title: ["Reason", "Анализ"], eyebrow: ["02 / REASON", "02 / АНАЛИЗ"],
    desc: ["Regimes, competing hypotheses and invalidation conditions are evaluated before a decision.", "Режимы рынка, альтернативные гипотезы и условия отмены проверяются до принятия решения."],
    trace: ["CONTEXT → HYPOTHESIS", "КОНТЕКСТ → ГИПОТЕЗА"], Icon: BrainCircuit },
  { id: "protect", title: ["Protect", "Защита"], eyebrow: ["03 / RISK FIREWALL", "03 / КОНТРОЛЬ РИСКА"],
    desc: ["Independent risk gates can refuse an otherwise attractive setup. WAIT is a legitimate outcome.", "Независимые ограничения риска могут отклонить привлекательную идею. WAIT — полноценное решение."],
    trace: ["CHECK → WAIT / PASS", "ПРОВЕРКА → WAIT / PASS"], Icon: ShieldCheck },
  { id: "act", title: ["Act", "Действие"], eyebrow: ["04 / CONTROLLED EXECUTION", "04 / КОНТРОЛЬ ИСПОЛНЕНИЯ"],
    desc: ["Paper observations and separately authorized execution follow distinct, controlled paths.", "Paper-исследования и отдельно разрешённое торговое исполнение идут по разным контролируемым маршрутам."],
    trace: ["AUTHORITY → ACTION", "РАЗРЕШЕНИЕ → ДЕЙСТВИЕ"], Icon: Workflow },
  { id: "remember", title: ["Remember", "Память"], eyebrow: ["05 / DECISION MEMORY", "05 / ПАМЯТЬ РЕШЕНИЙ"],
    desc: ["The original thesis, evidence and measured outcome remain linked for review and future comparisons.", "Первоначальная гипотеза, доказательства и измеренный результат сохраняют связь для анализа следующих решений."],
    trace: ["OUTCOME → MEMORY", "РЕЗУЛЬТАТ → ПАМЯТЬ"], Icon: Database },
] as const;


const diagnosticPanels = [
  [["SOURCE", "VENUE / INSTRUMENT"], ["QUALITY", "FRESHNESS / DEPTH"], ["EVIDENCE", "STRUCTURE / VOLUME"]],
  [["REGIME", "TREND / VOLATILITY"], ["THESIS", "PRIMARY / ALTERNATE"], ["CHALLENGE", "INVALIDATION"]],
  [["GOVERNANCE", "DATA / MANDATE"], ["EXPOSURE", "BUDGET / CORRELATION"], ["DECISION", "PASS / WAIT / REJECT"]],
  [["AUTHORITY", "PERMISSION FIRST"], ["MODES", "PAPER / AUTHORIZED LIVE"], ["AUDIT", "LIFECYCLE / FILLS"]],
  [["RECORD", "THESIS / CONDITIONS"], ["OUTCOME", "FEES / SLIPPAGE"], ["REVIEW", "MEMORY / CALIBRATION"]],
] as const;

const innerLayers = [
  { title: ["Signal Core", "Ядро сигналов"], hint: ["Source evidence, quality and market structure enter a shared context.", "Источники, качество данных и структура рынка формируют единый контекст."] },
  { title: ["Reasoning Layer", "Слой анализа"], hint: ["Market regimes, alternate theses and invalidation conditions are compared.", "Сравниваются режимы рынка, альтернативные гипотезы и условия отмены."] },
  { title: ["Risk Firewall", "Защита риска"], hint: ["An independent mandate can block action or return WAIT.", "Независимые ограничения могут заблокировать действие или вернуть WAIT."] },
  { title: ["Decision Memory", "Память решений"], hint: ["Evidence and outcomes stay linked for review and calibration.", "Доказательства и результаты сохраняются для проверки и калибровки."] },
] as const;

export function VetoHelixIntelligenceNexus({ ru }: { ru: boolean }) {
  const [step, setStep] = useState<SceneStep>(0);
  const [playing, setPlaying] = useState(true);
  const [manual, setManual] = useState(false);
  const [sourceIndex, setSourceIndex] = useState<number | null>(null);
  const [xray, setXray] = useState(false);
  const [xrayLayer, setXrayLayer] = useState<0 | 1 | 2 | 3>(0);
  const [scrollStory, setScrollStory] = useState(false);
  const [storyProgress, setStoryProgress] = useState(0);
  const [visible, setVisible] = useState(false);
  const section = useRef<HTMLElement>(null);
  const reduced = useRef(false);
  useEffect(() => {
    reduced.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced.current) setPlaying(false);
    const root = section.current;
    if (!root) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => setVisible(Boolean(entry?.isIntersecting)), { rootMargin: "-10% 0px" });
    observer.observe(root);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!playing || !visible || manual || scrollStory) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setStep(prev => ((prev + 1) % chapters.length) as SceneStep);
    }, 5300);
    return () => window.clearInterval(timer);
  }, [playing, visible, manual, scrollStory]);
  useEffect(() => {
    if (!scrollStory || !visible) return;
    const root = section.current;
    if (!root) return;
    let frame = 0;
    const calculate = () => {
      frame = 0;
      const rect = root.getBoundingClientRect();
      const viewportHeight = Math.max(1, window.innerHeight);
      const span = Math.max(1, rect.height + viewportHeight * 0.36);
      const progress = Math.min(1, Math.max(0, (viewportHeight * 0.76 - rect.top) / span));
      setStoryProgress(progress);
      setStep(Math.min(4, Math.floor(progress * 5)) as SceneStep);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(calculate);
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.cancelAnimationFrame(frame);
    };
  }, [scrollStory, visible]);
  const chapter = chapters[step];
  const index = ru ? 1 : 0;
  const select = (value: SceneStep) => {
    setStep(value);
    setManual(true);
    setScrollStory(false);
  };
  const toggleStory = () => {
    setScrollStory(value => !value);
    setManual(false);
    setPlaying(true);
  };
  return <section ref={section} id="inside-helix" className="vn-nexus vl-section"
    aria-labelledby="vn-nexus-title" data-nexus-stage={chapter.id}
    data-nexus-playing={playing && visible}
    data-nexus-source={sourceIndex === null ? "all" : String(sourceIndex)}
    data-nexus-xray={xray ? "open" : "closed"}>
    <div className="vn-intro">
      <div>
        <p className="vn-eyebrow"><span className="vn-eyebrow-dot"/> VETO / HELIX PRIVATE <span className="vn-divider">/</span> INTELLIGENCE ARCHITECTURE</p>
        <h2 id="vn-nexus-title">{ru ? "Внутри интеллекта HELIX." : "Inside HELIX Intelligence."}</h2>
      </div>
      <p>{ru
        ? "От мировых рыночных данных до проверяемого решения: посмотрите, как связаны наблюдение, анализ, защита, действия и память."
        : "From market observations to accountable decisions: explore the connection between evidence, reasoning, risk, controlled action and memory."}</p>
    </div>
    <div className="vn-stage-shell">
      <div className="vn-stage-header">
        <div className="vn-mini-brand"><span className="vn-logo"><VetoHelixOriginalMark/></span><span>H E L I X <small>INTELLIGENCE NEXUS</small></span></div>
        <div className="vn-header-tools">
          <button className="vn-xray-switch" type="button"
            aria-label={xray
              ? (ru ? "Закрыть слои HELIX" : "Close HELIX internal layers")
              : (ru ? "Показать внутренние слои HELIX" : "Reveal HELIX internal layers")}
            aria-pressed={xray}
            aria-expanded={xray} aria-controls="vn-xray-detail"
            onClick={() => { setXray(current => !current); setManual(true); setScrollStory(false); }}>
            <ScanEye size={16} aria-hidden="true"/>
            <span>{xray ? (ru ? "ЗАКРЫТЬ ЯДРО" : "CLOSE CORE") : (ru ? "ВНУТРИ ЯДРА" : "X-RAY CORE")}</span>
          </button>
          <div className="vn-stage-state"><span className="vn-pulse"/> {ru ? "ВИЗУАЛИЗАЦИЯ ПРОЦЕССА" : "PROCESS VISUALIZATION"} <span> / 0{step + 1}</span></div>
        </div>
      </div>
      <div className="vn-theatre">
        <div className="vn-theatre-geometry" aria-hidden="true">
          <div className="vn-aura vn-aura-one"/><div className="vn-aura vn-aura-two"/>
          <VetoHelixPremium3D step={step} running={playing && visible} selectedSource={sourceIndex} xray={xray} xrayLayer={xrayLayer}/>
          <VetoHelixVectorFallback stage={step} xray={xray} xrayLayer={xrayLayer}/>
          <svg className="vn-pipeline-traces" viewBox="0 0 1000 560" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="vn-trace-source" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#6bbbd2" stopOpacity=".1"/>
                <stop offset=".6" stopColor="#b2eafa" stopOpacity=".8"/>
                <stop offset="1" stopColor="#8bc4d4" stopOpacity=".13"/>
              </linearGradient>
            </defs>
            <g className="vn-trace-lines">
              <path d="M164 152 C258 158 327 221 481 267"/>
              <path d="M836 152 C750 155 671 219 519 267"/>
              <path d="M164 409 C255 398 323 337 482 289"/>
              <path d="M836 409 C742 395 661 339 519 289"/>
            </g>
            <g className="vn-trace-nodes">
              <circle cx="164" cy="152" r="3"/><circle cx="836" cy="152" r="3"/>
              <circle cx="164" cy="409" r="3"/><circle cx="836" cy="409" r="3"/>
            </g>
          </svg>
        </div>
        <button type="button" className="vn-core-hotspot"
          aria-label={xray
            ? (ru ? "Закрыть внутреннюю архитектуру HELIX" : "Close HELIX internal architecture")
            : (ru ? "Раскрыть внутреннюю архитектуру HELIX" : "Reveal HELIX internal architecture")}
          aria-pressed={xray} aria-controls="vn-xray-detail"
          onClick={() => { setXray(current => !current); setManual(true); setScrollStory(false); }}>
          <span>{xray ? (ru ? "ЗАКРЫТЬ" : "CLOSE") : (ru ? "ОТКРЫТЬ ЯДРО" : "ENTER THE CORE")}</span>
        </button>
        <div className="vn-signal-readout" aria-hidden="true">
          {diagnosticPanels[step].map(([caption, value], i) =>
            <div className="vn-signal-tile" key={caption}>
              <span>0{i + 1} / {caption}</span>
              <strong>{value}</strong>
              <i/>
            </div>)}
        </div>
        <div className="vn-venues" role="group" aria-label={ru ? "Примеры рыночных источников" : "Example market sources"}>
          {[
            ["Binance", "/assets/exchanges/binance.svg"],
            ["Bybit", "/assets/exchanges/bybit.svg"],
            ["OKX", "/assets/exchanges/okx.svg"],
            ["Hyperliquid", "/assets/exchanges/hyperliquid.svg"],
          ].map(([name, src], i) => <button key={name} type="button"
            className="vn-venue" aria-pressed={sourceIndex === i}
            aria-label={(ru ? "Выделить источник " : "Highlight source: ") + name}
            onClick={() => setSourceIndex(prev => prev === i ? null : i)}>
            <img src={src} alt="" loading="lazy" width={18} height={18}/><strong>{name}</strong>
          </button>)}
          <small>{ru ? "НАЖМИТЕ НА ИСТОЧНИК · СХЕМА, НЕ СТАТУС ПОДКЛЮЧЕНИЯ" : "TAP A SOURCE · ILLUSTRATION, NOT CONNECTION STATUS"}</small>
        </div>
        <div className="vn-telemetry vn-telemetry-left">
          <span>01 / INGESTION</span><strong>MARKET DATA</strong><small>{ru ? "Биржи · цена · объём" : "Venues · price · volume"}</small>
          <div className="vn-meter"><i/><i/><i/><i/><i/><i/><i/><i/><i/></div>
          <span>02 / CONTEXT</span><strong>REGIME ENGINE</strong><small>{ru ? "Структура · режим" : "Structure · regime"}</small>
        </div>
        <div className="vn-telemetry vn-telemetry-right">
          <span>03 / GOVERNANCE</span><strong>RISK FIREWALL</strong>
          <small className={step === 2 ? "vn-amber" : ""}>{step === 2 ? "WAIT / NO TRADE" : "LIMITS · EVIDENCE"}</small>
          <div className="vn-telemetry-rule"/>
          <span>04 / CONTINUITY</span><strong>DECISION MEMORY</strong><small>{ru ? "История · результат" : "Trace · outcome"}</small>
        </div>
        <div className="vn-focus-label"><span className="vn-focus-line"/><span>{chapter.trace[index]}</span></div>
        <div className="vn-theatre-footer"><span><i/> {ru ? "ИЛЛЮСТРАЦИЯ ПРОЦЕССА · НЕ ТОРГОВЫЙ СИГНАЛ" : "PROCESS ILLUSTRATION · NOT A TRADING SIGNAL"}</span><span>VETO / 01—05</span></div>
      </div>
      <div className="vn-source-feedback" aria-live="polite">
          {sourceIndex === null
            ? (ru ? "Выберите источник, чтобы увидеть путь данных" : "Select a venue to trace its data path")
            : (ru ? "Выделен путь " : "Tracing ") +
              ["Binance", "Bybit", "OKX", "Hyperliquid"][sourceIndex] +
              (ru ? " · демонстрация" : " · illustrative")}
        </div>
      <div className="vn-xray-detail" id="vn-xray-detail" aria-hidden={!xray}>
        <div className="vn-xray-summary">
          <div><span>{ru ? "HELIX / АНАТОМИЯ ЯДРА" : "HELIX / CORE ANATOMY"}</span>
            <strong>{innerLayers[xrayLayer].title[ru ? 1 : 0]}</strong>
            <p>{innerLayers[xrayLayer].hint[ru ? 1 : 0]}</p>
          </div>
          <small>{ru ? "СХЕМА АРХИТЕКТУРЫ · НЕ ТЕЛЕМЕТРИЯ" : "ARCHITECTURE MAP · NOT LIVE TELEMETRY"}</small>
        </div>
        <div className="vn-xray-tabs" role="group" aria-label={ru ? "Внутренние слои HELIX" : "HELIX internal layers"}>
          {innerLayers.map((layer, i) => <button key={i} type="button"
            tabIndex={xray ? 0 : -1}
            aria-pressed={xrayLayer === i}
            onClick={() => setXrayLayer(i as 0 | 1 | 2 | 3)}>
            <span>0{i + 1}</span><strong>{layer.title[ru ? 1 : 0]}</strong>
          </button>)}
        </div>
      </div>
      <div className="vn-story-control">
        <button type="button" className="vn-story-toggle" aria-pressed={scrollStory}
          onClick={toggleStory}>
          <ScrollText size={16} aria-hidden="true"/>
          {scrollStory ? (ru ? "История при прокрутке · вкл." : "Scroll story · on") :
            (ru ? "Исследовать при прокрутке" : "Explore by scrolling")}
        </button>
        <div className="vn-story-track" aria-hidden="true">
          <span style={{ width: (scrollStory ? storyProgress * 100 : ((step + 1) / 5) * 100) + "%" }}/>
        </div>
        <span className="vn-story-caption"><MousePointer2 size={13} aria-hidden="true"/>
          {ru ? "Коснитесь источника или выберите этап" : "Tap a source or select a stage"}
        </span>
      </div>
      <div className="vn-control">
        <div className="vn-control-copy" id="vn-nexus-detail">
          <span>{chapter.eyebrow[index]}</span>
          <h3>{chapter.title[index]}</h3>
          <p>{chapter.desc[index]}</p>
        </div>
        <div className="vn-control-buttons" role="group" aria-label={ru ? "Этапы работы HELIX" : "HELIX processing stages"}>
          {chapters.map(({ id, title, Icon }, i) => <button key={id} type="button"
            className={i === step ? "is-selected" : ""} aria-pressed={i === step}
            aria-controls="vn-nexus-detail" onClick={() => select(i as SceneStep)}>
            <Icon aria-hidden="true" size={16}/><span>0{i + 1}</span><strong>{title[index]}</strong>
          </button>)}
        </div>
        <button type="button" className="vn-play" aria-label={playing ? (ru ? "Остановить анимацию" : "Pause animation") : (ru ? "Включить анимацию" : "Play animation")}
          aria-pressed={playing} onClick={() => { setPlaying(prev => !prev); setManual(false); setScrollStory(false); }}>
          {playing ? <Pause size={16} aria-hidden="true"/> : <Play size={16} aria-hidden="true"/>}
        </button>
      </div>
    </div>
    <div className="vn-outro">
      <p>{ru ? "Важен не каждый сигнал. Важно каждое обоснованное решение." : "Not every signal deserves action. Every decision deserves evidence."}</p>
      <a href="#veto-helix">{ru ? "Исследовать HELIX Private" : "Explore HELIX Private"} <ArrowUpRight size={17} aria-hidden="true"/></a>
    </div>
  </section>;
}
