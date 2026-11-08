import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, BarChart3, Bot,
  BrainCircuit, ChevronRight, CirclePause, FlaskConical, History,
  Play, ShieldCheck, ShieldAlert, Wallet,
} from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, Line, LineChart, ReferenceLine,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";
import { useActiveAsset } from "@/lib/active-asset-context";
import { useLiveMarkets } from "@/data/market/use-live-markets";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import { ServerPaperPortfolio } from "@/components/agent/server-paper-portfolio";
import { ServerPaperLab } from "@/components/agent/server-paper-lab";
import { PrivateHindsightLab } from "@/components/agent/private-hindsight-lab";
import { GovernedPaperDesk } from "@/components/agent/governed-paper-desk";
import { PaperCandlestickChart } from "@/components/agent/paper-candlestick-chart";
import "@/components/agent/paper-appearance.css";
import {
  beginPaperSession, executePaperFill, readPaperSession,
  paperMarkedEquity, paperQuoteTrusted, PAPER_STARTING_CASH,
  PAPER_MAX_EXPOSURE_FRACTION, PAPER_FEE_BPS, PAPER_SLIPPAGE_BPS,
  type PaperSession,
} from "@/domain/paper-session";
import {
  evaluatePaperAgent, type PaperAgentStrategy, type PaperAgentTick,
  type PaperAgentVerdict,
} from "@/domain/paper-agent";

export const Route = createFileRoute("/_shell/paper-trading")({
  head: () => ({ meta: [
    { title: "VETO Paper Trading — Agent Arena" },
    { name: "description", content: "A transparent visual virtual trading lab with observed market marks, controlled paper strategies and P&L." },
  ] }),
  component: PaperTradingTerminal,
});

const STORAGE = "veto:paper:manual-tab:v1:";
type DeskView = "server" | "governed" | "terminal" | "research" | "account" | "hindsight";
type AgentNote = { at: number; action: string; reason: string; symbol: string };
const STRATEGIES: Array<{ id: PaperAgentStrategy; name: string; ru: string; en: string }> = [
  { id: "MOMENTUM", name: "Velocity 4/12", ru: "Ускорение цены · подтверждение средних 4 и 12", en: "Observed price acceleration · 4/12 confirmation" },
  { id: "MEAN_REVERSION", name: "Mean Return", ru: "Отклонение от средней и подтверждённый отскок", en: "Deviation from a rolling mean followed by a rebound" },
  { id: "BREAKOUT", name: "Breakout Radar", ru: "Пробой наблюдаемого максимума за 12 тиков", en: "New breakout above a 12-observation high" },
];
const money = (x: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(x);
const number = (x: number) => new Intl.NumberFormat("en-US", { maximumFractionDigits: 7 }).format(x);
const signed = (x: number) => (x > 0 ? "+" : "") + x.toFixed(2);
const chartTheme = {
  contentStyle: { background: "var(--paper-panel-deep)", border: "1px solid var(--paper-border)", borderRadius: 12, color: "var(--paper-ink)", fontSize: 11 },
  labelStyle: { color: "var(--paper-secondary)" },
};
const readLocal = (symbol: string): PaperSession | null => {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE + symbol);
    return raw ? readPaperSession(JSON.parse(raw), symbol) : null;
  } catch { return null; }
};
function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={"min-w-0 rounded-[22px] border border-white/[.085] bg-[var(--paper-panel)] " + className}>{children}</section>;
}
function Kpi({ label, value, caption, tone = "default" }: { label: string; value: string; caption?: string; tone?: "default" | "good" | "bad" }) {
  return <div className="min-w-0 rounded-2xl border border-white/[.07] bg-white/[.025] p-4 sm:p-5">
    <div className="text-[10px] font-semibold uppercase tracking-[.14em] text-[color:var(--paper-secondary)]">{label}</div>
    <div className={"mt-2 truncate font-mono text-[clamp(1.2rem,2vw,1.75rem)] font-semibold tracking-tight " +
      (tone === "good" ? "text-[color:var(--paper-positive)]" : tone === "bad" ? "text-[color:var(--paper-negative)]" : "text-[color:var(--paper-ink)]")}>{value}</div>
    {caption && <p className="mt-1 text-[11px] leading-4 text-[color:var(--paper-secondary)]">{caption}</p>}
  </div>;
}
const dictionary = {
  ru: {
    title: "Рынок — наша лаборатория.",
    subtitle: "Реальные наблюдаемые цены. Виртуальный капитал. Стратегии VETO. Каждый результат — с доказуемой историей действий.",
    simulated: "ТОЛЬКО ВИРТУАЛЬНЫЕ СДЕЛКИ",
    terminal: "Терминал", research: "Эксперименты", account: "Серверный счёт",
    equity: "Виртуальный капитал", totalPnl: "Общий P&L", realized: "Реализованный P&L",
    exposure: "Экспозиция", priceChart: "НАБЛЮДАЕМЫЙ РЫНОК", liveMark: "Котировка", history: "С начала открытия страницы",
    pnlChart: "КРИВАЯ КАПИТАЛА", pnlNote: "Только события виртуальных исполнений и текущая оценка. Без придуманной истории.",
    agentTitle: "VETO / PAPER AGENT", agentSub: "Самостоятельная учебная торговля по выбранной стратегии",
    run: "Запустить агента", stop: "Остановить агента", running: "РАБОТАЕТ В ЭТОЙ ВКЛАДКЕ",
    paused: "АГЕНТ ОСТАНОВЛЕН", risk: "Контроль риска", open: "Открытая позиция",
    noPosition: "Нет открытой позиции", manual: "Ручная симуляция",
    buy: "КУПИТЬ ВИРТУАЛЬНО", close: "ЗАКРЫТЬ ВИРТУАЛЬНО", volume: "Объём покупки, USD",
    signal: "Решение стратегии", feed: "Источник данных", good: "СВЕЖИЕ НАБЛЮДЕНИЯ", stale: "НЕТ СВЕЖИХ ДАННЫХ",
    journal: "ЖУРНАЛ ВИРТУАЛЬНЫХ СДЕЛОК", waiting: "Пока сделок нет. Агент ждёт подтверждённую возможность, не создавая фиктивные результаты.",
    activity: "ЖУРНАЛ АГЕНТА", hypothesis: "Научные гипотезы VETO",
    reset: "Новая сессия", resetConfirm: "Текущий журнал виртуальных действий в этой вкладке будет заменён. Продолжить?",
    stopNote: "Автоторговля работает только пока эта вкладка открыта и активна. Это не серверный бот, нет доступа к биржевым ордерам.",
    sourceNote: "Источник: Hyperliquid · наблюдаемые mid/mark · условное исполнение с комиссией 10 bps и проскальзыванием 5 bps. Без плеча, шорта и реальных средств.",
    openScience: "Открыть Forward Research", noObservations: "График появится после поступления новых рыночных наблюдений. История не выдумывается.",
    riskLimit: "25% капитала · без плеча · стоп 0,75% / цель 1,25%",
    serverText: "Этот серверный Paper-счёт — отдельная система. Ручные и агентские сессии в браузере не меняют его баланс.",
    invalid: "Свежая цена отсутствует либо превышены защитные лимиты. Виртуальная операция отклонена.",
  },
  en: {
    title: "The market is our laboratory.",
    subtitle: "Observed market prices. Virtual capital. VETO strategies. Every result traced to modelled executions.",
    simulated: "SIMULATED TRADES ONLY",
    terminal: "Terminal", research: "Experiments", account: "Server account",
    equity: "Virtual equity", totalPnl: "Total P&L", realized: "Realized P&L",
    exposure: "Market exposure", priceChart: "OBSERVED MARKET", liveMark: "Market mark", history: "Observed since opening this page",
    pnlChart: "EQUITY CURVE", pnlNote: "Only modeled execution events plus current mark. No invented price history.",
    agentTitle: "VETO / PAPER AGENT", agentSub: "Autonomous simulated trades using the selected protocol",
    run: "Start agent", stop: "Stop agent", running: "RUNNING IN THIS TAB",
    paused: "AGENT STOPPED", risk: "Risk controls", open: "Open position",
    noPosition: "No open position", manual: "Manual simulation",
    buy: "VIRTUAL BUY", close: "VIRTUAL CLOSE", volume: "Buy notional, USD",
    signal: "Strategy decision", feed: "Market source", good: "FRESH OBSERVATIONS", stale: "NO FRESH EVIDENCE",
    journal: "SIMULATED EXECUTION LEDGER", waiting: "No fills yet. The agent waits for a supported signal rather than inventing trades.",
    activity: "AGENT DECISION LOG", hypothesis: "VETO research hypotheses",
    reset: "New session", resetConfirm: "Replace the virtual action ledger in this tab?",
    stopNote: "Automation runs only while this tab is open and active. Not a server worker and cannot place real exchange orders.",
    sourceNote: "Source: observed Hyperliquid mid/mark. Hypothetical 10 bps fees and 5 bps adverse slippage. No leverage, short selling or real capital.",
    openScience: "Open Forward Research", noObservations: "The chart will populate from new observed prices. No fabricated historical candles.",
    riskLimit: "25% cash-only exposure · 0.75% stop / 1.25% target",
    serverText: "The server paper account is separate: simulated browser actions cannot change server holdings.",
    invalid: "No fresh original quote, or risk limit failed. The modeled fill was blocked.",
  },
};

function PaperTradingTerminal() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const t = dictionary[ru ? "ru" : "en"];
  const { symbol } = useActiveAsset();
  const live = useLiveMarkets([symbol]);
  const now = useEvidenceClock();
  const market = live.bySymbol[symbol];
  const trusted = paperQuoteTrusted(market, live.connection, now, symbol);
  const [view, setView] = useState<DeskView>("server");
  const [hindsightAllowed, setHindsightAllowed] = useState(false);
  useEffect(() => {
    if (!supabase) return;
    let mounted = true;
    void supabase.auth.getUser().then(({data:{user}}) => {
      if(mounted) setHindsightAllowed(user?.app_metadata?.veto_private_hindsight_access === true);
    });
    const {data:{subscription}} = supabase.auth.onAuthStateChange((_event,session) => {
      const allowed = session?.user?.app_metadata?.veto_private_hindsight_access === true;
      setHindsightAllowed(allowed);
      if (!allowed) setView(previous => previous === "hindsight" ? "server" : previous);
    });
    return () => { mounted = false; subscription.unsubscribe(); };
  }, []);
  const [session, setSession] = useState<PaperSession | null>(null);
  const [ticks, setTicks] = useState<PaperAgentTick[]>([]);
  const [agentEnabled, setAgentEnabled] = useState(false);
  const [strategy, setStrategy] = useState<PaperAgentStrategy>("MOMENTUM");
  const [orderUsd, setOrderUsd] = useState("100");
  const [statusText, setStatusText] = useState("");
  const [verdict, setVerdict] = useState<PaperAgentVerdict | null>(null);
  const [notes, setNotes] = useState<AgentNote[]>([]);
  const processedAt = useRef(0);

  useEffect(() => {
    setSession(readLocal(symbol) ?? beginPaperSession(symbol, 1000, Date.now() - 1));
    setTicks([]);
    setAgentEnabled(false);
    setVerdict(null);
    setNotes([]);
    setStatusText("");
    processedAt.current = 0;
  }, [symbol]);

  useEffect(() => {
    if (!session || session.symbol !== symbol || typeof window === "undefined") return;
    try { window.sessionStorage.setItem(STORAGE + symbol, JSON.stringify(session)); }
    catch { setStatusText(ru ? "Браузер запретил сохранение этой вкладки." : "Tab storage is unavailable."); }
  }, [session, symbol, ru]);

  const current = session?.symbol === symbol ? session : null;
  const quoteAt = market?.provenance?.priceObservedAt ?? 0;
  useEffect(() => {
    if (!trusted || !market || !Number.isFinite(quoteAt) || quoteAt <= 0) return;
    setTicks(previous => {
      if (previous.some(p => p.at === quoteAt) || quoteAt <= (previous.at(-1)?.at ?? 0)) return previous;
      return [...previous, { at: quoteAt, price: market.price }].slice(-240);
    });
  }, [trusted, quoteAt, market?.price, market]);

  // The agent NEVER accesses real execution, server portfolios, broker tokens,
  // or studies. Its only write is the same limited tab-local session as manual practice.
  useEffect(() => {
    if (!agentEnabled || !current || !market || !trusted || typeof document === "undefined" ||
      document.visibilityState !== "visible") return;
    const tick = ticks.at(-1);
    if (!tick || tick.at !== quoteAt || tick.at <= processedAt.current) return;
    processedAt.current = tick.at;

    if (market.liquidityScore < 30 || market.volatilityScore > 90) {
      setVerdict({ action: "WAIT", reason: "VETO_CONTEXT_RISK_GATE", strength: 0, reference: null });
      return;
    }
    const fill = current.fills.at(-1);
    const decision = evaluatePaperAgent({
      strategy, ticks, holding: current.quantity > 0,
      entryPrice: current.quantity > 0 ? current.costBasisUsd / current.quantity : null,
      lastFillAt: fill ? Date.parse(fill.at) : null,
      now: Date.now(),
    });
    setVerdict(decision);
    if (decision.action === "WAIT") return;
    const equityNow = paperMarkedEquity(current, market, live.connection, Date.now());
    if (equityNow === null) return;
    const amount = Math.min(current.cashUsd / 1.001, equityNow * 0.19);
    const outcome = executePaperFill(current, decision.action,
      decision.action === "BUY" ? amount : null, market, live.connection, Date.now());
    if (!outcome.ok) {
      setStatusText(outcome.reason);
      return;
    }
    setSession(outcome.session);
    setStatusText("");
    setNotes(prev => [{ at: Date.now(), action: decision.action, reason: decision.reason, symbol }, ...prev].slice(0, 12));
  }, [agentEnabled, current, market, trusted, ticks, quoteAt, strategy, symbol, live.connection]);

  const equity = current ? paperMarkedEquity(current, market, live.connection, now) : null;
  const exposure = current && trusted && market ? current.quantity * market.price : null;
  const totalPnl = current && equity !== null ? equity - current.initialCashUsd : null;
  const unrealizedPnl = current && exposure !== null ? exposure - current.costBasisUsd : null;
  const quoteSeries = useMemo(() => ticks.map(tick => ({
    at: tick.at, label: new Date(tick.at).toLocaleTimeString(ru ? "ru-RU" : "en-US"),
    price: tick.price,
  })), [ticks, ru]);
  const equitySeries = useMemo(() => {
    if (!current) return [];
    const entries = [{
      at: Date.parse(current.startedAt), equity: current.initialCashUsd, label: ru ? "Старт" : "Start",
    }, ...current.fills.map(fill => ({
      at: Date.parse(fill.at), equity: fill.equityAtFillUsd,
      label: new Date(fill.at).toLocaleTimeString(ru ? "ru-RU" : "en-US"),
    }))];
    if (equity !== null && trusted && market && quoteAt > (entries.at(-1)?.at ?? 0)) {
      entries.push({ at: quoteAt, equity, label: ru ? "Сейчас" : "Now" });
    }
    return entries;
  }, [current, equity, trusted, market, quoteAt, ru]);

  const reference = current?.quantity ? current.costBasisUsd / current.quantity : null;
  const marginStyle = { color: "var(--paper-axis)", fontSize: 10 };
  function manual(action: "BUY" | "CLOSE") {
    if (!current) return;
    const result = executePaperFill(current, action,
      action === "BUY" ? Number(orderUsd) : null, market, live.connection, Date.now());
    if (result.ok) {
      setSession(result.session);
      setStatusText("");
      setNotes(prev => [{ at: Date.now(), action, reason: "MANUAL_PAPER", symbol }, ...prev].slice(0, 12));
    } else setStatusText(result.reason);
  }
  function newSession(balance: number) {
    if (current?.fills.length && !window.confirm(t.resetConfirm)) return;
    setAgentEnabled(false);
    setSession(beginPaperSession(symbol, balance, Date.now() - 1));
    setNotes([]);
    setVerdict(null);
    setStatusText("");
    processedAt.current = quoteAt;
  }
  const markLabel = trusted && market ? money(market.price) : "—";
  const resultTone = (totalPnl ?? 0) > 0 ? "good" : (totalPnl ?? 0) < 0 ? "bad" : "default";

  return <main className="veto-paper-arena min-w-0 space-y-5 pb-14">
    <div className={"paper-screen-header relative isolate overflow-hidden rounded-[22px] border border-[var(--paper-border)] bg-[var(--paper-panel-deep)] " + (view === "server" ? "p-4 sm:p-5 lg:p-6" : "p-5 sm:p-7 lg:p-9")}>
      
      <div className="relative flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-[.2em] text-[color:var(--paper-brand)]">
            <span className="inline-flex h-2 w-2 rounded-full bg-[#ff553d]" /> VETO INTELLIGENCE
            <span className="text-[color:var(--paper-secondary)]">/</span> PAPER TRADING ARENA <span className="text-[color:var(--paper-secondary)]">/</span> 01
          </div>
          <h1 className={(view === "server" ? "mt-2 text-[clamp(1.6rem,3.2vw,2.5rem)]" : "mt-4 text-[clamp(2.1rem,4.4vw,4.1rem)]") + " font-semibold leading-[1.08] tracking-[-.045em]"}>{view === "server" ? "VETO Paper Trading" : view === "governed" ? "VETO Governed Paper" : view === "hindsight" ? "VETO Private Hindsight" : t.title}</h1>
          <p className={(view === "server" ? "mt-2" : "mt-4") + " max-w-xl text-xs leading-5 text-[color:var(--paper-secondary)]"}>{view === "server" ? (ru ? "Свечи реального рынка · Автономные виртуальные агенты · Проверяемый P&L" : "Observed candles · Autonomous paper agents · Traceable P&L")
 : view === "governed" ? (ru ? "Настоящие решения VETO · Единый Risk Engine · Виртуальные исполнения" : "Recorded VETO decisions · Shared risk policy · Simulated executions") : view === "hindsight" ? (ru ? "Закрытые свечи · сделки задним числом · приватный учебный сценарий, не реальная доходность" : "Closed bars · retrospective hypothetical trades · private simulation, not performance") : t.subtitle}</p>
        </div>
        <div className="flex max-w-full flex-wrap items-center gap-2 lg:max-w-[340px] lg:justify-end">
          <div className="inline-flex min-h-10 items-center gap-2 rounded-full border border-white/10 bg-white/[.035] px-4 text-[10px] font-bold uppercase tracking-[.13em] text-[color:var(--paper-secondary)]">
            <ShieldCheck size={14} />{t.simulated}
          </div>
          <div className={"inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-[10px] font-bold tracking-wider " +
            (trusted ? "border-emerald-400/20 bg-emerald-400/[.07] text-[color:var(--paper-positive)]" : "border-amber-400/20 bg-amber-400/[.07] text-[color:var(--paper-warning)]")}>
            <span className={"h-2 w-2 rounded-full " + (trusted ? "bg-emerald-300" : "bg-amber-300")} />
            {trusted ? t.good : t.stale}
          </div>
        </div>
      </div>
      <div className={"relative flex flex-wrap items-center gap-2 border-t border-white/10 " + (view === "server" ? "mt-4 pt-3" : "mt-7 pt-5")} role="tablist" aria-label="Paper arena">
        {([["server", ru ? "Терминал 24/7" : "24/7 Trading Desk"], ["governed", ru ? "VETO / Единый интеллект" : "Governed Paper"], ["terminal", ru ? "Ручная практика" : "Manual practice"], ["research", t.research], ["account", t.account], ["hindsight", "After Trade · Private"]] as const).filter(([id]) => id !== "hindsight" || hindsightAllowed).map(([id, label]) =>
          <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => setView(id)}
            className={"min-h-11 rounded-xl px-4 text-xs font-semibold transition " + (view === id ?
              "border border-[var(--paper-accent-border)] bg-[var(--paper-accent-muted)] text-[color:var(--paper-ink)]" : "bg-white/[.045] text-[color:var(--paper-secondary)] hover:bg-white/10")}>{label}</button>)}
      </div>
    </div>

    {view === "server" && <ServerPaperLab ru={ru} />}
    {view === "governed" && <GovernedPaperDesk ru={ru} />}
    {view === "hindsight" && hindsightAllowed && <PrivateHindsightLab ru={ru} />}

    {view === "terminal" && <>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Kpi label={t.equity} value={equity === null ? "—" : money(equity)} caption={equity === null ? t.stale : "Indicative marked equity"} />
        <Kpi label={t.totalPnl} value={totalPnl === null ? "—" : money(totalPnl)} caption={totalPnl === null || !current ? "—" : signed(totalPnl / current.initialCashUsd * 100) + "%"} tone={resultTone} />
        <Kpi label={t.realized} value={current ? money(current.realizedNetPnlUsd) : "—"} caption="Net / modeled costs" tone={current && current.realizedNetPnlUsd >= 0 ? "good" : "bad"} />
        <Kpi label={t.exposure} value={exposure === null ? "—" : money(exposure)} caption={t.riskLimit} />
      </div>

      <div className="grid min-w-0 gap-4 2xl:grid-cols-[minmax(0,1.8fr)_minmax(330px,.82fr)]">
        <div className="min-w-0 space-y-3">
          <PaperCandlestickChart symbol={symbol} ru={ru} fills={current?.fills.map(fill => ({side:fill.action,created_at:fill.at,modeled_price:fill.modeledFillPrice})) ?? []} />
          <details className="rounded-xl border border-white/[.09] bg-[var(--paper-panel)]">
            <summary className="cursor-pointer px-5 py-3 text-xs font-semibold text-[color:var(--paper-secondary)]">
              {ru ? "Дополнительно · поток котировок в этой вкладке и рыночный контекст" : "Additional · observed ticks in this tab and market context"}
            </summary>
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[.06] p-5 sm:p-6">
            <div><div className="text-[10px] font-bold uppercase tracking-[.17em] text-[color:var(--paper-secondary)]">{t.priceChart}</div>
              <div className="mt-2 flex flex-wrap items-baseline gap-3">
                <span className="text-3xl font-semibold tracking-tight">{symbol} <span className="text-[color:var(--paper-secondary)]">/ USD</span></span>
                <span className="font-mono text-2xl text-[color:var(--paper-ink)]">{markLabel}</span>
                {trusted && market && <span className={"font-mono text-xs " + (market.change24h >= 0 ? "text-[color:var(--paper-positive)]" : "text-[color:var(--paper-negative)]")}>{signed(market.change24h)}% / 24h</span>}
              </div>
              <p className="mt-2 text-xs text-[color:var(--paper-secondary)]">{t.history} · HYPERLIQUID</p>
            </div>
            <div className="flex items-center gap-2 rounded-full border border-white/10 px-3 py-2 text-[10px] text-[color:var(--paper-secondary)]">
              <Activity size={13} />{quoteSeries.length} OBSERVATIONS
            </div>
          </div>
          <div className="px-2 pt-5 sm:px-5">
            {quoteSeries.length >= 2 ?
              <ResponsiveContainer width="100%" height={340}>
                <AreaChart data={quoteSeries} margin={{ top: 8, right: 18, bottom: 8, left: 0 }}>
                  <defs><linearGradient id="vetoPaperPrice" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ec8372" stopOpacity={0.2} />
                    <stop offset="100%" stopColor="#ec8372" stopOpacity={0} />
                  </linearGradient></defs>
                  <CartesianGrid stroke="var(--paper-grid)" strokeDasharray="3 6" vertical={false} opacity={0.5} />
                  <XAxis dataKey="at" type="number" domain={["dataMin", "dataMax"]} tickFormatter={v => new Date(v).toLocaleTimeString(ru ? "ru-RU" : "en-US", {hour:"2-digit",minute:"2-digit"})}
                    stroke="var(--paper-axis)" tick={marginStyle} axisLine={false} tickLine={false} minTickGap={35} />
                  <YAxis dataKey="price" domain={["auto", "auto"]} stroke="var(--paper-axis)" width={74}
                    tickFormatter={v => number(Number(v))} tick={marginStyle} axisLine={false} tickLine={false} />
                  <Tooltip {...chartTheme} labelFormatter={v => new Date(Number(v)).toLocaleTimeString(ru ? "ru-RU" : "en-US")}
                    formatter={v => [money(Number(v)), t.liveMark]} />
                  <Area type="monotone" dataKey="price" stroke="var(--paper-brand)" strokeWidth={2.4} fill="url(#vetoPaperPrice)" isAnimationActive={false} />
                  {reference !== null && <ReferenceLine y={reference} stroke="var(--paper-axis)" strokeDasharray="4 5" label={{ value: "ENTRY", fill: "var(--paper-axis)", fontSize: 9, position: "insideTopRight" }} />}
                </AreaChart>
              </ResponsiveContainer> :
              <div className="flex h-[340px] flex-col items-center justify-center gap-3 text-center text-sm text-[color:var(--paper-secondary)]">
                <Activity size={30} className="text-[color:var(--paper-negative)]" />{t.noObservations}
              </div>}
          </div>
          <div className="grid grid-cols-2 gap-3 border-t border-white/[.055] px-5 py-4 text-xs sm:grid-cols-4">
            <div><div className="text-[color:var(--paper-secondary)]">VETO MOMENTUM</div><div className="mt-1 font-mono text-[color:var(--paper-secondary)]">{trusted && market ? market.momentumScore + " / 100" : "—"}</div></div>
            <div><div className="text-[color:var(--paper-secondary)]">LIQUIDITY</div><div className="mt-1 font-mono text-[color:var(--paper-secondary)]">{trusted && market ? market.liquidityScore + " / 100" : "—"}</div></div>
            <div><div className="text-[color:var(--paper-secondary)]">FUNDING</div><div className="mt-1 font-mono text-[color:var(--paper-secondary)]">{trusted && market ? (market.fundingRate * 100).toFixed(4) + "%" : "—"}</div></div>
            <div><div className="text-[color:var(--paper-secondary)]">PRICE UTC</div><div className="mt-1 font-mono text-[color:var(--paper-secondary)]">{trusted && quoteAt ? new Date(quoteAt).toLocaleTimeString("en-GB", { timeZone:"UTC" }) : "—"}</div></div>
          </div>
        </Card>
          </details>
        </div>

        <div className="min-w-0 space-y-4">
          <Card className="overflow-hidden">
            <div className="border-b border-white/[.07] bg-gradient-to-r from-[#bb5145]/[.13] to-transparent p-5">
              <div className="flex items-start justify-between gap-2">
                <div><div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.18em] text-[color:var(--paper-negative)]"><Bot size={16} /> {t.agentTitle}</div>
                  <h2 className="mt-2 text-xl font-semibold">{t.agentSub}</h2></div>
                <span className={"rounded-full border px-2.5 py-1 text-[9px] font-bold " + (agentEnabled ? "border-emerald-400/30 text-[color:var(--paper-positive)]" : "border-white/15 text-[color:var(--paper-secondary)]")}>{agentEnabled ? "ARMED" : "OFF"}</span>
              </div>
            </div>
            <div className="space-y-4 p-5">
              <label className="grid gap-2 text-[11px] text-[color:var(--paper-secondary)]">STRATEGY / EXPERIMENTAL PROTOCOL
                <select value={strategy} onChange={e => { setStrategy(e.target.value as PaperAgentStrategy); setAgentEnabled(false); setVerdict(null); }}
                  className="min-h-12 w-full rounded-xl border border-white/15 bg-[var(--paper-inset)] px-3 text-sm font-semibold text-[color:var(--paper-ink)]">
                  {STRATEGIES.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
                </select>
              </label>
              <p className="min-h-9 text-xs leading-5 text-[color:var(--paper-secondary)]">{STRATEGIES.find(s => s.id === strategy)?.[ru ? "ru" : "en"]}</p>
              <div className="rounded-xl border border-white/[.08] bg-black/20 p-3">
                <div className="text-[10px] uppercase tracking-[.12em] text-[color:var(--paper-secondary)]">{t.signal}</div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span className={"rounded-md px-2 py-1 font-mono text-xs font-bold " + (verdict?.action === "BUY" ? "bg-emerald-400/10 text-[color:var(--paper-positive)]" :
                    verdict?.action === "CLOSE" ? "bg-rose-400/10 text-[color:var(--paper-negative)]" : "bg-white/10 text-[color:var(--paper-secondary)]")}>{verdict?.action ?? "WAIT"}</span>
                  <span className="min-w-0 break-words font-mono text-[10px] text-[color:var(--paper-secondary)]">{verdict?.reason ?? "AGENT_NOT_RUNNING"}</span>
                </div>
              </div>
              <button type="button" onClick={() => {
                if (agentEnabled) setAgentEnabled(false);
                else { setAgentEnabled(true); processedAt.current = quoteAt; }
              }} className={"flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition " +
                (agentEnabled ? "border border-rose-300/25 bg-rose-300/[.07] text-[color:var(--paper-negative)] hover:bg-rose-300/[.12]" : "bg-[#ec8073] text-[#260d0b] hover:bg-[#ffa092]")}>
                {agentEnabled ? <CirclePause size={17} /> : <Play size={17} />}{agentEnabled ? t.stop : t.run}
              </button>
              <p className="text-[11px] leading-5 text-[color:var(--paper-secondary)]">{t.stopNote}</p>
              <div className="flex items-start gap-2 rounded-xl border border-emerald-400/10 bg-emerald-400/[.04] p-3 text-xs text-[color:var(--paper-secondary)]">
                <ShieldCheck size={16} className="mt-0.5 shrink-0 text-[color:var(--paper-positive)]" /><span>{t.riskLimit}</span>
              </div>
            </div>
          </Card>
          <Card className="p-5">
            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.15em] text-[color:var(--paper-secondary)]"><Wallet size={15} />{t.open}</div>
            {current && current.quantity > 0 ? <div className="mt-3">
              <div className="text-xl font-semibold">{number(current.quantity)} {symbol}</div>
              <div className="mt-2 text-xs text-[color:var(--paper-secondary)]">ENTRY {reference !== null ? money(reference) : "—"}</div>
              <div className={"mt-2 font-mono text-xl font-semibold " + ((unrealizedPnl ?? 0) >= 0 ? "text-[color:var(--paper-positive)]" : "text-[color:var(--paper-negative)]")}>{unrealizedPnl === null ? "—" : money(unrealizedPnl)}</div>
            </div> : <p className="mt-3 text-xs text-[color:var(--paper-secondary)]">{t.noPosition}</p>}
          </Card>
        </div>
      </div>

      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.28fr)_minmax(320px,.72fr)]">
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.065] p-5">
            <div><h2 className="text-sm font-bold tracking-[.1em]">{t.pnlChart}</h2><p className="mt-1 text-[11px] text-[color:var(--paper-secondary)]">{t.pnlNote}</p></div>
            <BarChart3 size={18} className="text-[color:var(--paper-negative)]" />
          </div>
          {equitySeries.length > 1 ? <div className="px-3 pt-5 sm:px-5">
            <ResponsiveContainer width="100%" height={245}>
              <LineChart data={equitySeries}>
                <CartesianGrid stroke="var(--paper-grid)" strokeDasharray="3 6" vertical={false} opacity={0.5} />
                <XAxis dataKey="label" minTickGap={35} tick={marginStyle} stroke="var(--paper-axis)" axisLine={false} tickLine={false} />
                <YAxis domain={["auto", "auto"]} tickFormatter={v => money(Number(v))} tick={marginStyle} stroke="var(--paper-axis)" width={76} axisLine={false} tickLine={false}/>
                <Tooltip {...chartTheme} formatter={v => [money(Number(v)), t.equity]} />
                <Line dataKey="equity" type="linear" stroke="var(--paper-positive)" strokeWidth={2.5} dot={{ r: 3, strokeWidth: 1 }} isAnimationActive={false} />
                {current && <ReferenceLine y={current.initialCashUsd} stroke="var(--paper-axis)" strokeDasharray="4 5" />}
              </LineChart>
            </ResponsiveContainer>
          </div> : <div className="flex h-[245px] items-center justify-center text-center text-xs text-[color:var(--paper-secondary)]">{t.pnlNote}</div>}
          <div className="flex flex-wrap gap-3 border-t border-white/[.06] p-5 text-xs text-[color:var(--paper-secondary)]">
            <span>{t.realized}: <b className="text-[color:var(--paper-ink)]">{current ? money(current.realizedNetPnlUsd) : "—"}</b></span>
            <span>{t.open}: <b className="text-[color:var(--paper-ink)]">{unrealizedPnl === null ? "—" : money(unrealizedPnl)}</b></span>
            <span>FEES: <b className="text-[color:var(--paper-ink)]">{current ? money(current.totalFeesUsd) : "—"}</b></span>
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between"><h2 className="text-sm font-bold tracking-[.1em]">{t.manual}</h2><span className="text-[10px] text-[color:var(--paper-secondary)]">PAPER ONLY</span></div>
          <div className="mt-5 flex flex-wrap items-end gap-3">
            <label className="grid min-w-0 flex-1 gap-2 text-xs text-[color:var(--paper-secondary)]">{t.volume}
              <input type="number" min="1" step="1" inputMode="decimal" value={orderUsd} onChange={e => setOrderUsd(e.target.value)}
                className="min-h-12 min-w-0 w-full rounded-xl border border-white/15 bg-[var(--paper-inset)] px-4 text-base text-[color:var(--paper-ink)]" />
            </label>
            <label className="grid gap-2 text-xs text-[color:var(--paper-secondary)]">{t.reset}
              <select value={current?.initialCashUsd ?? 1000} onChange={e => newSession(Number(e.target.value))}
                className="min-h-12 rounded-xl border border-white/15 bg-[var(--paper-inset)] px-2 text-sm text-[color:var(--paper-ink)]">
                {PAPER_STARTING_CASH.map(v => <option value={v} key={v}>{money(v)}</option>)}
              </select>
            </label>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <button type="button" disabled={!trusted || !current || current.fills.length >= 100 || !Number.isFinite(Number(orderUsd)) || Number(orderUsd) < 1}
              onClick={() => manual("BUY")} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-emerald-400/15 px-2 text-[11px] font-bold text-[color:var(--paper-positive)] transition hover:bg-emerald-400/25 disabled:cursor-not-allowed disabled:opacity-30">
              <ArrowUpRight size={17}/>{t.buy}
            </button>
            <button type="button" disabled={!trusted || !current || current.quantity <= 0}
              onClick={() => manual("CLOSE")} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-rose-400/15 px-2 text-[11px] font-bold text-[color:var(--paper-negative)] transition hover:bg-rose-400/25 disabled:cursor-not-allowed disabled:opacity-30">
              <ArrowDownRight size={17}/>{t.close}
            </button>
          </div>
          {statusText && <p role="alert" className="mt-3 break-words text-xs text-[color:var(--paper-warning)]">{statusText} · {t.invalid}</p>}
          <p className="mt-4 text-[11px] leading-5 text-[color:var(--paper-secondary)]">{t.sourceNote}</p>
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-white/[.035] p-3 text-[11px] text-[color:var(--paper-secondary)]"><ShieldAlert size={14}/>
            MAX EXPOSURE {Math.round(PAPER_MAX_EXPOSURE_FRACTION * 100)}% · {PAPER_FEE_BPS}+{PAPER_SLIPPAGE_BPS} bps / side
          </div>
        </Card>
      </div>

      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(300px,.65fr)]">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/[.06] p-5"><h2 className="flex items-center gap-2 text-sm font-bold tracking-[.08em]"><History size={16} />{t.journal}</h2><span className="font-mono text-xs text-[color:var(--paper-secondary)]">{current?.fills.length ?? 0}</span></div>
          {current?.fills.length ? <div className="overflow-x-auto">
            <table className="w-full min-w-[580px] text-left text-xs">
              <thead><tr className="border-b border-white/[.06] text-[10px] uppercase tracking-[.13em] text-[color:var(--paper-secondary)]"><th className="px-5 py-3">UTC</th><th className="px-3 py-3">SIDE</th><th className="px-3 py-3">PRICE</th><th className="px-3 py-3">SIZE</th><th className="px-3 py-3">FEE</th><th className="px-5 py-3 text-right">REALIZED P&L</th></tr></thead>
              <tbody>{[...current.fills].reverse().slice(0, 12).map((fill, index) => <tr key={fill.at + index} className="border-b border-white/[.035] text-[color:var(--paper-secondary)]"><td className="whitespace-nowrap px-5 py-3 font-mono text-[color:var(--paper-secondary)]">{new Date(fill.at).toLocaleTimeString("en-GB",{timeZone:"UTC"})}</td><td className={"px-3 py-3 font-bold " + (fill.action === "BUY" ? "text-[color:var(--paper-positive)]" : "text-[color:var(--paper-negative)]")}>{fill.action}</td><td className="px-3 py-3 font-mono">{money(fill.modeledFillPrice)}</td><td className="px-3 py-3 font-mono">{number(fill.quantity)}</td><td className="px-3 py-3 font-mono">{money(fill.feeUsd)}</td><td className="px-5 py-3 text-right font-mono">{money(fill.realizedNetPnlUsd)}</td></tr>)}</tbody>
            </table>
          </div> : <p className="p-6 text-xs leading-6 text-[color:var(--paper-secondary)]">{t.waiting}</p>}
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between"><h2 className="flex items-center gap-2 text-sm font-bold tracking-[.09em]"><BrainCircuit size={17} />{t.activity}</h2><span className="text-xs text-[color:var(--paper-secondary)]">{notes.length}</span></div>
          <div className="mt-5 space-y-3">{notes.length ? notes.map((note, i) =>
            <div key={note.at + i} className="flex items-start gap-3 border-b border-white/[.07] pb-3 text-xs"><span className={"mt-1 h-2 w-2 shrink-0 rounded-full " + (note.action === "BUY" ? "bg-emerald-300" : "bg-rose-300")} /><div className="min-w-0"><div className="font-bold text-[color:var(--paper-ink)]">{note.action} / {note.symbol}</div><div className="mt-1 break-words font-mono text-[10px] text-[color:var(--paper-secondary)]">{note.reason}</div><time className="mt-1 block text-[10px] text-[color:var(--paper-secondary)]">{new Date(note.at).toLocaleTimeString(ru ? "ru-RU" : "en-US")}</time></div></div>) :
            <p className="text-xs leading-6 text-[color:var(--paper-secondary)]">{t.waiting}</p>}</div>
        </Card>
      </div>
    </>}

    {view === "research" && <div className="grid gap-4 md:grid-cols-3">
      {STRATEGIES.map((item, index) => <Card key={item.id} className="group p-6">
        <div className="flex items-center justify-between text-[color:var(--paper-negative)]"><span className="text-[10px] font-bold tracking-[.2em]">EXPERIMENT / 0{index + 1}</span><FlaskConical size={19}/></div>
        <h2 className="mt-6 text-2xl font-semibold">{item.name}</h2><p className="mt-3 min-h-14 text-sm leading-6 text-[color:var(--paper-secondary)]">{item[ru ? "ru" : "en"]}</p>
        <button type="button" onClick={() => { setAgentEnabled(false); setStrategy(item.id); setView("terminal"); }}
          className="mt-6 flex min-h-11 w-full items-center justify-between border-t border-white/10 pt-3 text-xs font-semibold text-[color:var(--paper-negative)]">
          {ru ? "Открыть в терминале" : "Open in terminal"} <ChevronRight size={16}/></button>
      </Card>)}
      <Card className="p-6 md:col-span-3"><div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="text-xl font-bold">{t.hypothesis}</h2><p className="mt-2 text-xs leading-5 text-[color:var(--paper-secondary)]">{ru ? "Научный Forward Paper ведёт независимый протокол. Он не является записью сделок браузерного агента." : "Prospective forward research runs a separate protocol and does not inherit the browser agent’s fills."}</p></div>
        <Link to="/forward-paper" className="flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-4 text-xs font-semibold">{t.openScience}<ArrowRight size={15}/></Link>
      </div><div className="mt-5 flex flex-wrap gap-2"><Link to="/alpha-factory" className="rounded-lg bg-white/5 px-4 py-3 text-xs">Alpha Factory ↗</Link><Link to="/research-ops" className="rounded-lg bg-white/5 px-4 py-3 text-xs">Research Lab ↗</Link><Link to="/playbooks" className="rounded-lg bg-white/5 px-4 py-3 text-xs">Strategy Playbooks ↗</Link></div></Card>
    </div>}

    {view === "account" && <div className="space-y-4">
      <Card className="p-5"><div className="flex items-start gap-3"><ShieldCheck size={20} className="shrink-0 text-[color:var(--paper-positive)]" /><div><h2 className="font-bold">VETO / SERVER PAPER</h2><p className="mt-2 text-sm leading-6 text-[color:var(--paper-secondary)]">{t.serverText}</p></div></div></Card>
      <ServerPaperPortfolio ru={ru}/>
      <Link to="/bots" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 px-4 text-xs font-semibold">VETO Agent / Server Control <ArrowRight size={14}/></Link>
    </div>}
    <footer className="flex flex-wrap items-center gap-3 px-1 py-5 text-[10px] font-medium uppercase tracking-[.13em] text-[color:var(--paper-secondary)]">
      <span>VETO / MARGARYAN LABS</span><span>·</span><span>{t.simulated}</span><span>·</span><span>NO EXCHANGE ORDERS</span><span>·</span>
      <Link to="/forward-paper" className="text-[color:var(--paper-negative)] hover:text-[color:var(--paper-ink)]">{t.openScience} →</Link>
    </footer>
  </main>;
}
