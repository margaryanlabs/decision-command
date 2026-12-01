import { useEffect, useRef, useState, type KeyboardEvent, type TouchEvent } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Check, ChevronRight, X } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import "../../veto-onboarding.css";
import { MarketMiniTerminal, RiskMiniFirewall, ResearchMiniLab, type SandboxAsset } from "./veto-intro-sandbox";

const SEEN_KEY = "veto:first-visit-introduction:v1";

type Copy = { eyebrow: string; title: string; accent: string; body: string; proof: string; destination: string };
const CONTENT: Record<"ru" | "en", Copy[]> = {
  ru: [
    {
      eyebrow: "01 / ПРИНЦИП VETO",
      title: "Не просто следите за рынком.",
      accent: "Понимайте решение.",
      body: "VETO связывает рыночные данные, риск, исследования и дисциплину в одну систему. Главное — не угадать цену, а решить, заслуживает ли идея вашего капитала.",
      proof: "Рынок ≠ решение",
      destination: "Открыть VETO",
    },
    {
      eyebrow: "02 / MARKET INTELLIGENCE",
      title: "У рынка много сигналов.",
      accent: "У вас — одна картина.",
      body: "Попробуйте учебный терминал: переключите BTC, ETH и SOL, выберите период. Здесь нет выдуманных live-котировок. Затем перейдите к проверке решения.",
      proof: "Контекст вместо шума",
      destination: "Смотреть живой рынок",
    },
    {
      eyebrow: "03 / CAPITAL GOVERNANCE",
      title: "Сильный сигнал",
      accent: "не отменяет риск.",
      body: "Измените размер позиции, отметьте проверку данных или выберите сценарий WAIT / VETO / REVIEW. Увидьте, как лимит риска меняет результат — без настоящих сделок.",
      proof: "Сначала риск. Потом действие.",
      destination: "Исследовать риск",
    },
    {
      eyebrow: "04 / FINANCIAL FRONTIER",
      title: "Гипотеза. Эксперимент.",
      accent: "Доказательство.",
      body: "Выберите гипотезу и откройте её протокол проверки. Financial Frontier отделяет научную идею от доказанного результата: без данных и экспериментов нельзя заявлять об открытии.",
      proof: "Исследование → проверка → обучение",
      destination: "На главную VETO",
    },
  ],
  en: [
    {
      eyebrow: "01 / THE VETO PRINCIPLE",
      title: "Don't just watch the market.",
      accent: "Understand the decision.",
      body: "VETO connects market data, risk, research, and discipline in one system. The point is not to guess the next price, but to determine whether a thesis deserves capital.",
      proof: "Market ≠ decision",
      destination: "Open VETO",
    },
    {
      eyebrow: "02 / MARKET INTELLIGENCE",
      title: "Markets produce signals.",
      accent: "You need one clear view.",
      body: "Try the training terminal: select BTC, ETH, or SOL and switch intervals. There are no fake live quotes. Then take the scenario into a sample risk review.",
      proof: "Context over noise",
      destination: "Explore live markets",
    },
    {
      eyebrow: "03 / CAPITAL GOVERNANCE",
      title: "Even strong signals",
      accent: "must pass risk.",
      body: "Change the sample position size, toggle evidence or choose WAIT / VETO / REVIEW scenarios. See how risk constraints change the verdict, without placing any orders.",
      proof: "Risk first. Action second.",
      destination: "Explore risk",
    },
    {
      eyebrow: "04 / FINANCIAL FRONTIER",
      title: "Hypothesis. Experiment.",
      accent: "Evidence.",
      body: "Choose a hypothesis and inspect its testing protocol. Financial Frontier separates a promising idea from verified evidence: no discovery claims without actual experiments.",
      proof: "Research → test → learn",
      destination: "Enter VETO",
    },
  ],
};

function DecisionVisual() {
  return (
    <div className="veto-intro-scene veto-intro-scene--decision" aria-hidden="true">
      <div className="veto-intro-scene-heading"><span>DECISION ENGINE</span><span>01 / 04</span></div>
      <div className="veto-intro-radar">
        <span className="veto-intro-radar-ring veto-intro-radar-ring--a" />
        <span className="veto-intro-radar-ring veto-intro-radar-ring--b" />
        <span className="veto-intro-radar-ring veto-intro-radar-ring--c" />
        <span className="veto-intro-radar-cross" />
        <div className="veto-intro-radar-core"><img src="/veto-mark.svg" alt="" /><strong>VETO</strong><small>DECISION INTELLIGENCE</small></div>
        <span className="veto-intro-radar-node veto-intro-radar-node--one" />
        <span className="veto-intro-radar-node veto-intro-radar-node--two" />
        <span className="veto-intro-radar-node veto-intro-radar-node--three" />
      </div>
      <div className="veto-intro-decision-strip">
        <span><i className="veto-intro-led" /> MARKET</span>
        <span>→</span>
        <span><i className="veto-intro-led veto-intro-led--amber" /> RISK</span>
        <span>→</span>
        <span className="veto-intro-strip-final">DECISION</span>
      </div>
    </div>
  );
}

function IntelligenceVisual() {
  return (
    <div className="veto-intro-scene veto-intro-scene--intelligence" aria-hidden="true">
      <div className="veto-intro-scene-heading"><span>CROSS-ASSET OBSERVATION</span><span>ILLUSTRATIVE VIEW</span></div>
      <div className="veto-intro-market-head">
        <div><small>MARKET STATE</small><strong>Signal ≠ certainty.</strong></div>
        <span className="veto-intro-signal-pill"><i className="veto-intro-led" /> MULTI-SOURCE</span>
      </div>
      <svg className="veto-intro-chart" viewBox="0 0 560 230" fill="none" preserveAspectRatio="xMidYMid meet">
        <defs><linearGradient id="vetoIntroArea" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#f65a4d" stopOpacity=".23" /><stop offset="1" stopColor="#f65a4d" stopOpacity="0" /></linearGradient></defs>
        <path d="M0 44H560 M0 98H560 M0 152H560 M0 206H560 M70 0V230 M175 0V230 M280 0V230 M385 0V230 M490 0V230" stroke="white" strokeOpacity=".085" strokeDasharray="3 7" />
        <path d="M0 165 L35 150 75 177 110 159 142 127 180 141 210 112 247 130 283 85 313 100 350 71 387 102 427 63 463 73 505 44 560 25 V230 H0 Z" fill="url(#vetoIntroArea)" />
        <path d="M0 165 L35 150 75 177 110 159 142 127 180 141 210 112 247 130 283 85 313 100 350 71 387 102 427 63 463 73 505 44 560 25" stroke="#ff7467" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="427" cy="63" r="7" fill="#f65a4d" stroke="#ffc0b6" strokeWidth="3" />
        <circle cx="427" cy="63" r="21" stroke="#f65a4d" strokeOpacity=".34" />
      </svg>
      <div className="veto-intro-market-cards">
        <div><small>01 / FLOW</small><strong>Order flow</strong><span>Context</span></div>
        <div><small>02 / REGIME</small><strong>Market structure</strong><span>Conditions</span></div>
        <div><small>03 / RISK</small><strong>Volatility</strong><span>Uncertainty</span></div>
      </div>
      <div className="veto-intro-scene-foot">SOURCE QUALITY <b>·</b> TIMESTAMP <b>·</b> CONFIDENCE <b>·</b> RISK STATE</div>
    </div>
  );
}

function RiskVisual() {
  return (
    <div className="veto-intro-scene veto-intro-scene--risk" aria-hidden="true">
      <div className="veto-intro-scene-heading"><span>PRE-TRADE FIREWALL</span><span>SAFETY BY DESIGN</span></div>
      <div className="veto-intro-risk-mark"><span className="veto-intro-risk-ring"><span className="veto-intro-risk-inner"><strong>WAIT</strong><small>NOT ENOUGH EVIDENCE</small></span></span></div>
      <div className="veto-intro-gate-stack">
        <div><Check size={15} /><span>MARKET CONTEXT</span><strong>CHECKED</strong></div>
        <div><Check size={15} /><span>EXECUTION COST</span><strong>CHECKED</strong></div>
        <div className="veto-intro-gate-pending"><X size={15} /><span>CAPITAL AUTHORITY</span><strong>GATED</strong></div>
      </div>
      <p className="veto-intro-visual-caption">NO EVIDENCE. NO AUTHORITY.</p>
    </div>
  );
}

function ResearchVisual() {
  return (
    <div className="veto-intro-scene veto-intro-scene--research" aria-hidden="true">
      <div className="veto-intro-scene-heading"><span>FINANCIAL FRONTIER</span><span>SCIENCE → DECISIONS</span></div>
      <div className="veto-intro-research-network">
        <div className="veto-intro-research-card"><span>01</span><small>RESEARCH</small><strong>Hypotheses</strong><p>Discover a testable idea</p></div>
        <ChevronRight className="veto-intro-research-arrow" size={19} />
        <div className="veto-intro-research-card veto-intro-research-card--active"><span>02</span><small>LABORATORY</small><strong>Paper Trading</strong><p>Run controlled experiments</p></div>
        <ChevronRight className="veto-intro-research-arrow" size={19} />
        <div className="veto-intro-research-card"><span>03</span><small>LEARNING</small><strong>Decision Memory</strong><p>Track observable outcomes</p></div>
      </div>
      <div className="veto-intro-research-baseline"><div className="veto-intro-research-progress" /><span>REPRODUCIBLE EVIDENCE</span><span>REAL CAPITAL NOT REQUIRED</span></div>
      <p className="veto-intro-visual-caption">THE FUTURE IS TESTED, NOT PROMISED.</p>
    </div>
  );
}

const VISUALS = [DecisionVisual, IntelligenceVisual, RiskVisual, ResearchVisual];
const MODULE_ROUTES = ["/experience-lab", "/experience-lab", "/risk", "/alpha-factory"] as const;

export function VetoFirstVisit({ replaySignal }: { replaySignal: number }) {
  const { locale } = useI18n();
  const language = locale === "ru" ? "ru" : "en";
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const [sampleAsset, setSampleAsset] = useState<SandboxAsset>("BTC");
  const [samplePosition, setSamplePosition] = useState(3000);
  const [sampleEvidenceReady, setSampleEvidenceReady] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const lastFocusedRef = useRef<HTMLElement | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const slides = CONTENT[language];
  const slide = slides[step] ?? slides[0]!;
  const Visual = VISUALS[step] ?? DecisionVisual;
  const moduleRoute = MODULE_ROUTES[step] ?? "/live";

  useEffect(() => {
    if (replaySignal > 0) {
      setStep(0);
      setOpen(true);
      return;
    }
    try {
      if (window.localStorage.getItem(SEEN_KEY) !== "seen") setOpen(true);
    } catch {
      // Private browsing / disabled storage: welcome remains dismissible.
      setOpen(true);
    }
  }, [replaySignal]);

  useEffect(() => {
    if (!open) return;
    lastFocusedRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusTimer = window.setTimeout(() => closeRef.current?.focus(), 0);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = oldOverflow;
      lastFocusedRef.current?.focus();
    };
  }, [open]);

  const finish = () => {
    try { window.localStorage.setItem(SEEN_KEY, "seen"); } catch { /* Optional persistence only. */ }
    setOpen(false);
  };
  const next = () => {
    if (step === slides.length - 1) finish();
    else setStep((current) => Math.min(slides.length - 1, current + 1));
  };
  const back = () => setStep((current) => Math.max(0, current - 1));

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest("[data-intro-swipe-ignore]")) { swipeStartRef.current = null; return; }
    const touch = event.touches[0];
    swipeStartRef.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
  };
  const handleTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    const touch = event.changedTouches[0];
    swipeStartRef.current = null;
    if (!start || !touch || (event.target instanceof Element && event.target.closest("[data-intro-swipe-ignore]"))) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    // Only deliberate horizontal gestures should change pages. Vertical scrolling stays native.
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
    if (dx < 0) setStep((current) => Math.min(slides.length - 1, current + 1));
    else setStep((current) => Math.max(0, current - 1));
  };

  const handleKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    const fromFormControl = event.target instanceof HTMLElement && Boolean(event.target.closest("input, textarea, select, [role=slider]"));
    if (event.key === "Escape") { event.preventDefault(); finish(); }
    if (!fromFormControl && event.key === "ArrowRight") { event.preventDefault(); next(); }
    if (!fromFormControl && event.key === "ArrowLeft") { event.preventDefault(); back(); }
    if (event.key !== "Tab" || !dialogRef.current) return;
    const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled]),a[href]'));
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  };

  if (!open) return null;
  return (
    <div className="veto-intro-backdrop" role="presentation">
      <div className="veto-intro-panel" role="dialog" aria-modal="true" aria-labelledby="veto-intro-title" aria-describedby="veto-intro-description" ref={dialogRef} onKeyDown={handleKeys} onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
        <div className="veto-intro-ambient" aria-hidden="true" />
        <header className="veto-intro-header">
          <div className="veto-intro-brand"><img src="/veto-mark.svg" alt="" /><strong>VETO<span>.</span></strong><span className="veto-intro-header-sub">DECISION INTELLIGENCE</span></div>
          <button className="veto-intro-skip" ref={closeRef} onClick={finish} type="button" aria-label={language === "ru" ? "Пропустить знакомство" : "Skip introduction"}>
            {language === "ru" ? "Пропустить" : "Skip"} <X size={15} />
          </button>
        </header>
        <div className="veto-intro-content">
          <div className="veto-intro-story" key={"story-" + step} aria-live="polite" aria-atomic="true">
            <p className="veto-intro-eyebrow"><span className="veto-intro-eyebrow-dash" />{slide.eyebrow}</p>
            <h2 id="veto-intro-title">{slide.title}<br /><em>{slide.accent}</em></h2>
            <p id="veto-intro-description" className="veto-intro-description">{slide.body}</p>
            <div className="veto-intro-proof"><span className="veto-intro-proof-icon">✦</span><span>{slide.proof}</span><Link to={moduleRoute} onClick={finish} className="veto-intro-open-module">{language === "ru" ? "Открыть раздел" : "Explore module"} <ArrowRight size={14} /></Link></div>
          </div>
          <div className="veto-intro-visual" key={"visual-" + step}>
            {step === 0 ? <Visual /> : step === 1 ? <MarketMiniTerminal asset={sampleAsset} onAssetChange={setSampleAsset} language={language} onInspectRisk={() => setStep(2)} /> : step === 2 ? <RiskMiniFirewall asset={sampleAsset} positionUsd={samplePosition} onPositionChange={setSamplePosition} evidenceReady={sampleEvidenceReady} onEvidenceChange={setSampleEvidenceReady} language={language} /> : <ResearchMiniLab language={language} />}
            <span className="veto-intro-visual-label">{step === 0 ? (language === "ru" ? "Иллюстрация, не рыночные данные" : "Concept image · not market data") : (language === "ru" ? "Интерактивный пример · не реальная торговля" : "Interactive sandbox · never real trading")}</span>
          </div>
        </div>
        <footer className="veto-intro-footer">
          <div className="veto-intro-progress" aria-label={language === "ru" ? "Шаг знакомства" : "Introduction step"}>
            {slides.map((_, index) => (
              <button key={index} type="button" onClick={() => setStep(index)} aria-current={index === step ? "step" : undefined} aria-label={language === "ru" ? "Экран " + (index + 1) : "Slide " + (index + 1)} className={"veto-intro-progress-dot" + (index === step ? " is-active" : "")}>
                <span />
              </button>
            ))}
          </div>
          <div className="veto-intro-actions">
            {step > 0 && <button className="veto-intro-back" type="button" onClick={back}><ArrowLeft size={15} />{language === "ru" ? "Назад" : "Back"}</button>}
            <button className="veto-intro-next" type="button" onClick={next}>
              {step === slides.length - 1 ? slide.destination : language === "ru" ? "Дальше" : "Next"}
              <ArrowRight size={18} />
            </button>
          </div>
          <span className="veto-intro-counter" aria-live="polite">{String(step + 1).padStart(2, "0")} / 04</span>
        </footer>
      </div>
    </div>
  );
}
