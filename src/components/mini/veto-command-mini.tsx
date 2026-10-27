import { lazy, Suspense, useMemo, useState, type ReactNode } from "react";
import {
  Activity, ArrowRight, Bot, BrainCircuit, ChevronRight,
  CandlestickChart, CircleHelp, ExternalLink, Globe2, House, Info, LockKeyhole, Radar,
  Search, Shield, ShieldCheck, Sparkles, UserRound,
} from "lucide-react";

import { useWorldEvents, eventMarketResearchLens } from "@/components/world/use-world-events";


import { useI18n } from "@/lib/i18n";
import {
  TELEGRAM_NAV_TABS, WEB_NAV_TABS, commandFeatureEnabled, type CommandSurface,
  type CommandTab,
} from "@/domain/command-mini-policy";
import "@/components/world/veto-world-eye.css";


// Dynamic imports preserve the original components while keeping Telegram's
// source-only opening view lean: no crypto market/AI/order code on first paint.
const VetoWorldEye = lazy(async () => ({ default: (await import("@/components/world/veto-world-eye")).VetoWorldEye }));
const GroundedAssistant = lazy(async () => ({ default: (await import("@/components/ai/grounded-assistant")).GroundedAssistant }));
const VetoCommandLive = lazy(async () => ({ default: (await import("./veto-command-live")).VetoCommandLive }));
const VetoCommandDecisionFeed = lazy(async () => ({ default: (await import("./veto-command-live")).VetoCommandDecisionFeed }));
const VetoAutoChart = lazy(async () => ({ default: (await import("./veto-auto-chart")).VetoAutoChart }));
const VetoPocketLive = lazy(async () => ({ default: (await import("./veto-pocket-live")).VetoPocketLive }));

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
function observedTime(time: number | null, ru: boolean) {
  if (!time || !Number.isFinite(time)) return words(ru, "Неизвестно", "Unknown");
  return new Date(time).toLocaleString(ru ? "ru-RU" : "en-US", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}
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
  return <Suspense fallback={<LoadingStage ru={ru} />}><VetoCommandLive ru={ru} onFeed={() => navigate("signals")} onAI={onAskAI} onEye={() => navigate("eye")}/></Suspense>;
}
/**
 * Telegram-only hub. No market/world data fetch runs on the opening screen.
 * EYE, AI and charts own their heavy data modules and load on explicit tap.
 */
function WorldNow({ ru, navigate }: { ru: boolean; navigate: (tab: CommandTab) => void }) {
  return <div className="vc-home" data-screen="telegram-home">
    <section className="vc-home-hero" aria-label={words(ru, "Главная VETO", "VETO home")}>
      <div className="vc-home-eyebrow">
        <span>VETO / INTELLIGENCE OS</span>
        <span className="vc-home-preview">{words(ru, "ПРЕДПРОСМОТР", "PREVIEW")}</span>
      </div>
      <h1>{words(ru, "Видеть больше.\nПонимать глубже.", "See beyond.\nUnderstand more.")}</h1>
      <p>{words(ru,
        "Рынок, данные и исследования VETO в одном пространстве. Выбирай инструмент — без лишних панелей и повторов.",
        "Market observations, data and VETO research in one focused space. Open the tool you need, without duplicated panels.")}</p>
      <button className="vc-home-feature" type="button" onClick={() => navigate("chart")}>
        <span className="vc-home-feature-icon"><CandlestickChart size={27}/></span>
        <span className="vc-home-feature-copy"><small>VETO / AUTO CHART</small>
          <strong>{words(ru,"Автоанализ графиков","Automatic chart analysis")}</strong>
          <em>{words(ru,"Свечи · Тренды · Уровни · Fibonacci","Candles · Trends · Levels · Fibonacci")}</em>
        </span>
        <ArrowRight size={19}/>
      </button>
      <button type="button" className="vc-home-live-entry" onClick={() => navigate("live")}>
        <span className="vc-home-live-entry__icon"><Activity size={18}/></span>
        <span><strong>VETO LIVE</strong>
          <small>{words(ru,"Рынок по проверенным закрытым свечам. Реальная цена исполнения не заявляется.",
            "Verified closed-candle market observations. Not an executable live quote.")}</small></span>
        <ArrowRight size={16}/>
      </button>
      <div className="vc-home-hero-foot">
        <span><ShieldCheck size={14}/>{words(ru, "Исследования по данным", "Evidence-based research")}</span>
        <span>{words(ru, "Без реальных ордеров", "No live orders")}</span>
      </div>
    </section>

    <div className="vc-home-section">
      <div className="vc-home-section-title"><span>{words(ru, "Пространство VETO", "Explore VETO")}</span>
        <small>{words(ru, "Каждый инструмент — отдельно", "Dedicated workspaces")}</small></div>
      <div className="vc-home-grid">
        <button type="button" className="vc-home-module" onClick={() => navigate("eye")}>
          <span className="vc-home-module-icon"><Globe2 size={23}/></span>
          <strong>VETO EYE</strong>
          <small>{words(ru,"Глобус, события и проверяемые источники","Interactive Earth and source-based observations")}</small>
          <span className="vc-home-module-open">{words(ru,"Открыть","Open")}<ArrowRight size={14}/></span>
        </button>
        <button type="button" className="vc-home-module" onClick={() => navigate("ai")}>
          <span className="vc-home-module-icon"><BrainCircuit size={23}/></span>
          <strong>VETO AI</strong>
          <small>{words(ru,"Объяснение данных и доступных исследований","Explain observed data and available research")}</small>
          <span className="vc-home-module-open">{words(ru,"Открыть","Open")}<ArrowRight size={14}/></span>
        </button>
      </div>
      <button type="button" className="vc-home-agent" onClick={() => navigate("agent")}>
        <span className="vc-home-agent-icon"><Bot size={21}/></span>
        <span><b>VETO AGENT</b>
          <small>{words(ru,"Контроль рисков и возможности агента — без включённых ордеров",
            "Risk controls and agent capabilities — no live orders enabled")}</small>
        </span>
        <ArrowRight size={17}/>
      </button>
    </div>

    <div className="vc-home-status" role="status">
      <span className="vc-home-status-icon"><Activity size={18}/></span>
      <div><b>{words(ru,"LIVE и рекомендации — только после проверки источников",
        "LIVE and recommendations require verified sources")}</b>
        <p>{words(ru,
          "Мы не называем данные живыми, пока инфраструктура и оригинальный Decision Engine не подтверждают их актуальность. Случайных LONG/SHORT здесь нет.",
          "No LIVE label until the infrastructure and original Decision Engine verify freshness. No invented LONG/SHORT signals.")}</p>
      </div>
    </div>
  </div>;
}
function WebSignals({ ru }: { ru: boolean }) {
  return <Suspense fallback={<LoadingStage ru={ru} />}><VetoCommandDecisionFeed ru={ru}/></Suspense>;
}
function RestrictedSignals({ ru }: { ru: boolean }) {
  return <><SectionHeading kicker="VETO / INTELLIGENCE" title={words(ru, "Наблюдать, не торговать.", "Observe, not trade.")}
    body={words(ru, "Функции криптосигналов не включены в Telegram-версию.", "Crypto signal features are not enabled in the Telegram edition.")}/>
    <Card className="vc-lock-card"><LockKeyhole size={29}/><h3>{words(ru, "Торговый раздел недоступен", "Trading section unavailable")}</h3>
      <p>{words(ru, "Эта версия сфокусирована на публичной информации VETO Eye и проверяемых источниках.", "This edition focuses on VETO Eye's public intelligence and verifiable sources.")}</p></Card></>;
}
function OriginalEye({ ru, surface }: { ru: boolean; surface: CommandSurface }) {
  return <>
    <div className="vc-original-eye veto-client-shell"><Suspense fallback={<LoadingStage ru={ru} label={words(ru, "Готовим глобус VETO Eye", "Preparing VETO Eye")} />}><VetoWorldEye ru={ru} symbol="BTC" decisionCurrent={false} decisionLabel="" publicMode worldOnly={surface === "TELEGRAM"} compactLayout /></Suspense></div>
    {surface === "WEB" ? <div className="vc-original-deep-links">
      <a className="vc-highlight-link" href="/gods-eye"><Radar size={18}/>{words(ru, "Оригинальный God’s Eye — торговая аналитика", "Original God’s Eye — market analytics")}<ChevronRight size={16}/></a>
      <a className="vc-highlight-link" href="/intelligence"><BrainCircuit size={18}/>{words(ru, "Оригинальный Financial Intelligence", "Original Financial Intelligence")}<ChevronRight size={16}/></a>
    </div> : null}
    <p className="vc-under-note"><ShieldCheck size={15}/>{words(ru, "Наблюдаемые события не доказывают причинную связь с изменением цен.", "Observed world events do not prove a causal link to price movements.")}</p></>;
}
function SourceAI({ ru }: { ru: boolean }) {
  const [input, setInput] = useState("");
  const [question, setQuestion] = useState("");
  const { events, feeds, refreshing } = useWorldEvents();
  const ready = feeds.some(f => f.state === "ready");
  const latest = events[0] ?? null;
  const result = useMemo(() => {
    if (!question) return null;
    const lower = question.toLowerCase();
    if (/btc|eth|sol|buy|sell|long|short|куп|прод|вход|прибыл|профит|торгов|сигнал/i.test(lower)) {
      return words(ru,
        "Telegram-версия не выпускает торговые рекомендации. Я могу объяснить источники и мировые наблюдения VETO Eye.",
        "Telegram edition does not issue trade recommendations. I can explain VETO Eye's sources and world observations.");
    }
    if (!ready) return words(ru, "Официальные источники сейчас недоступны. Я не буду придумывать события.", "Official feeds are unavailable, so I will not fabricate observations.");
    if (!latest) return words(ru, "В источниках нет событий за выбранное окно. Это не прогноз спокойного рынка.", "No recent events were returned. This is not a forecast of calm markets.");
    if (/риск|risk|зачем|почему|влиян|impact|знач/i.test(lower)) {
      return words(ru, "Исследовательская гипотеза, не установленная причина: ", "Research context, not established causation: ") +
        eventMarketResearchLens(latest.category, ru) +
        words(ru, ". Актуальное наблюдение: ", ". Latest observation: ") + latest.title +
        ". " + latest.source + ", " + observedTime(latest.observedAt, ru) + ".";
    }
    if (/источ|source|провер|verify/i.test(lower)) {
      return words(ru, "VETO Eye использует официальные NASA EONET и USGS. Последняя доступная запись: ", "VETO Eye uses official NASA EONET and USGS feeds. Latest record: ") +
        latest.title + ". " + latest.source + ", " + observedTime(latest.observedAt, ru) + ".";
    }
    return words(ru, "Из проверенного публичного источника: ", "From verified public source: ") +
      latest.title + ". " + latest.source + ", " + observedTime(latest.observedAt, ru) +
      words(ru, ". Это краткая справка по данным, а не ответ большой языковой модели.", ". This is a source-bound explanation, not a language-model completion.");
  }, [question, ready, latest, ru]);
  return <>
    <SectionHeading kicker="VETO / AI" title={words(ru, "Спроси VETO", "Ask VETO")}
      body={words(ru, "В Telegram доступна ограниченная, основанная на источниках система объяснений. Полный оригинальный VETO AI работает в веб-версии.", "Telegram offers bounded, source-based explanations. The original full VETO AI is available on the web edition.")}/>
    <Card className="vc-ai-card">
      <div className="vc-ai-avatar"><BrainCircuit size={22}/></div>
      <div className="vc-ai-message"><b>VETO AI / SOURCE MODE</b>
        <p>{words(ru, "Я работаю с проверяемыми сведениями VETO Eye. Что ты хочешь узнать о наблюдаемых событиях?", "I use verifiable VETO Eye observations. What would you like to know about world events?")}</p>
      </div>
      {question ? <><div className="vc-ai-user">{question}</div><div className="vc-ai-message"><b>VETO AI</b><p>{result}</p>
        {ready && latest ? <a href={latest.sourceUrl} target="_blank" rel="noopener noreferrer">{latest.source} <ExternalLink size={13}/></a> : null}</div></> : null}
      {!ready && !refreshing ? <p className="vc-under-note"><Info size={14}/>{words(ru, "Оба источника недоступны.", "Both sources are unavailable.")}</p> : null}
      <div className="vc-ai-suggestions">
        {[words(ru, "Какие события сейчас?", "Latest world events?"), words(ru, "Почему это важно?", "Why could this matter?"), words(ru, "Какие источники?", "Which sources?")].map(q =>
          <button key={q} type="button" onClick={() => { setQuestion(q); setInput(""); }}>{q}</button>)}
      </div>
      <form className="vc-ai-form" onSubmit={e => { e.preventDefault(); if (input.trim()) { setQuestion(input.trim().slice(0, 300)); setInput(""); } }}>
        <Search size={18}/><input value={input} maxLength={300} onChange={e => setInput(e.target.value)} aria-label={words(ru, "Вопрос VETO", "Ask VETO")}
          placeholder={words(ru, "Спроси об источниках и событиях...", "Ask about sources and events...")}/>
        <button type="submit" disabled={!input.trim()} aria-label={words(ru, "Отправить", "Send")}><ArrowRight size={19}/></button>
      </form>
    </Card>
  </>;
}
function Agent({ ru, surface }: { ru: boolean; surface: CommandSurface }) {
  return <><SectionHeading kicker="VETO / AGENT" title={words(ru, "Контроль прежде действия.", "Control before action.")}
    body={words(ru, "Виртуальные агенты и реальная торговля не активируются автоматически в новом интерфейсе.", "Paper agents and live trading are not automatically activated by this interface.")}/>
    <Card className="vc-agent-card"><div className="vc-agent-shield"><Shield size={34}/></div><span className="vc-eyebrow">EXECUTION AUTHORITY</span>
      <h3>LOCKED</h3><p>{words(ru, "Ни один ордер не может быть отправлен через эту версию. Защитные правила оригинального VETO не изменены.", "This version cannot send any order. Original VETO safety gates remain unchanged.")}</p>
      <div className="vc-agent-stats"><span><ShieldCheck size={15}/> READ ONLY</span><span><LockKeyhole size={15}/> NO ORDERS</span></div>
    </Card>
    {surface === "WEB" ? <a className="vc-highlight-link" href="/paper-trading"><Bot size={18}/>{words(ru, "Оригинальная лаборатория Paper Trading", "Original Paper Trading Lab")}<ChevronRight size={17}/></a> : null}
    <div className="vc-under-note"><CircleHelp size={15}/>{words(ru, "Реальная торговля потребует отдельной авторизации биржи, серверного контроля и проверки безопасности.", "Live trading requires separate exchange authorization, server-side policy and security validation.")}</div>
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
  const [chartSymbol, setChartSymbol] = useState("BTC");
  const [chartVisited, setChartVisited] = useState(false);
  const [liveVisited, setLiveVisited] = useState(false);
  const { locale } = useI18n();
  const ru = locale === "ru";
  const trading = commandFeatureEnabled(surface, "CRYPTO_DECISIONS");
  // Six tabs per surface. Telegram exposes read-only auto chart in place of
  // unavailable signal feed; original web feed and navigation stay intact.
  const tabs = surface === "TELEGRAM" ? TELEGRAM_NAV_TABS : WEB_NAV_TABS;
  const labels: Record<CommandTab, string> = {
    now: words(ru, "Домой", "Home"), live: "LIVE", signals: words(ru, "Лента", "Feed"), chart: words(ru,"Чарт","Chart"), eye: "EYE",
    ai: "VETO AI", agent: "AGENT", me: words(ru, "Я", "Me"),
  };
  const openAIFor = (symbol: string) => {
    setAiQuestion(ru
      ? "Разбери актуальное решение VETO для " + symbol + ". Объясни подтверждённые факты, ограничения риска и что изменит решение. Не выдумывай уровни входа."
      : "Explain the current VETO decision for " + symbol + ", verified evidence, risk limits and reconsideration triggers. Do not invent trade levels.");
    setTab("ai");
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "auto" });
  };
  const navigate = (next: CommandTab) => {
    if (next === "chart") setChartVisited(true);
    if (next === "live") setLiveVisited(true);
    setTab(next);
    // Navigation should never animate through a long mobile document.
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "auto" });
  };
  return <div className="vc-mini" data-veto-surface={surface}>
    <div className="vc-frame">
      <header className="vc-header">
        <div className="vc-logo"><span className="vc-mark"><Shield size={19}/></span>
          <div><strong>{surface === "TELEGRAM" ? "VETO" : <>VETO <em>COMMAND</em></>}</strong>
            <small>{surface === "TELEGRAM" ? "INTELLIGENCE / MINI APP" : "INTELLIGENCE BEFORE EXECUTION"}</small></div>
        </div>
        <div className="vc-header-right"><span className="vc-channel">{surface === "TELEGRAM" ? "TG" : "WEB"}</span>
          <button type="button" aria-label={words(ru, "Мой VETO", "My VETO")} onClick={() => navigate("me")}><UserRound size={20}/></button>
        </div>
      </header>
      <main className="vc-main" id="vc-main">
        {tab === "now" ? (trading ? <WebNow ru={ru} navigate={navigate} onAskAI={openAIFor}/> : <WorldNow ru={ru} navigate={navigate}/>) : null}
        {surface === "TELEGRAM" && (tab === "live" || liveVisited) ?
          <div hidden={tab !== "live"}>
            <Suspense fallback={<LoadingStage ru={ru} label={words(ru,"Проверяем источник рынка","Checking market source")} />}>
              <VetoPocketLive ru={ru} active={tab === "live"} onChart={asset => { setChartSymbol(asset); navigate("chart"); }}/>
            </Suspense>
          </div> : null}
        {tab === "signals" ? (trading ? <WebSignals ru={ru}/> : <RestrictedSignals ru={ru}/>) : null}
        {(tab === "chart" || (surface === "TELEGRAM" && chartVisited)) && commandFeatureEnabled(surface,"PUBLIC_CHART") ?
          <div hidden={tab !== "chart"}>
            <Suspense fallback={<LoadingStage ru={ru} label={words(ru,"Загружаем умный график","Loading auto chart")} />}>
              <VetoAutoChart ru={ru} initialSymbol={chartSymbol} active={tab === "chart"}/>
            </Suspense>
          </div> : null}
        {tab === "eye" ? <OriginalEye ru={ru} surface={surface}/> : null}
        {tab === "ai" ? (trading ? <div className="vc-original-ai"><SectionHeading kicker="VETO / ORIGINAL AI" title="VETO AI" body={words(ru, "Оригинальная система объяснений решений из Decision Command. Ответы ограничены проверенными данными; это не новый LLM.", "The original Decision Command assistant, based on observed evidence. This is not a newly connected LLM.")}/><Suspense fallback={<LoadingStage ru={ru} label={words(ru, "Загружаем VETO AI", "Loading VETO AI")} />}><GroundedAssistant compact {...(aiQuestion ? { initialQuestion: aiQuestion } : {})} /></Suspense></div> : <SourceAI ru={ru}/>) : null}
        {tab === "agent" ? <Agent ru={ru} surface={surface}/> : null}
        {tab === "me" ? <MyVeto ru={ru} surface={surface}/> : null}
        <div className="vc-footer">VETO COMMAND <span>·</span> {words(ru, "Информация, не гарантия результата", "Information, not a guarantee of performance")}</div>
      </main>
      <nav className="vc-nav" aria-label={words(ru, "Разделы", "Navigation")}>
        {tabs.map(name => { const Icon = TABS[name]; return <button type="button" key={name} className={tab === name ? "active" : ""} aria-current={tab === name ? "page" : undefined}
          aria-label={labels[name]} onClick={() => navigate(name)}><Icon size={21} strokeWidth={tab === name ? 2.2 : 1.8}/><span>{labels[name]}</span></button>; })}
      </nav>
    </div>
  </div>;
}
