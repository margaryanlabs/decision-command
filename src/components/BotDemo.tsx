"use client";

/** Public VETO Charts demo. Client-only, no server bot/account/pricing changes.
 * BACKTEST samples are chronological, never cherry-picked or merged into LIVE.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity, ArrowRight, BarChart3, Bot, BrainCircuit, CheckCircle2, CirclePause, Clock3,
  Lock, LoaderCircle, Play, RotateCcw, ShieldCheck, X,
} from "lucide-react";
import { CFG, unrealized, type Trade } from "@/lib/paper/engine";
import { STRATEGIES, type StrategyId } from "@/lib/paper/strategies";
import {
  createSession, fetchClosedBars, fetchHistory, fetchMarketQuotes, load, reset, save,
  sessionStats, tick, type PaperSession, type PaperStats,
} from "@/lib/paper/session";

const SESSION_ID = "public-v1";
const BOOT_STEPS_RU = [
  "Подключение к Hyperliquid",
  "Синхронизация закрытых свечей",
  "Прогон истории за 90 дней",
  "Запуск Paper Bot",
] as const;
const BOOT_STEPS_EN = [
  "Connecting to Hyperliquid",
  "Synchronizing closed candles",
  "Evaluating 90-day history",
  "Starting Paper Bot",
] as const;
const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
const usd = (value: number) => new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", maximumFractionDigits: 2,
}).format(Number.isFinite(value) ? value : 0);
const pct = (value: number | null) => value === null ? "—" : value.toFixed(1) + "%";
const ratio = (value: number | null) => value === null ? "—" :
  value === Infinity ? "∞" : value.toFixed(2);
const clock = (time: number) => new Intl.DateTimeFormat("ru-RU", {
  day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
}).format(time);
const formatR = (value: number) => (value >= 0 ? "+" : "") + value.toFixed(2) + "R";
const surface = {
  background: "var(--v19-panel,var(--v10-surface))",
  borderColor: "var(--v19-line,var(--v10-line))",
  color: "var(--v19-text,var(--v10-text))",
};
const dim = { color: "var(--v19-muted,var(--v10-muted))" };
const good = { color: "var(--v10-positive,#33b89d)" };
const bad = { color: "var(--v10-negative,#ec727c)" };

function Metric({ label, value, positive }: {
  label: string; value: string; positive?: boolean | null;
}) {
  return <div className="min-w-0 rounded-lg border p-2.5" style={surface}>
    <span className="block text-[10px] font-semibold uppercase tracking-[0.08em]" style={dim}>
      {label}
    </span>
    <strong className="mt-1 block truncate font-mono text-[16px] tabular-nums"
      style={positive == null ? {} : positive ? good : bad}>{value}</strong>
  </div>;
}

function TradeRow({ trade }: { trade: Trade }) {
  const profit = trade.pnl ?? 0;
  const isWin = profit > 0;
  return <div className="flex min-w-0 items-start justify-between gap-2 border-b py-2.5 last:border-b-0"
    style={{ borderColor: "var(--v19-line,var(--v10-line))" }}
    data-demo-trade-source={trade.source}>
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-1.5">
        <b className="font-mono text-xs">{trade.coin}</b>
        <span className="rounded px-1.5 py-0.5 font-mono text-[9px] font-bold"
          style={{ background: trade.side === "LONG" ? "#33b89d22" : "#ec727c22",
            color: trade.side === "LONG" ? "#33b89d" : "#ec727c" }}>{trade.side}</span>
        <span className="rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold"
          style={{ ...dim, borderColor: "var(--v19-line,var(--v10-line))" }}>
          {trade.source}
        </span>
      </div>
      <span className="mt-1 block font-mono text-[10px]" style={dim}>
        {clock(trade.closedAt ?? trade.enteredAt)} · {usd(trade.entry)}
      </span>
      <span className="mt-0.5 block text-[9px]" style={dim}>
        {trade.closeReason === "WARMUP_EXTENDED_STOP" ? "Warmup risk exit" :
          trade.closeReason === "TRAIL_STOP" ? "Trailing stop" : trade.closeReason ?? "—"}
      </span>
    </div>
    <div className="shrink-0 text-right">
      <strong className="block font-mono text-[13px]" style={isWin ? good : bad}>
        {formatR(trade.r ?? 0)}
      </strong>
      <span className="font-mono text-[10px]" style={isWin ? good : bad}>
        {profit >= 0 ? "+" : ""}{usd(profit)}
      </span>
    </div>
  </div>;
}
function StatBlock({ title, stats, highlight }: {
  title: string; stats: PaperStats; highlight?: boolean;
}) {
  return <section className="rounded-xl border p-3" style={surface}>
    <div className="mb-2 flex items-center justify-between gap-2">
      <strong className="font-mono text-[10px] uppercase tracking-[0.09em]">{title}</strong>
      <span className="font-mono text-[9px]" style={dim}>{highlight ? "FORWARD" : "90 DAYS"}</span>
    </div>
    <div className="grid grid-cols-3 gap-1.5">
      <Metric label="Винрейт" value={pct(stats.winRate)} />
      <Metric label="Profit factor" value={ratio(stats.profitFactor)} />
      <Metric label="Сделок" value={String(stats.count)} />
    </div>
    <div className="mt-2 flex items-center justify-between gap-3 text-[11px]">
      <span style={dim}>P&L, после расходов</span>
      <strong className="font-mono" style={stats.netPnl >= 0 ? good : bad}>
        {(stats.netPnl >= 0 ? "+" : "") + usd(stats.netPnl)} · {formatR(stats.totalR)}
      </strong>
    </div>
  </section>;
}

export function BotDemo({ ru = true, onClose, autoStart = false }: {
  ru?: boolean; onClose?: () => void; autoStart?: boolean;
}) {
  const [session, setSession] = useState<PaperSession | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [bootStep, setBootStep] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [storageError, setStorageError] = useState(false);
  const [chosenStrategy, setChosenStrategy] = useState<StrategyId>("AUTO_REGIME");
  const [lastChecked, setLastChecked] = useState<number | null>(null);
  const sessionRef = useRef<PaperSession | null>(null);
  const bootController = useRef<AbortController | null>(null);
  const pollBusy = useRef(false);
  const started = useRef(false);

  const commit = useCallback((state: PaperSession) => {
    sessionRef.current = state;
    setSession(state);
    if (!save(state)) setStorageError(true);
  }, []);

  const start = useCallback(async () => {
    if (started.current || bootController.current) return;
    started.current = true;
    setError("");
    setStorageError(false);
    const controller = new AbortController();
    bootController.current = controller;
    try {
      setBootStep(0);
      const historyPromise = fetchHistory(controller.signal).then(
        history => ({ ok: true as const, history }),
        failure => ({ ok: false as const, failure }),
      );
      for (let step = 0; step < 4; step++) {
        if (controller.signal.aborted) return;
        setBootStep(step);
        await wait(760);
      }
      const outcome = await historyPromise;
      if (controller.signal.aborted) return;
      if (!outcome.ok) throw outcome.failure;
      const state = createSession(outcome.history, SESSION_ID, Date.now(), chosenStrategy);
      commit(state);
    } catch (reason) {
      if (!controller.signal.aborted) {
        setError(reason instanceof Error ? reason.message : "Market feed unavailable");
        started.current = false;
      }
    } finally {
      if (bootController.current === controller) bootController.current = null;
      if (!controller.signal.aborted) setBootStep(null);
    }
  }, [commit, chosenStrategy]);

  useEffect(() => {
    const restored = load(SESSION_ID);
    if (restored) {
      sessionRef.current = restored;
      setSession(restored);
      setChosenStrategy(restored.strategy ?? "SWING_BREAKOUT");
      started.current = true;
    } else if (autoStart) {
      void start();
    }
    setHydrated(true);
    return () => {
      bootController.current?.abort();
      bootController.current = null;
      if (!sessionRef.current) started.current = false;
    };
  }, [autoStart, start]);

  const poll = useCallback(async () => {
    const current = sessionRef.current;
    if (!current || current.paused || pollBusy.current) return;
    pollBusy.current = true;
    try {
      const [BTC, ETH, quotes] = await Promise.all([
        fetchClosedBars("BTC", 2),
        fetchClosedBars("ETH", 2),
        fetchMarketQuotes(),
      ]);
      const old = sessionRef.current;
      if (!old || old.paused) return;
      const next = tick(old, { BTC, ETH }, Date.now(), quotes);
      if (next !== old) commit(next);
      setLastChecked(Date.now());
      setError("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to update closed candles");
    } finally {
      pollBusy.current = false;
    }
  }, [commit]);

  const shouldPoll = Boolean(session && !session.paused);
  useEffect(() => {
    if (!shouldPoll) return;
    void poll();
    const interval = window.setInterval(() => void poll(), 60_000);
    return () => window.clearInterval(interval);
  }, [shouldPoll, poll]);

  const clearDemo = () => {
    bootController.current?.abort();
    bootController.current = null;
    started.current = false;
    reset(SESSION_ID);
    sessionRef.current = null;
    setSession(null);
    setBootStep(null);
    setError("");
    setLastChecked(null);
    setStorageError(false);
  };
  const stepLabels = ru ? BOOT_STEPS_RU : BOOT_STEPS_EN;
  const data = session ? sessionStats(session) : null;
  const all = session ? [...session.liveTrades, ...session.historicalTrades]
    .sort((a, b) => (b.closedAt ?? 0) - (a.closedAt ?? 0)) : [];
  const positiveLive = session?.liveTrades.filter(trade => (trade.pnl ?? 0) > 0).length ?? 0;
  const limitReached = session?.pausedReason === "LIMIT_REACHED";

  return <aside data-veto-paper-demo
    className="fixed inset-x-2 bottom-[76px] top-[62px] z-[96] flex min-w-0 flex-col
      overflow-hidden rounded-xl border shadow-2xl
      md:inset-x-auto md:bottom-4 md:right-3 md:top-[80px] md:w-[388px]
      lg:right-6"
    style={surface} aria-label="VETO Paper Bot Demo">
    <header className="flex shrink-0 items-center justify-between gap-2 border-b p-3"
      style={{ borderColor: "var(--v19-line,var(--v10-line))" }}>
      <div className="flex min-w-0 items-center gap-2">
        <div className="grid size-9 shrink-0 place-items-center rounded-lg border"
          style={{ ...surface, color: "var(--v10-positive)" }}><Bot size={19} /></div>
        <div className="min-w-0">
          <strong className="block text-[13px] font-bold tracking-[0.02em]">VETO PAPER BOT</strong>
          <span className="block font-mono text-[9px] tracking-[0.06em]" style={dim}>
            HYPERLIQUID · BTC/ETH · 1H
          </span>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className="flex items-center gap-1.5 rounded-full border px-2 py-1 text-[9px] font-bold"
          style={{ borderColor: "var(--v19-line,var(--v10-line))" }}>
          <span className={"size-1.5 rounded-full " +
            (session && !session.paused ? "bg-emerald-400" : "bg-slate-500")} />
          {session ? session.paused ? "LIMIT" : "PAPER" : "DEMO"}
        </span>
        {onClose && <button type="button" aria-label={ru ? "Закрыть демо" : "Close demo"}
          onClick={onClose} className="grid size-8 place-items-center rounded-lg border"
          style={{ borderColor: "var(--v19-line,var(--v10-line))" }}><X size={16} /></button>}
      </div>
    </header>

    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 overscroll-contain">
      {!hydrated && <div className="flex min-h-[180px] items-center justify-center gap-2" style={dim}>
        <LoaderCircle className="animate-spin" size={18} /> Loading saved session…
      </div>}
      {hydrated && bootStep !== null && <div className="space-y-3 rounded-xl border p-4" style={surface}>
        <div className="flex items-center gap-2 text-sm font-semibold">
          <LoaderCircle size={17} className="animate-spin" />
          {ru ? "Подготовка Paper-сессии" : "Initializing Paper session"}
        </div>
        {stepLabels.map((label, index) => <div key={label}
          className="flex items-center gap-2 text-[11px]" style={index > bootStep ? dim : {}}>
          {index < bootStep ? <CheckCircle2 size={15} style={good} /> :
            index === bootStep ? <LoaderCircle size={15} className="animate-spin" /> :
              <Clock3 size={15} />}
          <span>{label}</span>
        </div>)}
        <p className="text-[10px]" style={dim}>
          {ru ? "Часовые свечи · история и реальные будущие наблюдения не смешиваются." :
            "Hourly bars · historical and prospective fills remain separate."}
        </p>
      </div>}

      {hydrated && bootStep === null && !session && <div className="space-y-4 rounded-xl border p-4" style={surface}>
        <div className="grid size-12 place-items-center rounded-xl border"
          style={{ borderColor: "var(--v19-line,var(--v10-line))" }}><Activity size={23}/></div>
        <h2 className="text-lg font-bold">{ru ? "Автоматический Paper Bot" : "Automated Paper Bot"}</h2>
        <p className="text-xs leading-relaxed" style={dim}>
          {ru ? "Бот рассчитает сделки за 90 дней по закрытым часовым свечам. Новые Paper-сделки будут фиксироваться только при поступлении следующих свечей." :
            "Review actual 90-day closed-bar strategy results. Future virtual trades require newly observed hourly closes."}
        </p>
        <section data-veto-strategy-selector className="rounded-xl border p-3"
          style={surface} aria-label={ru ? "Выбор торговой стратегии" : "Trading strategy selection"}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <strong className="flex items-center gap-2 text-[11px]">
              <BrainCircuit size={17} style={good} />
              {ru ? "Выбери торговую гипотезу" : "Choose a trading hypothesis"}
            </strong>
            <span className="font-mono text-[9px]" style={dim}>{STRATEGIES.length} MODELS</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {STRATEGIES.map(model => <button key={model.id} type="button"
              aria-pressed={chosenStrategy === model.id}
              onClick={() => setChosenStrategy(model.id)}
              className="min-h-[96px] rounded-lg border p-2.5 text-left transition-colors"
              style={{
                borderColor: chosenStrategy === model.id ?
                  "var(--v10-positive,#33b89d)" : "var(--v19-line,var(--v10-line))",
                background: chosenStrategy === model.id ?
                  "color-mix(in srgb,var(--v10-positive,#33b89d) 11%,var(--v19-panel,var(--v10-surface)))" :
                  "var(--v19-panel,var(--v10-surface))",
              }}>
              <span className="mb-1.5 flex justify-between gap-1 font-mono text-[8px]" style={dim}>
                {model.regime}<span>{model.tier}</span>
              </span>
              <strong className="block text-[11px] leading-tight">{model.title}</strong>
              <small className="mt-1.5 block text-[9px] leading-snug" style={dim}>{model.subtitle}</small>
            </button>)}
          </div>
          <p className="mt-2.5 text-[10px] leading-relaxed" style={dim}>
            {ru ? "Все стратегии экспериментальные. Реальная статистика появится после расчёта истории, результат может быть отрицательным." :
              "All strategies are experimental. Honest historical performance may be negative."}
          </p>
        </section>
        <button type="button" className="flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3 text-xs font-bold"
          style={{ background: "var(--v10-brand)", color: "#fff" }}
          onClick={() => void start()}><Play size={16}/>{ru ? "Запустить бота" : "Start bot"}</button>
      </div>}

      {error && <div role="alert" className="rounded-lg border px-3 py-2 text-[11px]"
        style={{ ...bad, borderColor: "var(--v10-negative,#ec727c)" }}>{error}</div>}
      {storageError && <p role="alert" className="text-[10px]" style={bad}>
        {ru ? "Браузер запретил localStorage: сохранение после перезагрузки недоступно." :
          "Local storage is blocked; reload persistence is unavailable."}
      </p>}

      {session && data && <>
        <section className="rounded-xl border p-3" style={surface}>
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-[0.09em]" style={dim}>
              {ru ? "Виртуальный капитал LIVE" : "Forward paper equity"}
            </span>
            <span className="font-mono text-[10px]" style={dim}>START {usd(CFG.initial_equity)}</span>
          </div>
          <div className="flex flex-wrap items-baseline gap-2">
            <strong className="font-mono text-3xl font-bold tabular-nums">{usd(session.equity)}</strong>
            <span className="font-mono text-sm" style={session.equity >= CFG.initial_equity ? good : bad}>
              {(session.equity >= CFG.initial_equity ? "+" : "") + usd(session.equity - CFG.initial_equity)}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[10px]" style={dim}>
            <span>{ru ? "Риск" : "Risk"} 0.5%</span>
            <span>·</span><span>{ru ? "Одновременно" : "Max open"} {CFG.max_open}</span>
            <span>·</span><span>WARMUP {session.warmupLeft}/{CFG.warmup_n}</span>
          </div>
        </section>

        {limitReached && <section className="space-y-2 rounded-xl border p-4"
          style={{ ...surface, borderColor: "var(--v10-positive,#33b89d)" }}>
          <div className="flex items-center gap-2 font-semibold"><CirclePause size={16}/>
            {ru ? "Демо-лимит исчерпан" : "Demo limit reached"}
          </div>
          <p className="text-xs leading-relaxed">
            {ru ? "Сессия" : "Session"}: {positiveLive} {ru ? "из" : "of"} {session.closedLive} {ru ? "в плюс" : "winners"},
            {" "}{formatR(data.live.totalR)}.
          </p>
          <p className="text-[11px]" style={dim}>
            {ru ? "Для продолжения изучите тариф MY VETO PRO. Переход на тариф не гарантирует прибыль." :
              "Explore MY VETO PRO for further features. A plan does not guarantee trading returns."}
          </p>
          <a href="/pricing"
            className="flex items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-xs font-bold"
            style={{ background: "var(--v10-brand)", color: "#fff" }}>
            {ru ? "Тарифы / Pro" : "Plans / Pro"} <ArrowRight size={15}/>
          </a>
        </section>}

        <section className="rounded-xl border p-3" style={surface} data-veto-strategy-engine>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="font-mono text-[9px] uppercase tracking-[0.08em]" style={dim}>01 / STRATEGY ENGINE</span>
              <h3 className="mt-1 flex items-center gap-1.5 text-[13px] font-bold">
                <BrainCircuit size={16} style={good} />
                {STRATEGIES.find(m => m.id === (session.strategy ?? "SWING_BREAKOUT"))?.title}
              </h3>
              <p className="mt-1 text-[10px]" style={dim}>
                {STRATEGIES.find(m => m.id === (session.strategy ?? "SWING_BREAKOUT"))?.subtitle}
              </p>
            </div>
            <span className="flex shrink-0 items-center gap-1 rounded-md border px-1.5 py-1 font-mono text-[8px]"
              style={{ ...dim, borderColor: "var(--v19-line,var(--v10-line))" }}>
              <Lock size={11} /> ACTIVE
            </span>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {CFG.coins.map(coin => {
              const diag = session.marketDiagnostics?.[coin];
              return <div key={coin} className="rounded-lg border p-2.5" style={surface}>
                <span className="font-mono text-[9px]" style={dim}>{coin} / H1</span>
                <strong className="mt-1 block font-mono text-[11px]">
                  {diag?.regime?.replaceAll("_", " ") ?? "WAIT"}
                </strong>
                <span className="mt-1 block font-mono text-[9px]" style={dim}>
                  ADX {diag?.adx?.toFixed(1) ?? "—"} · ATR {diag?.atrPct?.toFixed(2) ?? "—"}%
                </span>
                <span className="mt-1 block text-[9px]" style={diag?.quality === "OK" ? good : dim}>
                  {diag?.quality === "OK" ? "EVIDENCE READY" : diag?.quality ?? "NO FEED"}
                </span>
              </div>;
            })}
          </div>
          <p className="mt-3 text-[9px] leading-relaxed" style={dim}>
            {ru ? "Только закрытые свечи. Риск на сделку 0,5%. Результаты истории не добавляются к LIVE-балансу." :
              "Closed candles only. Risk 0.5% per trade. Historical results never inflate LIVE equity."}
          </p>
        </section>

        <section className="rounded-xl border p-3" style={surface} data-veto-strategy-research>
          <div className="mb-2 flex items-start justify-between gap-2">
            <div>
              <span className="font-mono text-[9px] uppercase tracking-[0.08em]" style={dim}>02 / RESEARCH DESK</span>
              <h3 className="mt-1 flex items-center gap-1.5 text-[12px] font-bold">
                <BarChart3 size={15} />
                {ru ? "Сравнение девяти стратегий" : "Nine-model comparison"}
              </h3>
            </div>
            <span className="rounded border px-1.5 py-1 font-mono text-[9px]"
              style={{ ...dim, borderColor: "var(--v19-line,var(--v10-line))" }}>60D / 30D</span>
          </div>
          <p className="mb-3 text-[9px] leading-relaxed" style={dim}>
            {ru ? "60 дней — ранняя история, 30 дней — более поздняя проверка. Обе выборки исторические, выбор лучшей модели по ним не является доказательством будущей доходности." :
              "First 60 days vs later 30 days. Both are historical; choosing the winner retrospectively does not validate future profits."}
          </p>
          <div className="space-y-1.5">
            {(session.research ?? []).map(report => {
              const label = STRATEGIES.find(m => m.id === report.id);
              const active = report.id === session.strategy;
              return <div key={report.id} className="rounded-lg border p-2.5"
                style={{ ...surface, borderColor: active ?
                  "var(--v10-positive,#33b89d)" : "var(--v19-line,var(--v10-line))" }}>
                <div className="flex items-center justify-between gap-2">
                  <strong className="min-w-0 truncate text-[10px]">
                    {label?.title ?? report.id}{active ? " · ACTIVE" : ""}
                  </strong>
                  <span className="shrink-0 font-mono text-[8px]" style={dim}>
                    {report.sample} SAMPLE
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-x-2 gap-y-1 font-mono text-[9px]">
                  <span style={dim}>60D · {report.train.count} TR</span>
                  <span style={dim}>30D · {report.validation.count} TR</span>
                  <span className="text-right" style={dim}>
                    DD {report.maxDrawdownPct.toFixed(1)}%
                  </span>
                  <strong style={report.train.netPnl >= 0 ? good : bad}>
                    {(report.train.netPnl >= 0 ? "+" : "") + usd(report.train.netPnl)}
                  </strong>
                  <strong style={report.validation.netPnl >= 0 ? good : bad}>
                    {(report.validation.netPnl >= 0 ? "+" : "") + usd(report.validation.netPnl)}
                  </strong>
                  <strong className="text-right" style={dim}>
                    PF {ratio(report.validation.profitFactor)}
                  </strong>
                </div>
              </div>;
            })}
          </div>
          <p className="mt-3 text-[9px] leading-relaxed" style={dim}>
            {ru ? "LOW SAMPLE означает недостаточное число сделок для надёжных выводов. Комиссии и проскальзывание включены." :
              "LOW SAMPLE means insufficient trades for reliable inference. Costs are included."}
          </p>
        </section>

        <StatBlock title="LIVE / PAPER" stats={data.live} highlight />
        <StatBlock title="BACKTEST / UNFILTERED" stats={data.historical} />

        <section className="rounded-xl border p-3" style={surface}>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-[12px] font-bold">{ru ? "Открытые позиции" : "Open positions"}</h3>
            <span className="font-mono text-[10px]" style={dim}>
              {session.open.length}/{CFG.max_open}
            </span>
          </div>
          {!session.open.length ? <p className="py-3 text-center text-[11px]" style={dim}>
            {ru ? "Нет открытых позиций · ожидание сигнала" : "No open positions · awaiting signal"}
          </p> : session.open.map(trade => {
            const floating = unrealized(trade, session.lastPrice[trade.coin]);
            return <div key={trade.id} className="border-t py-2 text-xs"
              style={{ borderColor: "var(--v19-line,var(--v10-line))" }}>
              <div className="flex justify-between gap-2 font-mono">
                <b>{trade.coin} · {trade.side}</b>
                <strong style={floating >= 0 ? good : bad}>
                  {(floating >= 0 ? "+" : "") + usd(floating)}
                </strong>
              </div>
              <div className="mt-1 flex justify-between gap-2 font-mono text-[10px]" style={dim}>
                <span>{usd(trade.entry)} → {usd(session.lastPrice[trade.coin])}</span>
                <span>SL {usd(trade.stop)}</span>
              </div>
              <div className="mt-1 text-[10px]" style={dim}>
                {trade.tp1Done ? "TP1 ✓ " : "TP1 pending · "}
                {trade.tp2Done ? "TP2 ✓" : "TP2 pending"}
                {trade.warmup ? " · WARMUP" : ""}
              </div>
            </div>;
          })}
        </section>

        <section className="rounded-xl border p-3" style={surface}>
          <div className="mb-1 flex items-center justify-between">
            <h3 className="text-[12px] font-bold">{ru ? "Журнал сделок" : "Trade ledger"}</h3>
            <span className="font-mono text-[10px]" style={dim}>{all.length} {ru ? "записей" : "records"}</span>
          </div>
          {!all.length && <p className="py-3 text-[11px]" style={dim}>
            {ru ? "Исторических закрытых сигналов недостаточно. Данные не подставляются." :
              "Not enough historical closed signals; no trades are invented."}
          </p>}
          {all.map(trade => <TradeRow key={trade.id} trade={trade} />)}
        </section>

        <div className="flex items-center justify-between gap-3 text-[10px]" style={dim}>
          <span className="flex items-center gap-1">
            <ShieldCheck size={13}/> {lastChecked ? "Sync " + clock(lastChecked) : "Awaiting next 1h close"}
          </span>
          <span>{session.paused ? "PAUSED" :
            session.lastQuoteAt && Date.now() - session.lastQuoteAt < 150_000 ?
              "PUBLIC MID · 60s" : "WAITING FOR LIVE PRICE"}</span>
        </div>
        <button type="button" className="flex w-full items-center justify-center gap-2 rounded-lg
          border px-3 py-2 text-xs font-semibold hover:opacity-80"
          style={{ borderColor: "var(--v19-line,var(--v10-line))" }}
          onClick={clearDemo}>
          <RotateCcw size={14}/> {ru ? "Сбросить демо" : "Reset demo"}
        </button>
      </>}

      <p className="border-t pt-3 text-center text-[10px] leading-relaxed"
        style={{ ...dim, borderColor: "var(--v19-line,var(--v10-line))" }}>
        {ru ? "Демо · бумажные сделки · закрытые свечи Hyperliquid · прогрев 3 сделки" :
          "Demo · paper trades · Hyperliquid closed bars · 3-trade warmup"}
        <span className="mt-1 block">
          {ru ? "BACKTEST — история; LIVE — после запуска. Прошлые результаты не гарантируют будущих." :
            "BACKTEST is historical; LIVE starts after activation. Past results do not predict future returns."}
        </span>
      </p>
    </div>
  </aside>;
}

export default BotDemo;
