import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { VetoChartAiHandoff } from "@/domain/veto-chart-ai-handoff";
import { isMiniKeyboardOccluding } from "@/domain/command-mini-viewport";
import {
  Activity, ArrowLeft, ArrowRight, Bot, BrainCircuit, ChevronRight,
  CandlestickChart, CircleHelp, Globe2, House, Info, LockKeyhole, Radar,
  Shield, ShieldCheck, Sparkles, UserRound,
} from "lucide-react";

import { useI18n } from "@/lib/i18n";
import { VetoMiniBoundary } from "./veto-mini-boundary";
import {
  TELEGRAM_NAV_TABS, WEB_NAV_TABS, commandFeatureEnabled, type CommandSurface,
  type CommandTab,
} from "@/domain/command-mini-policy";



// Dynamic imports preserve the original components while keeping Telegram's
// source-only opening view lean: no crypto market/AI/order code on first paint.
const VetoWorldEye = lazy(async () => {
  // The original Earth/WebGL styles are large and only needed after EYE opens.
  // CSS and renderer are resolved together before rendering the globe.
  const [world] = await Promise.all([
    import("@/components/world/veto-world-eye"),
    import("@/components/world/veto-world-eye.css"),
  ]);
  return { default: world.VetoWorldEye };
});
const GroundedAssistant = lazy(async () => ({ default: (await import("@/components/ai/grounded-assistant")).GroundedAssistant }));
const VetoCommandLive = lazy(async () => ({ default: (await import("./veto-command-live")).VetoCommandLive }));
const VetoCommandDecisionFeed = lazy(async () => ({ default: (await import("./veto-command-live")).VetoCommandDecisionFeed }));
const VetoAutoChart = lazy(async () => ({ default: (await import("./veto-auto-chart")).VetoAutoChart }));
const VetoPocketLive = lazy(async () => ({ default: (await import("./veto-pocket-live")).VetoPocketLive }));
const VetoHomeSnapshot = lazy(async () => ({ default: (await import("./veto-home-snapshot")).VetoHomeSnapshot }));
const SourceAI = lazy(async () => ({ default: (await import("./veto-source-ai")).SourceAI }));
const VetoResearchNotebook = lazy(async () => ({ default: (await import("./veto-research-notebook")).VetoResearchNotebook }));
const VetoPaperScenarioLab = lazy(async () => ({ default: (await import("./veto-paper-scenario-lab")).VetoPaperScenarioLab }));

function LoadingStage({ ru, label }: { ru: boolean; label?: string }) {
  return <div className="vc-stage-loading" role="status" aria-live="polite">
    <span className="vc-stage-loading__ring" aria-hidden="true"/>
    <b>{label || (ru ? "Открываем VETO…" : "Opening VETO…")}</b>
    <small>{ru ? "Подключаем оригинальные компоненты" : "Loading original VETO modules"}</small>
  </div>;
}

const TABS: Record<CommandTab, typeof House> = {
  now: House, live: Activity, signals: Activity, chart: CandlestickChart, eye: Globe2, ai: Sparkles, agent: Bot, me: UserRound,
};

function words(ru: boolean, rus: string, eng: string) { return ru ? rus : eng; }
function SectionHeading({ kicker, title, body }: { kicker: string; title: string; body?: string }) {
  return <header className="vc-section-heading">
    <span className="vc-eyebrow">{kicker}</span>
    <h2>{title}</h2>
    {body ? <p>{body}</p> : null}
  </header>;
}
function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={"vc-card " + className}>{children}</section>;
}

/**
 * Renders only original VETO's server-derived decisions.
 * No client model, invented levels, order APIs, or cached LIVE promotion.
 */
function WebNow({ ru, navigate, onAskAI }: { ru: boolean; navigate: (tab: CommandTab) => void; onAskAI: (symbol: string) => void }) {
  return <VetoMiniBoundary ru={ru}><Suspense fallback={<LoadingStage ru={ru} />}><VetoCommandLive ru={ru} onFeed={() => navigate("signals")} onAI={onAskAI} onEye={() => navigate("eye")}/></Suspense></VetoMiniBoundary>;
}
/**
 * Telegram Command Desk reuses the original VETO source reader and preserves
 * the single, actual WebGL EYE workspace. No fake market or engine status.
 */
function WorldNow({ ru, symbol, onSymbolChange, navigate, onChart, onLive }: {
  ru: boolean; symbol: string; onSymbolChange: (asset: string) => void;
  navigate: (tab: CommandTab) => void;
  onChart: (symbol: string) => void; onLive: (symbol: string) => void;
}) {
  return <div className="vc-home vc-home--command" data-screen="telegram-home">
    <div className="vc-home--command__market">
      <VetoMiniBoundary ru={ru}>
        <Suspense fallback={<LoadingStage ru={ru} label={words(ru,"Открываем паспорт рынка","Opening market passport")}/>}>
          <VetoHomeSnapshot ru={ru} symbol={symbol} onSymbolChange={onSymbolChange} onChart={onChart} onLive={onLive}/>
        </Suspense>
      </VetoMiniBoundary>
    </div>

    <section className="vc-home-hero vc-home-hero--command" aria-label={words(ru,"Главная VETO","VETO home")}>
      <div className="vc-home-orbit" aria-hidden="true">
        <div className="vc-home-orbit__ring vc-home-orbit__ring--outer"/>
        <div className="vc-home-orbit__ring vc-home-orbit__ring--inner"/>
        <div className="vc-home-orbit__center"><img src="/veto-mark.svg" alt="" className="vc-home-orbit__brand" width={66} height={66} draggable={false}/></div>
        <span className="vc-home-orbit__star vc-home-orbit__star--a"/>
        <span className="vc-home-orbit__star vc-home-orbit__star--b"/>
        <span className="vc-home-orbit__crosshair">+</span>
      </div>
      <div className="vc-home-eyebrow">
        <span className="vc-home-brand-line"><span className="vc-home-brand-dot" aria-hidden="true"/> VETO / COMMAND DESK</span>
        <span className="vc-home-preview">{words(ru,"ИССЛЕДОВАНИЯ / ТОЛЬКО ЧТЕНИЕ","RESEARCH / READ ONLY")}</span>
      </div>
      <div className="vc-home-edition">{words(ru,"ОПЕРАТИВНАЯ ПАНЕЛЬ","INTELLIGENCE DESK")} <span> / VETO 2026</span></div>
      <h1>{words(ru,"Что происходит\nс рынком?","What is happening\nin the market?")}</h1>
      <div className="vc-home-hairline" aria-hidden="true"/>
      <p>{words(ru,
        "Последние подтверждённые свечи, структура, источники и инструменты анализа — без выдуманных сигналов.",
        "Verified closed candles, structure, sources and analysis tools — no fabricated signals.")}</p>
      <div className="vc-home-hero__actions-label">
        <span>01 / {words(ru,"ИНСТРУМЕНТЫ","WORKSPACES")}</span>
        <span>CHART / LIVE / EYE</span>
      </div>
      <button className="vc-home-feature" type="button" onClick={() => navigate("chart")}>
        <span className="vc-home-feature-icon"><CandlestickChart size={27}/><span className="vc-home-feature-grid" aria-hidden="true"/></span>
        <span className="vc-home-feature-copy">
          <small>VETO / AUTO CHART <span className="vc-feature-index">01—06</span></small>
          <strong>{words(ru,"Разобрать движение","Examine the move")}</strong>
          <em>{words(ru,"Свечи · EMA / RSI · Зоны · Fibonacci","Candles · EMA / RSI · Zones · Fibonacci")}</em>
        </span>
        <ArrowRight size={19}/>
      </button>
      <div className="vc-home--command__quick">
        <button className="vc-home-live-entry" type="button" onClick={() => navigate("live")}>
          <span className="vc-home-live-entry__icon"><Activity size={18}/></span>
          <span><strong>VETO LIVE</strong><small>{words(ru,"Проверить свечи","Check observations")}</small></span>
          <ArrowRight size={16}/>
        </button>
        <button className="vc-home-live-entry vc-home-eye-entry" type="button" onClick={() => navigate("eye")}>
          <span className="vc-home-live-entry__icon"><Globe2 size={18}/></span>
          <span><strong>VETO EYE</strong><small>{words(ru,"Наш настоящий глобус","Original WebGL globe")}</small></span>
          <ArrowRight size={16}/>
        </button>
      </div>
      <div className="vc-home-hero-foot">
        <span><ShieldCheck size={14}/>{words(ru,"Проверяемые источники","Source-backed")}</span>
        <span>{words(ru,"Без реальных ордеров","No live orders")}</span>
      </div>
    </section>

    <section className="vc-home-terminal" aria-label={words(ru,"Паспорт источников","Source passport")}>
      <div className="vc-home-terminal__header">
        <span className="vc-home-terminal__eyebrow"><Activity size={16}/> SOURCE INTELLIGENCE</span>
        <span className="vc-home-terminal__mode">READ ONLY / NO ORDERS</span>
      </div>
      <div className="vc-home-terminal__body">
        <div className="vc-home-terminal__primary">
          <strong>{words(ru,"Что мы действительно знаем?","What do we actually know?")}</strong>
          <p>{words(ru,
            "HYPERLIQUID предоставляет закрытые свечи для наблюдения. Анализ Chart вычисляет уровни и индикаторы; VETO Core не объявляется активным без независимой проверки.",
            "HYPERLIQUID supplies completed candles for research. Chart computes levels and indicators; VETO Core stays unverified until independently checked.")}</p>
        </div>
        <div className="vc-home-terminal__health">
          <div><span className="vc-home-terminal__dot"/><span>HYPERLIQUID</span><b>{words(ru,"ПО ЗАПРОСУ","ON DEMAND")}</b></div>
          <div><span className="vc-home-terminal__dot"/><span>VETO CORE</span><b>{words(ru,"НЕ ПОДТВЕРЖДЁН","UNVERIFIED")}</b></div>
        </div>
      </div>
      <button type="button" className="vc-home-terminal__open" onClick={() => navigate("live")}>
        {words(ru,"Открыть проверку рынка","Open market verification")} <ArrowRight size={16}/>
      </button>
    </section>

    <div className="vc-home-section">
      <div className="vc-home-section-title">
        <span><i>02 / </i>{words(ru,"Инструменты аналитика","Research workspaces")}</span>
        <small>{words(ru,"Никаких дубликатов","No duplicate modules")}</small>
      </div>
      <div className="vc-home-grid">
        <button className="vc-home-module vc-home-module--ai" type="button" onClick={() => navigate("ai")}>
          <span className="vc-home-module-icon"><BrainCircuit size={23}/></span>
          <strong>VETO AI</strong>
          <small>{words(ru,"Проверить объяснение по источникам","Source-backed explanations")}</small>
          <span className="vc-home-module-open">{words(ru,"Открыть","Open")}<ArrowRight size={14}/></span>
        </button>
        <button className="vc-home-module vc-home-module--agent" type="button" onClick={() => navigate("agent")}>
          <span className="vc-home-module-icon"><Bot size={23}/></span>
          <strong>VETO AGENT</strong>
          <small>{words(ru,"Дневник гипотез и сценарии риска","Research notebook and risk scenarios")}</small>
          <span className="vc-home-module-open">{words(ru,"Открыть","Open")}<ArrowRight size={14}/></span>
        </button>
      </div>
    </div>

    <div className="vc-home-status" role="status">
      <span className="vc-home-status-icon"><ShieldCheck size={18}/></span>
      <div><b>{words(ru,"LIVE и рекомендации требуют проверки источников","LIVE and recommendations require verified sources")}</b>
        <p>{words(ru,
          "Цена закрытия свечи — не цена входа. История, индикаторы и наблюдения не доказывают будущую прибыль и не разрешают сделки.",
          "A completed candle close is not an entry quote. History and technical readings do not predict profits or authorize trades.")}</p>
      </div>
    </div>
  </div>;
}
function WebSignals({ ru }: { ru: boolean }) {
  return <VetoMiniBoundary ru={ru}><Suspense fallback={<LoadingStage ru={ru} />}><VetoCommandDecisionFeed ru={ru}/></Suspense></VetoMiniBoundary>;
}
function RestrictedSignals({ ru }: { ru: boolean }) {
  return <><SectionHeading kicker="VETO / INTELLIGENCE" title={words(ru, "Наблюдать, не торговать.", "Observe, not trade.")}
    body={words(ru, "Функции криптосигналов не включены в Telegram-версию.", "Crypto signal features are not enabled in the Telegram edition.")}/>
    <Card className="vc-lock-card"><LockKeyhole size={29}/><h3>{words(ru, "Торговый раздел недоступен", "Trading section unavailable")}</h3>
      <p>{words(ru, "Эта версия сфокусирована на публичной информации VETO Eye и проверяемых источниках.", "This edition focuses on VETO Eye's public intelligence and verifiable sources.")}</p></Card></>;
}
function OriginalEye({ ru, surface }: { ru: boolean; surface: CommandSurface }) {
  return <>
    <div className="vc-original-eye veto-client-shell"><VetoMiniBoundary ru={ru}><Suspense fallback={<LoadingStage ru={ru} label={words(ru, "Готовим глобус VETO Eye", "Preparing VETO Eye")} />}><VetoWorldEye ru={ru} symbol="BTC" decisionCurrent={false} decisionLabel="" publicMode worldOnly={surface === "TELEGRAM"} compactLayout /></Suspense></VetoMiniBoundary></div>
    {surface === "WEB" ? <div className="vc-original-deep-links">
      <a className="vc-highlight-link" href="/gods-eye"><Radar size={18}/>{words(ru, "Оригинальный God’s Eye — торговая аналитика", "Original God’s Eye — market analytics")}<ChevronRight size={16}/></a>
      <a className="vc-highlight-link" href="/intelligence"><BrainCircuit size={18}/>{words(ru, "Оригинальный Financial Intelligence", "Original Financial Intelligence")}<ChevronRight size={16}/></a>
    </div> : null}
    <p className="vc-under-note"><ShieldCheck size={15}/>{words(ru, "Наблюдаемые события не доказывают причинную связь с изменением цен.", "Observed world events do not prove a causal link to price movements.")}</p></>;
}
function Agent({ ru, surface, currentSymbol }: { ru: boolean; surface: CommandSurface; currentSymbol: string }) {
  return <><SectionHeading kicker="VETO / RESEARCH LAB"
    title={words(ru, "Лаборатория VETO", "VETO Research Lab")}
    body={words(ru,
      "Проверка собственных гипотез без торговых разрешений. Исследовательские заметки и расчёты не заменяют оригинальный Decision Engine.",
      "Explore your own hypotheses without trade authority. Research notes and scenario calculations are not the original Decision Engine.")}/>
    {surface === "TELEGRAM" ? <VetoMiniBoundary ru={ru}><Suspense fallback={<LoadingStage ru={ru} label={words(ru, "Открываем дневник исследований", "Loading research notebook")} />}><VetoResearchNotebook ru={ru} currentSymbol={currentSymbol}/></Suspense></VetoMiniBoundary> :
      <><VetoMiniBoundary ru={ru}><Suspense fallback={<LoadingStage ru={ru} label={words(ru, "Открываем лабораторию сценариев", "Loading scenario lab")} />}><VetoPaperScenarioLab ru={ru}/></Suspense></VetoMiniBoundary>
        <a className="vc-highlight-link" href="/paper-trading"><Bot size={18}/>{words(ru, "Оригинальная лаборатория Paper Trading", "Original Paper Trading Lab")}<ChevronRight size={17}/></a></>}
    <Card className="vc-agent-card vc-agent-card--compact">
      <div className="vc-agent-shield"><Shield size={26}/></div>
      <span className="vc-eyebrow">EXECUTION AUTHORITY</span>
      <h3>LOCKED</h3><p>{words(ru,
        "Реальные ордера и автономные агенты здесь отключены. Данные этой лаборатории не отправляются на биржу.",
        "Real orders and autonomous agents are disabled. Nothing in this lab is sent to an exchange.")}</p>
      <div className="vc-agent-stats"><span><ShieldCheck size={15}/> READ ONLY</span><span><LockKeyhole size={15}/> NO ORDERS</span></div>
    </Card>
    <div className="vc-under-note"><CircleHelp size={15}/>{words(ru,
      "Для настоящего исполнения потребуются отдельная авторизация биржи, серверные проверки и контроль риска.",
      "Live execution requires separate exchange authorization, server-side verification and risk controls.")}</div>
  </>;
}
function MyVeto({ ru, surface }: { ru: boolean; surface: CommandSurface }) {
  return <><SectionHeading kicker="VETO / ACCOUNT" title={words(ru, "Мой VETO", "My VETO")}
    body={words(ru, "Ваша персональная среда. Пока без неподтверждённой авторизации Telegram и фиктивных подписок.", "Your personal space. No unverified Telegram identity or fictitious subscriptions.")}/>
    <Card className="vc-me-card"><div className="vc-me-avatar"><UserRound size={26}/></div><div><b>{words(ru, "Гостевой просмотр", "Guest viewing")}</b><p>{words(ru, "Личные данные не подключены", "Personal data not connected")}</p></div></Card>
    {surface === "WEB" ? <>
      <a className="vc-settings-link" href="/auth"><ShieldCheck size={18}/>{words(ru, "Войти в оригинальный My VETO", "Sign into original My VETO")}<ChevronRight size={17}/></a>
      <a className="vc-settings-link" href="/connections"><Activity size={18}/>{words(ru, "Подключения только для чтения", "Read-only connections")}<ChevronRight size={17}/></a>
    </> : <Card className="vc-restricted"><LockKeyhole size={17}/><p>{words(ru, "Подключение аккаунта появится после серверной проверки Telegram initData и контроля доступа.", "Account linking requires server-side Telegram initData verification and access control.")}</p></Card>}
    <Card className="vc-risk-note"><Info size={17}/><p>{words(ru, "Не передавайте API-ключи, seed-фразы или пароли в чате. Эта версия не собирает секреты.", "Never enter API keys, seed phrases or passwords in chat. This version does not collect secrets.")}</p></Card>
  </>;
}

export function VetoCommandMini({ surface }: { surface: CommandSurface }) {
  const [tab, setTab] = useState<CommandTab>("now");
  const [aiQuestion, setAiQuestion] = useState<string | undefined>(undefined);
  const [keyboardOpen,setKeyboardOpen] = useState(false);
  const [aiChartEvidence,setAiChartEvidence]=useState<VetoChartAiHandoff|null>(null);
  const [aiHandoffId,setAiHandoffId]=useState(0);
  const [chartSymbol, setChartSymbol] = useState("BTC");
  const [chartJumpRevision,setChartJumpRevision]=useState(0);
  const [liveJumpRevision,setLiveJumpRevision]=useState(0);
  const [chartVisited, setChartVisited] = useState(false);
  const [liveVisited, setLiveVisited] = useState(false);
  const [aiVisited, setAiVisited] = useState(false);
  const [agentVisited, setAgentVisited] = useState(false);
  const tabHistory=useRef<CommandTab[]>([]);
  const { locale } = useI18n();
  const ru = locale === "ru";
  // Telegram input mode: suppress the dock only when the on-screen keyboard
  // actually occludes the viewport. An external keyboard or focused desktop
  // input must not remove the navigation.
  useEffect(()=>{
    if(surface!=="TELEGRAM")return;
    let baselineHeight=Math.max(window.innerHeight,window.visualViewport?.height??0);
    let baselineWidth=window.innerWidth;
    const measure=()=>{
      const vp=window.visualViewport;
      const width=window.innerWidth;
      // New Fold posture / rotation: discard the prior viewport baseline.
      if(Math.abs(width-baselineWidth)>64){
        baselineWidth=width;
        baselineHeight=Math.max(window.innerHeight,vp?.height??0);
      }
      const focused=document.activeElement;
      const editing=focused instanceof HTMLElement &&
        (focused.isContentEditable ||
          focused.matches('input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]), textarea, select'));
      if(!editing)baselineHeight=Math.max(baselineHeight,window.innerHeight,vp?.height??0);
      setKeyboardOpen(isMiniKeyboardOccluding({
        editing,layoutHeight:window.innerHeight,visualHeight:vp?.height??window.innerHeight,
        offsetTop:vp?.offsetTop??0,baselineHeight,
      }));
    };
    measure();
    window.addEventListener("resize",measure);
    window.visualViewport?.addEventListener("resize",measure);
    window.visualViewport?.addEventListener("scroll",measure);
    document.addEventListener("focusin",measure);
    document.addEventListener("focusout",measure);
    return ()=>{
      window.removeEventListener("resize",measure);
      window.visualViewport?.removeEventListener("resize",measure);
      window.visualViewport?.removeEventListener("scroll",measure);
      document.removeEventListener("focusin",measure);
      document.removeEventListener("focusout",measure);
    };
  },[surface]);
  const trading = commandFeatureEnabled(surface, "CRYPTO_DECISIONS");
  // Six tabs per surface. Telegram exposes read-only auto chart in place of
  // unavailable signal feed; original web feed and navigation stay intact.
  const tabs = surface === "TELEGRAM" ? TELEGRAM_NAV_TABS : WEB_NAV_TABS;
  const labels: Record<CommandTab, string> = {
    now: words(ru, "Домой", "Home"), live: "LIVE", signals: words(ru, "Лента", "Feed"), chart: words(ru,"Чарт","Chart"), eye: "EYE",
    ai: "VETO AI", agent: "AGENT", me: words(ru, "Я", "Me"),
  };
  const openAIFor = (symbol: string,chartEvidence?:VetoChartAiHandoff) => {
    setAiHandoffId(id=>id+1);
    setAiChartEvidence(chartEvidence??null);
    setAiQuestion(chartEvidence?
      (ru
        ? "Объясни структуру закрытых свечей, EMA, RSI и ATR для "+symbol+". Это не запрос торгового допуска."
        : "Explain completed-candle structure, EMA, RSI and ATR for "+symbol+". This is not a trade approval request.")
      :(ru
        ? "Разбери публикации оригинального VETO для "+symbol+". Без выдуманных входов."
        : "Explain original VETO publications for "+symbol+". Do not invent entries."));
    navigate("ai");
  };
  const goBack=useCallback(()=>{
    const previous=tabHistory.current.pop()??"now";
    if(previous==="chart")setChartVisited(true);
    if(previous==="live")setLiveVisited(true);
    if(previous==="ai")setAiVisited(true);
    if(previous==="agent")setAgentVisited(true);
    setTab(previous);
    if(typeof window!=="undefined")window.scrollTo({top:0,behavior:"auto"});
  },[]);
  const navigate = (next: CommandTab) => {
    if(next===tab)return;
    // Selecting HOME resets internal tab history; Back is never an exit trap.
    if(next==="now")tabHistory.current=[];
    else tabHistory.current=[...tabHistory.current.slice(-11),tab];
    if (next === "chart") setChartVisited(true);
    if (next === "live") setLiveVisited(true);
    if (next === "ai") setAiVisited(true);
    if (next === "agent") setAgentVisited(true);
    setTab(next);
    if(typeof window!=="undefined")window.scrollTo({top:0,behavior:"auto"});
  };
  useEffect(()=>{
    if(surface!=="TELEGRAM")return;
    const handleBack=()=>goBack();
    const attach=()=>{
      const button=window.Telegram?.WebApp?.BackButton;
      if(!button)return;
      button.offClick?.(handleBack);
      button.onClick?.(handleBack);
      if(tab==="now")button.hide?.();
      else button.show?.();
    };
    attach();
    window.addEventListener("veto:telegram-sdk-ready",attach);
    return ()=>{
      window.removeEventListener("veto:telegram-sdk-ready",attach);
      window.Telegram?.WebApp?.BackButton?.offClick?.(handleBack);
    };
  },[surface,tab,goBack]);
  return <div className="vc-mini" data-veto-surface={surface} data-keyboard-open={keyboardOpen ? "true" : "false"}>
    <div className="vc-frame">
      <header className="vc-header">
        <div className="vc-logo"><span className="vc-mark" aria-label="VETO">
          <img src="/veto-mark.svg" alt="" className="vc-mark__asset" width={40} height={40} draggable={false}/></span>
          <div><strong>{surface === "TELEGRAM" ? "VETO" : <>VETO <em>COMMAND</em></>}</strong>
            <small>{surface === "TELEGRAM" ? "INTELLIGENCE / MINI APP" : "INTELLIGENCE BEFORE EXECUTION"}</small></div>
        </div>
        <div className="vc-header-right">
          {surface === "TELEGRAM" ? <span className="vc-header-mode"><span aria-hidden="true"/>{words(ru,"ТОЛЬКО ЧТЕНИЕ","READ ONLY")}</span> : null}
          <span className="vc-channel">{surface === "TELEGRAM" ? "TG" : "WEB"}</span>
          <button type="button" aria-label={words(ru, "Мой VETO", "My VETO")} onClick={() => navigate("me")}><UserRound size={20}/></button>
        </div>
      </header>
      <main className="vc-main" id="vc-main">
        {surface === "TELEGRAM" && tab !== "now" ? <div className="vc-workspace-intro">
          <button type="button" className="vc-workspace-intro__back" aria-label={words(ru,"Назад","Back")} onClick={goBack}><ArrowLeft size={17}/></button>
          <span className="vc-workspace-intro__kicker">VETO / {tab === "live" ? "02" : tab === "chart" ? "01" : tab === "eye" ? "03" : tab === "ai" ? "04" : tab === "agent" ? "05" : "06"}</span>
          <span className="vc-workspace-intro__name">{labels[tab]}</span>
          <span className="vc-workspace-intro__lock"><ShieldCheck size={12}/>{words(ru,"без ордеров","no orders")}</span>
        </div> : null}
        {tab === "now" ? (trading ? <WebNow ru={ru} navigate={navigate} onAskAI={openAIFor}/> : <WorldNow ru={ru} symbol={chartSymbol} onSymbolChange={setChartSymbol} navigate={navigate}
          onChart={asset => {
            setChartSymbol(asset);setChartJumpRevision(x=>x+1);navigate("chart");
          }}
          onLive={asset => {
            setChartSymbol(asset);setLiveJumpRevision(x=>x+1);navigate("live");
          }}/>) : null}
        {surface === "TELEGRAM" && (tab === "live" || liveVisited) ?
          <div hidden={tab !== "live"}>
            <VetoMiniBoundary ru={ru}><Suspense fallback={<LoadingStage ru={ru} label={words(ru,"Проверяем источник рынка","Checking market source")} />}>
              <VetoPocketLive ru={ru} initialSymbol={chartSymbol} selectionRevision={liveJumpRevision}
                active={tab === "live"} onSymbolChange={setChartSymbol} onChart={asset => {
                  setChartSymbol(asset);setChartJumpRevision(x=>x+1);navigate("chart");
                }}/>
            </Suspense></VetoMiniBoundary>
          </div> : null}
        {tab === "signals" ? (trading ? <WebSignals ru={ru}/> : <RestrictedSignals ru={ru}/>) : null}
        {(tab === "chart" || (surface === "TELEGRAM" && chartVisited)) && commandFeatureEnabled(surface,"PUBLIC_CHART") ?
          <div hidden={tab !== "chart"}>
            <VetoMiniBoundary ru={ru}><Suspense fallback={<LoadingStage ru={ru} label={words(ru,"Загружаем умный график","Loading auto chart")} />}>
              <VetoAutoChart ru={ru} initialSymbol={chartSymbol} selectionRevision={chartJumpRevision}
                active={tab === "chart"} onAskAI={openAIFor}
                {...(surface==="TELEGRAM"?{onOpenLive:(asset:string) => {
                  setChartSymbol(asset);setLiveJumpRevision(x=>x+1);navigate("live");
                },onSymbolChange:setChartSymbol}:{})}/>
            </Suspense></VetoMiniBoundary>
          </div> : null}
        {tab === "eye" ? <OriginalEye ru={ru} surface={surface}/> : null}
        {tab === "ai" && trading ? <div className="vc-original-ai">
          <SectionHeading kicker="VETO / ORIGINAL AI" title="VETO AI" body={words(ru, "Оригинальная система объяснений решений из Decision Command. Ответы ограничены проверенными данными; это не новый LLM.", "The original Decision Command assistant, based on observed evidence. This is not a newly connected LLM.")}/>
          <VetoMiniBoundary ru={ru}><Suspense fallback={<LoadingStage ru={ru} label={words(ru, "Загружаем VETO AI", "Loading VETO AI")} />}><GroundedAssistant compact {...(aiQuestion ? { initialQuestion: aiQuestion } : {})} /></Suspense></VetoMiniBoundary>
        </div> : null}
        {!trading && (tab === "ai" || aiVisited) ? <div hidden={tab !== "ai"}>
          <VetoMiniBoundary ru={ru}><Suspense fallback={<LoadingStage ru={ru} label={words(ru,"Загружаем источники VETO AI","Loading VETO AI sources")} />}><SourceAI ru={ru} active={tab === "ai"} initialQuestion={aiQuestion}
            initialQuestionRevision={aiHandoffId} initialChartEvidence={aiChartEvidence}
            onOpenChart={asset=>{
              setChartSymbol(asset);setChartJumpRevision(x=>x+1);navigate("chart");
            }}/></Suspense></VetoMiniBoundary>
        </div> : null}
        {tab === "agent" || agentVisited ? <div hidden={tab !== "agent"}><Agent ru={ru} surface={surface} currentSymbol={chartSymbol}/></div> : null}
        {tab === "me" ? <MyVeto ru={ru} surface={surface}/> : null}
        <div className="vc-footer">{surface === "TELEGRAM" ? "VETO INTELLIGENCE" : "VETO COMMAND"} <span>·</span> {words(ru, "Информация, не гарантия результата", "Information, not a guarantee of performance")}</div>
      </main>
      <nav className="vc-nav" aria-label={words(ru, "Разделы", "Navigation")}>
        {tabs.map(name => { const Icon = TABS[name]; return <button type="button" key={name} className={tab === name ? "active" : ""} aria-current={tab === name ? "page" : undefined}
          aria-label={labels[name]} onClick={() => navigate(name)}>
            <span className="vc-nav__icon"><Icon size={21} strokeWidth={tab === name ? 2.2 : 1.8}/></span><span>{labels[name]}</span>
          </button>; })}
      </nav>
    </div>
  </div>;
}
