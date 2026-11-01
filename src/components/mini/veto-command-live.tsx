import { useMemo, useState } from "react";
import {
  Activity, ArrowRight, ArrowUpRight, AudioLines, BellDot, CheckCheck, ChevronDown,
  ChevronRight, Clock3, Eye, Globe2, Info, Layers3, Radio, Radar,
  Shield, ShieldAlert, ShieldCheck, Sparkles, TrendingDown, TrendingUp,
} from "lucide-react";
import { CommandMarketTrace } from "@/components/command/command-market-trace";
import { decisionReason } from "@/components/command/decision-experience";
import {
  useDecisionPulse, useDecisionRadar,
  type VetoLiveSnapshot, type VetoLiveTimelineEvent,
} from "@/data/intelligence/use-veto-live";
import { presentCommandDecision } from "@/domain/command-mini-policy";
import { classifyOpportunity } from "@/domain/live-opportunity-radar";
import { useLiveEntryAlerts } from "@/hooks/use-live-entry-alerts";
import { commandSourceQuote } from "@/domain/command-live-projection";
import { VetoLiveEvidence } from "@/components/mini/veto-live-evidence";
import { VetoSourcePulse } from "@/components/mini/veto-source-pulse";
import { VetoTradeWorkbench } from "@/components/mini/veto-trade-workbench";
import { VetoCandleResearch } from "@/components/mini/veto-candle-plan";
import "./veto-command-live.css";

const LIVE_UNIVERSE = ["BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "AVAX", "LINK", "SUI", "AAVE"];

function txt(ru: boolean, rus: string, en: string) { return ru ? rus : en; }
function stamp(value: number, ru: boolean) {
  return new Date(value).toLocaleString(ru ? "ru-RU" : "en-US", {
    hour: "2-digit", minute: "2-digit", day: "2-digit", month: "short",
  });
}
function price(value: number | null) {
  return value !== null && Number.isFinite(value)
    ? new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: value >= 1 ? 2 : 5 }).format(value)
    : "—";
}
function currentDecision(s: VetoLiveSnapshot, now: number) {
  // Original VETO admission firewall, including evidence ownership, expiry,
  // conflicts, exchange quote status and matched long/short admission.
  const permitted = classifyOpportunity(s,now);
  if (permitted === "OFFLINE") return "UNAVAILABLE";
  if (permitted === "ENTRY") return presentCommandDecision(s.state,true);
  return permitted === "WAIT" ? "WAIT" : "VETO";
}
function phaseText(state: ReturnType<typeof currentDecision>, ru: boolean) {
  switch (state) {
    case "ENTER_LONG": return txt(ru, "РАЗРЕШЁН LONG", "LONG ADMITTED");
    case "ENTER_SHORT": return txt(ru, "РАЗРЕШЁН SHORT", "SHORT ADMITTED");
    case "WAIT": return txt(ru, "ОЖИДАНИЕ", "WAIT");
    case "VETO": return txt(ru, "ВХОД ЗАБЛОКИРОВАН", "ENTRY BLOCKED");
    default: return txt(ru, "НЕТ РЕШЕНИЯ", "NO VERIFIED DECISION");
  }
}
function toneOf(state: ReturnType<typeof currentDecision>) {
  return state === "ENTER_LONG" ? "long" : state === "ENTER_SHORT" ? "short"
    : state === "WAIT" ? "wait" : state === "VETO" ? "veto" : "missing";
}
function labelOf(s: VetoLiveSnapshot, now: number, ru: boolean) {
  const state = currentDecision(s,now);
  if (state === "UNAVAILABLE") return txt(ru, "Свежих доказательств нет. VETO не предлагает вход.", "Fresh evidence is unavailable. VETO offers no entry.");
  const first = s.reasonCodes[0];
  if (first) return decisionReason(first, ru);
  if (state === "ENTER_LONG" || state === "ENTER_SHORT") {
    return txt(ru, "Рыночный допуск опубликован. Это ещё не план сделки и не разрешение биржевого исполнения.", "Market admission is published. This is not a trade plan or execution authorization.");
  }
  return txt(ru, "VETO ожидает улучшения условий и повторной проверки фактов.", "VETO is waiting for better conditions and re-verification.");
}
function percent(n: number | null) {
  return n !== null && Number.isFinite(n) && n >= 0 && n <= 100 ? Math.round(n) + "%" : "—";
}

/** An atmospheric visual only. Moving paths are not prices, probabilities or signals. */
function SignalAtmosphere({ enabled }: { enabled: boolean }) {
  return <div className="vc-live-visual" data-motion={enabled ? "active" : "paused"} aria-hidden="true">
    <div className="vc-live-visual__grid"/>
    <div className="vc-live-visual__ring a"/>
    <div className="vc-live-visual__ring b"/>
    <div className="vc-live-visual__ring c"/>
    <div className="vc-live-visual__core"><Shield size={27} strokeWidth={1.25}/></div>
    <div className="vc-live-visual__sweep"/>
    <span className="vc-live-visual__point one"/><span className="vc-live-visual__point two"/>
    <span className="vc-live-visual__point three"/>
  </div>;
}
function MiniMetric({ title, value, note }: { title: string; value: string; note: string }) {
  return <div className="vc-live-metric"><span>{title}</span><b>{value}</b><small>{note}</small></div>;
}
function Timeline({ rows, ru, onSelect }: { rows: VetoLiveTimelineEvent[]; ru: boolean; onSelect: (symbol: string) => void }) {
  return <div className="vc-live-timeline">
    <div className="vc-live-timeline__head"><div><span className="vc-live-kicker">DECISION MEMORY</span>
      <h3>{txt(ru, "Лента изменений", "Decision changes")}</h3></div>
      <span className="vc-live-history-tag"><Clock3 size={13}/>{txt(ru, "ИСТОРИЯ", "HISTORY")}</span></div>
    <p className="vc-live-historical-note">{txt(ru,
      "Реальные опубликованные события или локально замеченные изменения. Это историческая запись, не текущий сигнал.",
      "Published proof events or locally observed changes. Historical records, not current signals.")}</p>
    {rows.length === 0
      ? <div className="vc-live-no-events"><Clock3 size={18}/>{txt(ru, "Пока нет подтверждённой истории изменений.", "No verified decision-change history yet.")}</div>
      : rows.slice(-8).reverse().map((item) => {
        const state = item.state;
        const at = Date.parse(item.observedAt);
        const healthy = Number.isFinite(at);
        return <button type="button" className="vc-live-history-row" key={item.id} onClick={() => onSelect(item.symbol)}>
          <span className={"vc-live-history-dot " + toneOf(state)}/>
          <span className="vc-live-history-main"><b>{item.symbol} <em>{phaseText(state,ru)}</em></b>
            <small>{decisionReason(item.summaryCode,ru)}</small></span>
          <span className="vc-live-history-time">{healthy ? stamp(at,ru) : "—"}<ChevronRight size={13}/></span>
        </button>;
      })}
  </div>;
}
function FocusDecision({ s, now, ru, onAI }: { s: VetoLiveSnapshot; now: number; ru: boolean; onAI: () => void }) {
  const state = currentDecision(s,now), current = state !== "UNAVAILABLE";
  const quote = commandSourceQuote(s,now);
  const reasonCodes = current ? s.reasonCodes.slice(0, 3) : [];
  const planAbsent = true; // Canonical admission has NO validated SL/TP contract in the mini app.
  return <article className="vc-live-focus" data-tone={toneOf(state)}>
    <div className="vc-live-focus__head">
      <span className="vc-live-kicker">VETO / VERIFIED DECISION</span>
      <span className={"vc-live-focus__tag " + (current ? "current" : "not-current")}>
        <span className="vc-live-focus__tag-dot"/>{current ? "CURRENT" : "UNAVAILABLE"}
      </span>
    </div>
    <div className="vc-live-focus__identity"><div className="vc-live-focus__asset"><span>{s.symbol.slice(0,1)}</span>
      <div><b>{s.symbol}/USDT</b><small>{txt(ru, "Оригинальный Decision Engine", "Original Decision Engine")}</small></div></div>
      <span className="vc-live-focus__quote-block"><b>{quote.state === "LIVE" ? price(quote.price) : "—"}</b>
        <small>{quote.state === "LIVE" ? "HYPERLIQUID · LIVE QUOTE" : "QUOTE UNAVAILABLE"}</small></span></div>
    <div className="vc-live-focus__action"><div className="vc-live-focus__action-prefix">
      {state === "ENTER_LONG" ? <TrendingUp size={21}/> : state === "ENTER_SHORT" ? <TrendingDown size={21}/> : state === "VETO" ? <ShieldAlert size={21}/> : <Shield size={21}/>}
      <span>{txt(ru, "Решение VETO", "VETO decision")}</span></div>
      <strong>{phaseText(state,ru)}</strong></div>
    <p className="vc-live-focus__reason">{labelOf(s,now,ru)}</p>
    <div className="vc-live-focus__stats">
      <MiniMetric title={txt(ru,"Оценка допуска","Admission score")}
        value={current && s.descriptiveAdmission ? Math.round(s.descriptiveAdmission.score) + "/100" : "—"}
        note={txt(ru,"Не вероятность прибыли","Not a win probability")}/>
      <MiniMetric title={txt(ru,"Покрытие данных","Evidence coverage")}
        value={current ? percent(s.evidenceCoverage) : "—"}
        note={txt(ru,"Проверка источников","Source coverage")}/>
      <MiniMetric title={txt(ru,"Обновлено","Last observed")}
        value={current ? stamp(s.updatedAt,ru) : "—"}
        note={txt(ru,"Срок сигнала ограничен","Time-sensitive decision")}/>
    </div>
    {reasonCodes.length ? <div className="vc-live-focus__reasons"><span>{txt(ru,"Ключевые причины","Evidence reasons")}</span>
      {reasonCodes.map((code,i)=><div key={code+i}><ShieldCheck size={13}/><p>{decisionReason(code,ru)}</p></div>)}</div> : null}
    <div className="vc-live-focus__next">
      <div className="vc-live-focus__next-icon"><Eye size={18}/></div>
      <div><b>{txt(ru,"Что изменит решение?","What changes this decision?")}</b><p>{
        current && s.nextTrigger ? decisionReason(s.nextTrigger,ru)
        : txt(ru,"Необходима новая проверенная публикация рынка.", "A new verified market observation is required.")}</p></div>
    </div>
    {planAbsent ? <p className="vc-live-focus__no-plan"><Info size={14}/>{txt(ru,
      "Entry / Stop Loss / Take Profit ещё не рассчитываются: этот экран не подменяет реальный Trade Plan Engine.",
      "Entry / Stop Loss / Take Profit are not computed yet. This screen does not invent a trading plan.")}</p> : null}
    <button type="button" className="vc-live-focus__ai" onClick={onAI}><Sparkles size={17}/>
      {txt(ru,"Разобрать решение с VETO AI","Explain with VETO AI")} <ArrowRight size={16}/></button>
  </article>;
}
function VerifiedEntryAlerts({ snapshots, now, ru }: {
  snapshots: VetoLiveSnapshot[]; now: number; ru: boolean;
}) {
  // Original VETO proof-gated notification hook. It never replays earlier
  // signals, asks permission only on a click and only works while page is open.
  const alerts=useLiveEntryAlerts(snapshots,now,ru);
  const reason=alerts.notice==="denied"
    ? txt(ru,"Уведомления заблокированы в браузере. Разрешите их в настройках сайта.","Notifications were denied. Allow them in site settings.")
    : alerts.notice==="unsupported" || !alerts.supported
      ? txt(ru,"Этот браузер не поддерживает локальные уведомления.","This browser does not support local notifications.")
      : alerts.notice==="error"
        ? txt(ru,"Не удалось активировать уведомления.","Could not enable notifications.")
        : txt(ru,"Только новые допуски оригинального VETO, пока открыт сайт. Старые сигналы не повторяются.","Only new original VETO admissions while this page is open. Old signals never replay.");
  return <section className="vc-live-alerts" aria-label={txt(ru,"Уведомления VETO","VETO notifications")}>
    <span className="vc-live-alerts__icon"><BellDot size={20} aria-hidden="true"/></span>
    <div><b>{txt(ru,"Следить за новыми допусками","Watch new admissions")}</b>
      <p>{reason}</p></div>
    <button type="button" disabled={!alerts.supported} aria-pressed={alerts.enabled}
      onClick={()=>void alerts.toggle()}>
      {alerts.enabled?txt(ru,"Выкл.","Disable"):txt(ru,"Включить","Enable")}
    </button>
  </section>;
}

export function VetoCommandLive({ ru, onFeed, onAI, onEye }: {
  ru: boolean; onFeed: () => void; onAI: (symbol: string) => void; onEye: () => void;
}) {
  const radar = useDecisionRadar(LIVE_UNIVERSE);
  const timeline = useDecisionPulse(radar.snapshots);
  const [symbol, setSymbol] = useState("BTC");
  const [chartOpen, setChartOpen] = useState(true);
  const current = radar.snapshots.filter(s => currentDecision(s,radar.now) !== "UNAVAILABLE");
  const admitted = current.filter(s => currentDecision(s,radar.now).startsWith("ENTER_"));
  const paused = current.filter(s => currentDecision(s,radar.now) === "WAIT");
  const blocked = current.filter(s => currentDecision(s,radar.now) === "VETO");
  // Price feed and admission feed are separate: current prices are NOT trade signals.
  const quoteCount = radar.snapshots.filter(s => commandSourceQuote(s, radar.now).state === "LIVE").length;
  const focus = radar.bySymbol[symbol] ?? radar.snapshots[0];
  const isCurrent = Boolean(focus && currentDecision(focus,radar.now) !== "UNAVAILABLE");
  return <div className="vc-live-page">
    <div className="vc-live-topline"><span className="vc-live-kicker"><Radio size={14}/> VETO / INTELLIGENCE LIVE</span>
      <span className={"vc-live-system " + (current.length ? "verified" : quoteCount ? "market-only" : "offline")}><span/>{current.length
        ? txt(ru,"РЕШЕНИЯ ПОДТВЕРЖДЕНЫ","DECISIONS VERIFIED")
        : quoteCount ? txt(ru,"РЫНОК LIVE · РЕШЕНИЯ НЕ ПОДТВЕРЖДЕНЫ","MARKET LIVE · DECISIONS OFFLINE")
        : txt(ru,"LIVE-ИСТОЧНИКИ НЕДОСТУПНЫ","LIVE SOURCES UNAVAILABLE")}</span></div>
    <section className="vc-live-hero" data-evidence={current.length ? "current" : quoteCount ? "market-only" : "unavailable"}>
      <SignalAtmosphere enabled={quoteCount > 0 || current.length > 0}/>
      <div className="vc-live-hero__content">
        <span className="vc-live-hero__eyebrow">{txt(ru,"КОМАНДНЫЙ ЦЕНТР РЫНКА","MARKET INTELLIGENCE / LIVE")}</span>
        <h1>{txt(ru,"Видеть больше.","See beyond.")}<br/><em>{txt(ru,"Рисковать умнее.","Risk with reason.")}</em></h1>
        <p>{txt(ru,
          "Десять криптоактивов, два независимых уровня: реальные рыночные котировки и строгая проверка торговых решений VETO.",
          "Ten assets, two separate layers: observed market quotes and strict VETO trade-decision validation.")}</p>
        <div className="vc-live-hero__numbers"><div><strong>{quoteCount}</strong><small>{txt(ru,"Котировок LIVE","Live quotes")}</small></div>
          <span className="vc-live-hero__rule"/><div><strong>{admitted.length}</strong><small>{txt(ru,"Допусков","Admissions")}</small></div>
          <span className="vc-live-hero__rule"/><div><strong>{current.length}</strong><small>{txt(ru,"Решений LIVE","Live decisions")}</small></div></div>
        <button type="button" className="vc-live-hero__action" onClick={onFeed}>{txt(ru,"Открыть всю ленту","Open decision feed")}<ArrowUpRight size={17}/></button>
      </div>
      <span className="vc-live-hero__visual-label">VETO / SIGNAL ATMOSPHERE · {txt(ru,"ДЕКОРАТИВНАЯ ВИЗУАЛИЗАЦИЯ","DECORATIVE VISUAL")}</span>
    </section>
    <VetoSourcePulse snapshots={radar.snapshots} now={radar.now}
      marketConnection={radar.markets.connection} admissionStatus={radar.admission.status}
      safetyStatus={radar.safety.status} ru={ru}/>
    <VerifiedEntryAlerts snapshots={radar.snapshots} now={radar.now} ru={ru}/>
    <div className="vc-live-strip" aria-label={txt(ru,"Статус наблюдаемых активов","Observed market state")}>
      <span className="vc-live-strip__label"><AudioLines size={15}/> LIVE RADAR</span>
      <div className="vc-live-strip__assets">{radar.snapshots.map(s => {
        const state=currentDecision(s,radar.now), quote=commandSourceQuote(s, radar.now);
        return <button type="button" aria-pressed={symbol === s.symbol} className={symbol === s.symbol ? "selected":""} key={s.symbol}
          onClick={() => setSymbol(s.symbol)}><span className={"vc-live-strip__dot "+toneOf(state)}/>
          <span className="vc-live-strip__symbol">{s.symbol}</span><span className="vc-live-strip__quote">{quote.state==="LIVE"?price(quote.price):"—"}</span></button>;
      })}</div>
    </div>
    <div className="vc-live-sectionbar"><div><span className="vc-live-kicker">THE DECISION</span><h2>{txt(ru,"Главное прямо сейчас","What matters now")}</h2></div>
      <span className="vc-live-muted"><ShieldCheck size={14}/>{txt(ru,"Решает движок, не интерфейс","Engine-authoritative")}</span></div>
    {focus ? <FocusDecision s={focus} now={radar.now} ru={ru} onAI={() => onAI(focus.symbol)}/> : <div className="vc-live-no-events">{txt(ru,"Данные Decision Radar не загружены.","Decision Radar is unavailable.")}</div>}
    {focus ? <VetoLiveEvidence snapshot={focus} now={radar.now}
      safety={radar.safety.bySymbol[focus.symbol] ?? null}
      riskTrusted={radar.safety.trustedBySymbol[focus.symbol] === true} ru={ru}/> : null}
    {focus ? <VetoCandleResearch snapshot={focus} now={radar.now} ru={ru}/> : null}
    {focus ? <VetoTradeWorkbench snapshot={focus} now={radar.now} ru={ru}/> : null}
    <div className="vc-live-sectionbar"><div><span className="vc-live-kicker">MARKET CONTEXT</span><h2>{txt(ru,"Реальная структура цены","Observed price action")}</h2></div>
      <span className="vc-live-muted">{isCurrent ? txt(ru,"Контекст, не сигнал","Context, not a signal") : txt(ru,"Проверка источника","Source verification")}</span></div>
    <div className="vc-live-chart-wrap">
      <button type="button" className="vc-live-chart-toggle" aria-expanded={chartOpen} onClick={()=>setChartOpen(p=>!p)}>
        <div><span className="vc-live-chart-icon"><Activity size={17}/></span>
          <span><b>{symbol} · {txt(ru,"Закрытые свечи Hyperliquid","Observed Hyperliquid candles")}</b>
            <small>{txt(ru,"4ч / 12ч / 24ч · реальные измерения","4h / 12h / 24h · real observations")}</small></span></div>
        <ChevronDown size={19} className={chartOpen?"open":""}/>
      </button>
      {chartOpen ? <div className="vc-live-original-trace"><CommandMarketTrace symbol={symbol}/></div> : null}
    </div>
    <div className="vc-live-statrow"><div><b>{paused.length}</b><span>{txt(ru,"Ожидание","Wait")}</span></div>
      <div><b>{blocked.length}</b><span>{txt(ru,"Защита VETO","Risk veto")}</span></div>
      <div><b>{LIVE_UNIVERSE.length-current.length}</b><span>{txt(ru,"Без подтверждения","Unavailable")}</span></div></div>
    <Timeline rows={timeline} ru={ru} onSelect={setSymbol}/>
    <button type="button" className="vc-live-eye-link" onClick={onEye}><Globe2 size={22}/>
      <span><b>{txt(ru,"VETO EYE · Глаз Бога","VETO EYE · World intelligence")}</b><small>{txt(ru,"Оригинальный глобус, события и проверенные источники","Original globe, observed events and verified sources")}</small></span><ArrowRight size={19}/></button>
    <p className="vc-live-disclaimer"><ShieldAlert size={14}/>{txt(ru,
      "Ни одно решение на этой странице не размещает биржевые ордера. Скоринг не является гарантией доходности; данные могут отсутствовать.",
      "No decision on this page submits exchange orders. Scores do not guarantee returns; source data may be unavailable.")}</p>
  </div>;
}

type FeedFilter = "ALL" | "ENTER" | "WAIT" | "VETO" | "UNAVAILABLE";
export function VetoCommandDecisionFeed({ ru }: { ru: boolean }) {
  const radar=useDecisionRadar(LIVE_UNIVERSE);
  const [filter,setFilter]=useState<FeedFilter>("ALL");
  const [symbol,setSymbol]=useState("ALL");
  const [expanded,setExpanded]=useState<string | null>(null);
  const [sortBy,setSortBy]=useState<"STATUS"|"SYMBOL">("STATUS");
  const all = useMemo(() => {
    const rows=radar.snapshots.filter(s => {
      const state=currentDecision(s,radar.now);
      if (symbol!=="ALL" && s.symbol!==symbol) return false;
      if (filter==="ENTER") return state==="ENTER_LONG"||state==="ENTER_SHORT";
      if (filter==="ALL") return true;
      return state===filter;
    });
    if (sortBy==="SYMBOL") return rows.sort((a,b)=>a.symbol.localeCompare(b.symbol));
    const order=(state: ReturnType<typeof currentDecision>) =>
      state.startsWith("ENTER_") ? 0 : state==="WAIT" ? 1 : state==="VETO" ? 2 : 3;
    return rows.sort((a,b)=>order(currentDecision(a,radar.now))-order(currentDecision(b,radar.now))||a.symbol.localeCompare(b.symbol));
  },[radar.snapshots,radar.now,filter,symbol,sortBy]);
  const availability=radar.snapshots.filter(s=>currentDecision(s,radar.now)!=="UNAVAILABLE").length;
  return <div className="vc-live-feed">
    <div className="vc-live-topline"><span className="vc-live-kicker"><Radio size={14}/> VETO / DECISION FEED</span>
      <span className={"vc-live-system "+(availability?"verified":"offline")}><span/>{availability ? "OBSERVED":"UNAVAILABLE"}</span></div>
    <div className="vc-live-feed__hero"><span className="vc-live-kicker">REAL EVIDENCE. REAL DECISIONS.</span>
      <h1>{txt(ru,"Каждое решение.","Every decision.")}<br/><em>{txt(ru,"Под контролем.","Under control.")}</em></h1>
      <p>{txt(ru,"Исходные LONG, SHORT, WAIT и VETO от Decision Command. Никакой генерации сигналов в браузере и никакой подмены устаревших данных.",
        "Original LONG, SHORT, WAIT and VETO from Decision Command. No client-generated signals or stale data masquerading as live.")}</p>
      <div className="vc-live-feed__count"><b>{availability}</b><span>/ {radar.snapshots.length} {txt(ru,"с актуальными источниками","with verified fresh sources")}</span></div>
    </div>
    <VerifiedEntryAlerts snapshots={radar.snapshots} now={radar.now} ru={ru}/>
    <div className="vc-live-feed__controls">
      <div className="vc-live-feed__filters" role="group" aria-label={txt(ru,"Статус решений","Decision filter")}>
        {(["ALL","ENTER","WAIT","VETO","UNAVAILABLE"] as const).map(kind=><button key={kind}
          type="button" aria-pressed={filter===kind} onClick={()=>setFilter(kind)}
          className={filter===kind?"selected":""}>{kind==="ALL"?txt(ru,"Все","All"):kind==="ENTER"?"LONG / SHORT":kind==="UNAVAILABLE"?txt(ru,"Нет данных","No data"):kind}</button>)}
      </div>
      <div className="vc-live-feed__options">
        <select value={symbol} onChange={e=>{setSymbol(e.target.value);setExpanded(null)}} aria-label={txt(ru,"Выбрать валюту","Choose asset")}>
          {["ALL",...LIVE_UNIVERSE].map(item=><option value={item} key={item}>{item==="ALL"?txt(ru,"Все активы","All assets"):item}</option>)}
        </select>
        <button type="button" onClick={()=>setSortBy(s=>s==="STATUS"?"SYMBOL":"STATUS")}><Layers3 size={15}/>{sortBy==="STATUS"?txt(ru,"По решению","By decision"):txt(ru,"По активу","By asset")}</button>
      </div>
    </div>
    <div className="vc-live-feed__countline"><span>{txt(ru,"Найдено решений","Visible decisions")}: {all.length}</span>
      <span>{txt(ru,"Все цены — только из источника","Source-derived quotes only")}</span></div>
    {all.length===0 ? <div className="vc-live-no-events"><ShieldAlert size={17}/>{txt(ru,"Ни одного подтверждённого решения в выбранном фильтре.","No decisions match this filter.")}</div>
    : all.map(s=>{
      const state=currentDecision(s,radar.now),open=expanded===s.symbol,valid=state!=="UNAVAILABLE";
      const quote=commandSourceQuote(s,radar.now);
      return <article className="vc-live-feedcard" key={s.symbol} data-tone={toneOf(state)}>
        <button type="button" className="vc-live-feedcard__toggle" onClick={()=>setExpanded(v=>v===s.symbol?null:s.symbol)}
          aria-expanded={open}>
          <span className="vc-live-feedcard__coin">{s.symbol.slice(0,1)}</span>
          <span className="vc-live-feedcard__content"><b>{s.symbol}/USDT <small>{quote.state==="LIVE" ? price(quote.price) : "—"}</small></b>
            <span>{labelOf(s,radar.now,ru)}</span></span>
          <span className={"vc-live-feedcard__decision "+toneOf(state)}>{state==="ENTER_LONG"?"LONG":state==="ENTER_SHORT"?"SHORT":state}</span>
          <ChevronDown size={17} className={open?"open":""}/>
        </button>
        {open ? <div className="vc-live-feedcard__details">
          <VetoLiveEvidence snapshot={s} now={radar.now}
            safety={radar.safety.bySymbol[s.symbol] ?? null}
            riskTrusted={radar.safety.trustedBySymbol[s.symbol] === true} ru={ru}/>
          <div className="vc-live-feedcard__stats"><div><small>ADMISSION SCORE</small><b>{valid&&s.descriptiveAdmission ? Math.round(s.descriptiveAdmission.score)+"/100":"—"}</b></div>
          <div><small>EVIDENCE</small><b>{valid?percent(s.evidenceCoverage):"—"}</b></div>
          <div><small>OBSERVED</small><b>{valid?stamp(s.updatedAt,ru):"—"}</b></div></div>
          {valid && s.reasonCodes.length ? <ul>{s.reasonCodes.slice(0,4).map((code,i)=><li key={code+i}><CheckCheck size={14}/>{decisionReason(code,ru)}</li>)}</ul>
            : <p>{txt(ru,"Данные не подтверждены; VETO не предлагает новую сделку.","Evidence is not verified; no new trade is proposed.")}</p>}
          <div className="vc-live-feedcard__recheck"><BellDot size={16}/><span><b>{txt(ru,"Условие пересмотра","Re-evaluate when")}</b>
            <small>{valid&&s.nextTrigger?decisionReason(s.nextTrigger,ru):txt(ru,"Появятся свежие проверенные данные.","New source-verified evidence arrives.")}</small></span></div>
          <p className="vc-live-feedcard__boundary"><Shield size={14}/>{txt(ru,
            "Это рыночное решение, не персональный совет и не торговый ордер. Entry/SL/TP не рассчитаны.",
            "Market decision only; not personalized advice or an order. Entry/SL/TP not computed.")}</p>
        </div> : null}
      </article>;
    })}
    <div className="vc-live-feed__bottom"><Radar size={20}/><p>{txt(ru,
      "VETO проверяет качество доказательств и может отказаться от входа. Никаких сигналов не создаётся при отсутствии достоверных источников.",
      "VETO checks evidence quality and may refuse an entry. No signals are fabricated when trustworthy data is missing.")}</p></div>
  </div>;
}
