import { useMemo, useState, type ReactNode } from "react";
import {
  Activity, ArrowRight, ArrowUpRight, Bell, Bot, BrainCircuit, ChevronRight,
  CircleHelp, Clock3, ExternalLink, Globe2, House, Info, LockKeyhole, Radar,
  RefreshCw, Search, Shield, ShieldAlert, ShieldCheck, Sparkles, UserRound,
} from "lucide-react";
import { VetoWorldEye } from "@/components/world/veto-world-eye";
import { useWorldEvents, eventMarketResearchLens } from "@/components/world/use-world-events";
import { GroundedAssistant } from "@/components/ai/grounded-assistant";
import { useDecisionRadar, type VetoLiveSnapshot } from "@/data/intelligence/use-veto-live";
import { useI18n } from "@/lib/i18n";
import {
  COMMAND_TABS, commandFeatureEnabled, presentCommandDecision, type CommandSurface,
  type CommandTab,
} from "@/domain/command-mini-policy";
import "@/components/world/veto-world-eye.css";

const SYMBOLS = ["BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "AVAX", "LINK", "SUI", "AAVE"];

const TABS: Record<CommandTab, typeof House> = {
  now: House, signals: Activity, eye: Globe2, ai: Sparkles, agent: Bot, me: UserRound,
};

function words(ru: boolean, rus: string, eng: string) { return ru ? rus : eng; }
function observedTime(time: number | null, ru: boolean) {
  if (!time || !Number.isFinite(time)) return words(ru, "Неизвестно", "Unknown");
  return new Date(time).toLocaleString(ru ? "ru-RU" : "en-US", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}
function currency(value: number | null) {
  return value !== null && Number.isFinite(value)
    ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(value)
    : "—";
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
function EmptyEvidence({ ru, message }: { ru: boolean; message?: string }) {
  return <div className="vc-empty" role="status">
    <ShieldAlert size={23} aria-hidden="true" />
    <b>{words(ru, "Данные пока не подтверждены", "Evidence is not verified")}</b>
    <span>{message || words(ru, "VETO не заменяет отсутствующие данные прогнозом.", "VETO never replaces missing evidence with a prediction.")}</span>
  </div>;
}

/**
 * Renders only original VETO's server-derived decisions.
 * No client model, invented levels, order APIs, or cached LIVE promotion.
 */
function DecisionCard({ snapshot, ru, expanded = false }: { snapshot: VetoLiveSnapshot; ru: boolean; expanded?: boolean }) {
  const current = snapshot.isLive && snapshot.evidencePhase === "LIVE";
  const decision = presentCommandDecision(snapshot.state, current);
  const isLong = decision === "ENTER_LONG";
  const isShort = decision === "ENTER_SHORT";
  const status = isLong ? "LONG" : isShort ? "SHORT" : decision;
  const className = isLong ? "positive" : isShort || status === "VETO" ? "negative" : status === "WAIT" ? "warning" : "neutral";
  return <article className="vc-decision">
    <div className="vc-decision-head">
      <div className="vc-symbol">
        <span className="vc-asset-symbol" aria-hidden="true">{snapshot.symbol.slice(0, 1)}</span>
        <div><b>{snapshot.symbol} / USDT</b><small>{words(ru, "VETO Decision Radar", "VETO Decision Radar")}</small></div>
      </div>
      <span className={"vc-state " + className}>{status}</span>
    </div>
    <div className="vc-decision-metrics">
      <div><small>{words(ru, "Наблюдаемая цена", "Observed price")}</small><strong>{currency(current ? snapshot.price : null)}</strong></div>
      <div><small>{words(ru, "Проверенное решение", "Verified decision")}</small><strong>{current ? words(ru, "Актуально", "Current") : words(ru, "Неактуально", "Not current")}</strong></div>
    </div>
    <p className="vc-decision-summary">
      {status === "UNAVAILABLE"
        ? words(ru, "Свежего подтверждённого решения нет. Вход не предлагается.", "There is no fresh verified decision. No entry is offered.")
        : status === "WAIT"
          ? words(ru, "Условия входа ещё не подтверждены движком VETO.", "VETO has not verified conditions for entry.")
          : status === "VETO"
            ? words(ru, "Рыночный или защитный фильтр отклонил вход.", "A market or safety gate has blocked entry.")
            : words(ru, "Движок опубликовал направленный допуск, но конкретные уровни сделки не рассчитаны для этой версии.", "The engine published a directional admission, but trade levels are not computed in this version.")}
    </p>
    {expanded ? <div className="vc-evidence-detail">
      <div><span>{words(ru, "Источник", "Source")}</span><b>{current ? snapshot.decision.source : "—"}</b></div>
      <div><span>{words(ru, "Обновлено", "Observed at")}</span><b>{current ? observedTime(snapshot.updatedAt, ru) : "—"}</b></div>
      <div><span>{words(ru, "Основания", "Reason codes")}</span><b>{current && snapshot.reasonCodes.length ? snapshot.reasonCodes.slice(0, 3).join(" · ") : "—"}</b></div>
      <div><span>{words(ru, "Stop / Take Profit", "Stop / Take Profit")}</span><b>{words(ru, "Не рассчитаны", "Not computed")}</b></div>
    </div> : null}
    <div className="vc-decision-footer">
      <span><Clock3 size={12} /> {current ? observedTime(snapshot.updatedAt, ru) : words(ru, "Источники недоступны", "Sources unavailable")}</span>
      <span><ShieldCheck size={13} /> {words(ru, "Не является ордером", "Not an order")}</span>
    </div>
  </article>;
}
function WebNow({ ru, navigate }: { ru: boolean; navigate: (tab: CommandTab) => void }) {
  const radar = useDecisionRadar(["BTC", "ETH", "SOL"]);
  const current = radar.snapshots.filter(s => s.isLive && s.evidencePhase === "LIVE");
  const eligible = current.filter(s => s.state === "ENTER_LONG" || s.state === "ENTER_SHORT");
  return <>
    <SectionHeading kicker="VETO / NOW" title={words(ru, "Рынок без шума.", "Market without noise.")}
      body={words(ru, "Только решения из нашего оригинального VETO. Нет данных — нет сигнала.", "Only decisions from the original VETO. No evidence, no signal.")}/>
    <Card className="vc-pulse">
      <div className="vc-card-top"><span>MARKET PULSE</span><span className={"vc-pulse-dot " + (current.length ? "good" : "off")}>{current.length ? "OBSERVED" : "UNAVAILABLE"}</span></div>
      <div className="vc-pulse-core"><strong>{current.length ? String(current.length).padStart(2, "0") : "—"}</strong>
        <div><b>{words(ru, "рынка с актуальным решением", "markets with a current decision")}</b><p>{eligible.length
          ? words(ru, "Направленные допуски присутствуют; проверяйте основания и риски.", "Directional admissions exist; review reasons and risk.")
          : words(ru, "Свежих направленных входов нет или источники недоступны.", "No fresh directional entries, or sources are unavailable.")}</p></div>
      </div>
      <button className="vc-inline-action" type="button" onClick={() => navigate("signals")}>{words(ru, "Смотреть решения", "Open decisions")} <ArrowRight size={15} /></button>
    </Card>
    <div className="vc-list-heading"><b>{words(ru, "Решения ядра VETO", "VETO Core decisions")}</b><span>BTC · ETH · SOL</span></div>
    {radar.snapshots.map(s => <DecisionCard key={s.symbol} snapshot={s} ru={ru} />)}
    <button className="vc-highlight-link" type="button" onClick={() => navigate("eye")}><Globe2 size={18} />{words(ru, "Исследовать оригинальный VETO Eye", "Explore the original VETO Eye")}<ChevronRight size={16}/></button>
  </>;
}
function WorldNow({ ru, navigate }: { ru: boolean; navigate: (tab: CommandTab) => void }) {
  const { events, feeds, refreshing, refresh } = useWorldEvents();
  const available = feeds.some(f => f.state === "ready");
  return <>
    <SectionHeading kicker="VETO / NOW" title={words(ru, "Мир. Факты. Контекст.", "World. Facts. Context.")}
      body={words(ru, "Вход в публичный VETO Eye. Подтверждённые наблюдения из официальных источников.", "Public VETO Eye. Verified observations from official sources.")}/>
    <Card className="vc-pulse">
      <div className="vc-card-top"><span>WORLD INTELLIGENCE</span><span className={"vc-pulse-dot " + (available ? "good" : "off")}>{available ? "SOURCES READY" : "NO DATA"}</span></div>
      <div className="vc-pulse-core"><strong>{available ? events.length : "—"}</strong><div><b>{words(ru, "географических наблюдений", "geographic observations")}</b>
      <p>{words(ru, "NASA EONET и USGS. События не считаются торговыми прогнозами.", "NASA EONET and USGS. Events are not trade forecasts.")}</p></div></div>
      <div className="vc-action-pair">
        <button type="button" className="vc-primary" onClick={() => navigate("eye")}><Globe2 size={16}/>{words(ru, "Открыть Eye", "Open Eye")}</button>
        <button type="button" className="vc-secondary" onClick={refresh} disabled={refreshing}><RefreshCw size={16}/>{words(ru, "Обновить", "Refresh")}</button>
      </div>
    </Card>
    <div className="vc-list-heading"><b>{words(ru, "Последние наблюдения", "Latest observations")}</b><span>{words(ru, "Официальные источники", "Official sources")}</span></div>
    {!available ? <EmptyEvidence ru={ru} /> : events.length === 0 ? <EmptyEvidence ru={ru} message={words(ru, "В выбранном окне нет проверенных наблюдений.", "No verified observations in this window.")}/> : events.slice(0, 5).map(item =>
      <a className="vc-event" href={item.sourceUrl} target="_blank" rel="noopener noreferrer" key={item.id}>
        <span className="vc-event-icon"><Radar size={18}/></span>
        <span><b>{item.title}</b><small>{item.source} · {observedTime(item.observedAt, ru)}</small></span>
        <ArrowUpRight size={15}/>
      </a>)}
  </>;
}
function WebSignals({ ru }: { ru: boolean }) {
  const radar = useDecisionRadar(SYMBOLS);
  const [selected, setSelected] = useState<string>("ALL");
  const [expanded, setExpanded] = useState<string>("");
  const visible = radar.snapshots.filter(s => selected === "ALL" || s.symbol === selected);
  const current = visible.filter(s => s.isLive && s.evidencePhase === "LIVE");
  return <>
    <SectionHeading kicker="VETO / DECISION FEED" title={words(ru, "Лента решений", "Decision feed")}
      body={words(ru, "Существующие фактические выводы VETO. Мы не придумываем уровни входа и не генерируем торговые сигналы в браузере.", "Observed VETO decisions only. No invented entry levels or client-generated signals.")}/>
    <div className="vc-filterstrip" role="group" aria-label={words(ru, "Фильтр актива", "Asset filter")}>
      {["ALL", ...SYMBOLS].map(sym => <button key={sym} className={selected === sym ? "selected" : ""} type="button" onClick={() => { setSelected(sym); setExpanded(""); }}>{sym === "ALL" ? words(ru, "Все", "All") : sym}</button>)}
    </div>
    <div className="vc-list-heading"><b>{words(ru, "Актуальных наблюдений", "Current observations")}</b><span>{current.length} / {visible.length}</span></div>
    {visible.map(s => <div key={s.symbol} className="vc-expand-wrap">
      <DecisionCard snapshot={s} ru={ru} expanded={expanded === s.symbol}/>
      <button className="vc-expand" type="button" onClick={() => setExpanded(v => v === s.symbol ? "" : s.symbol)}>
        {expanded === s.symbol ? words(ru, "Скрыть основания", "Hide evidence") : words(ru, "Показать основания", "Show evidence")}
        <ChevronRight size={15} style={{ transform: expanded === s.symbol ? "rotate(90deg)" : undefined }} />
      </button>
    </div>)}
    <p className="vc-under-note"><Info size={15}/>{words(ru, "Стоп-лосс и тейк-профит появятся только после интеграции проверенного серверного Trade Plan Engine.", "Stop loss and take profit require a separately validated server Trade Plan Engine.")}</p>
  </>;
}
function RestrictedSignals({ ru }: { ru: boolean }) {
  return <><SectionHeading kicker="VETO / INTELLIGENCE" title={words(ru, "Наблюдать, не торговать.", "Observe, not trade.")}
    body={words(ru, "Функции криптосигналов не включены в Telegram-версию.", "Crypto signal features are not enabled in the Telegram edition.")}/>
    <Card className="vc-lock-card"><LockKeyhole size={29}/><h3>{words(ru, "Торговый раздел недоступен", "Trading section unavailable")}</h3>
      <p>{words(ru, "Эта версия сфокусирована на публичной информации VETO Eye и проверяемых источниках.", "This edition focuses on VETO Eye's public intelligence and verifiable sources.")}</p></Card></>;
}
function OriginalEye({ ru, surface }: { ru: boolean; surface: CommandSurface }) {
  return <><SectionHeading kicker="VETO / ORIGINAL EYE" title={words(ru, "Глаз Бога", "VETO Eye")}
    body={words(ru, "Оригинальная интерактивная Земля и события из Decision Command. Никакой новой имитации.", "The original interactive Earth and observations from Decision Command. No replacement or mock.")}/>
    <div className="vc-original-eye"><VetoWorldEye ru={ru} symbol="BTC" decisionCurrent={false} decisionLabel="" publicMode worldOnly={surface === "TELEGRAM"} /></div>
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
  const { locale } = useI18n();
  const ru = locale === "ru";
  const trading = commandFeatureEnabled(surface, "CRYPTO_DECISIONS");
  const labels: Record<CommandTab, string> = {
    now: "NOW", signals: words(ru, "Лента", "Feed"), eye: "EYE",
    ai: "VETO AI", agent: "AGENT", me: words(ru, "Я", "Me"),
  };
  const navigate = (next: CommandTab) => { setTab(next); if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" }); };
  return <div className="vc-mini" data-veto-surface={surface}>
    <div className="vc-frame">
      <header className="vc-header">
        <div className="vc-logo"><span className="vc-mark"><Shield size={19}/></span>
          <div><strong>VETO <em>COMMAND</em></strong><small>INTELLIGENCE BEFORE EXECUTION</small></div>
        </div>
        <div className="vc-header-right"><span className="vc-channel">{surface === "TELEGRAM" ? "TG" : "WEB"}</span>
          <button type="button" aria-label={words(ru, "Мой VETO", "My VETO")} onClick={() => navigate("me")}><UserRound size={20}/></button>
        </div>
      </header>
      <main className="vc-main" id="vc-main">
        {surface === "TELEGRAM" ? <p className="vc-surface-note"><ShieldCheck size={15}/>{words(ru, "Публичная разведка: без торговых приказов", "Public intelligence: no trading instructions")}</p> : null}
        {tab === "now" ? (trading ? <WebNow ru={ru} navigate={navigate}/> : <WorldNow ru={ru} navigate={navigate}/>) : null}
        {tab === "signals" ? (trading ? <WebSignals ru={ru}/> : <RestrictedSignals ru={ru}/>) : null}
        {tab === "eye" ? <OriginalEye ru={ru} surface={surface}/> : null}
        {tab === "ai" ? (trading ? <div className="vc-original-ai"><SectionHeading kicker="VETO / ORIGINAL AI" title="VETO AI" body={words(ru, "Оригинальная система объяснений решений из Decision Command. Ответы ограничены проверенными данными; это не новый LLM.", "The original Decision Command assistant, based on observed evidence. This is not a newly connected LLM.")}/><GroundedAssistant compact /></div> : <SourceAI ru={ru}/>) : null}
        {tab === "agent" ? <Agent ru={ru} surface={surface}/> : null}
        {tab === "me" ? <MyVeto ru={ru} surface={surface}/> : null}
        <div className="vc-footer">VETO COMMAND <span>·</span> {words(ru, "Информация, не гарантия результата", "Information, not a guarantee of performance")}</div>
      </main>
      <nav className="vc-nav" aria-label={words(ru, "Разделы", "Navigation")}>
        {COMMAND_TABS.map(name => { const Icon = TABS[name]; return <button type="button" key={name} className={tab === name ? "active" : ""} aria-current={tab === name ? "page" : undefined}
          aria-label={labels[name]} onClick={() => navigate(name)}><Icon size={21} strokeWidth={tab === name ? 2.2 : 1.8}/><span>{labels[name]}</span></button>; })}
      </nav>
    </div>
  </div>;
}
