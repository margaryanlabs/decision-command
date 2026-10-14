import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Activity, ArrowRight, BookOpen, FlaskConical, LockKeyhole, RotateCcw, ShieldAlert } from "lucide-react";
import { Line, LineChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import type { MarketSnapshot } from "@/domain/trading";
import {
  beginPaperSession, executePaperFill, paperMarkedEquity, paperQuoteTrusted, readPaperSession,
  PAPER_FEE_BPS, PAPER_SLIPPAGE_BPS, PAPER_STARTING_CASH, PAPER_MAX_EXPOSURE_FRACTION,
  type PaperSession,
} from "@/domain/paper-session";

const STORAGE_PREFIX = "veto:paper:manual-tab:v1:";
const currency = (value: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(value);
const shortNum = (value: number) =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: 8 }).format(value);

function restore(symbol: string): PaperSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_PREFIX + symbol);
    return raw ? readPaperSession(JSON.parse(raw), symbol) : null;
  } catch {
    return null;
  }
}

export function PaperSessionWorkbench({
  symbol, market, connection, ru,
}: {
  symbol: string;
  market: MarketSnapshot | undefined;
  connection: string;
  ru: boolean;
}) {
  const now = useEvidenceClock();
  const [session, setSession] = useState<PaperSession | null>(null);
  const [orderUsd, setOrderUsd] = useState("25");
  const [alert, setAlert] = useState("");
  const [expanded, setExpanded] = useState(false);
  // Tab-local practice data is deliberately NOT attributed to any account.
  // It can remain visible after an account switch in the same browser tab;
  // never mistake it for a private server/user/exchange ledger.
  useEffect(() => {
    setSession(restore(symbol) ?? beginPaperSession(symbol, 1000, Date.now() - 1));
    setAlert("");
  }, [symbol]);
  useEffect(() => {
    if (!session || session.symbol !== symbol || typeof window === "undefined") return;
    try {
      window.sessionStorage.setItem(STORAGE_PREFIX + symbol, JSON.stringify(session));
    } catch {
      // A blocked storage API must not claim a durable result.
      setAlert("STORAGE_UNAVAILABLE");
    }
  }, [session, symbol]);

  const current = session?.symbol === symbol ? session : null;
  const trusted = paperQuoteTrusted(market, connection, now, symbol);
  const equity = current ? paperMarkedEquity(current, market, connection, now) : null;
  const exposure = current && trusted ? current.quantity * market!.price : null;
  const unrealized = current && exposure !== null ? exposure - current.costBasisUsd : null;
  const capacity = current && equity !== null && exposure !== null
    ? Math.max(0, equity * PAPER_MAX_EXPOSURE_FRACTION - exposure)
    : null;
  const currentQuoteAt = market?.provenance?.priceObservedAt;
  const evidenceLabel = trusted ? (ru ? "Наблюдаемая котировка" : "Observed quote")
    : (ru ? "Источник недоступен / устарел" : "Source missing or stale");

  const reasons: Record<string, string> = ru
    ? {
      MARKET_QUOTE_NOT_FRESH: "Свежая проверенная котировка отсутствует. Нельзя моделировать исполнение.",
      INVALID_EVENT_ORDER: "Некорректная последовательность времени. Повторите действие с новой котировкой.",
      PAPER_EXPOSURE_LIMIT: "Лимит виртуальной экспозиции: 25% от текущего капитала.",
      INSUFFICIENT_PAPER_CASH: "Недостаточно виртуальных средств с учётом комиссии.",
      INVALID_NOTIONAL: "Введите положительный размер не менее $1.",
      NO_OPEN_PAPER_POSITION: "Сейчас нет позиции для закрытия.",
      SESSION_LIMIT_REACHED: "Предел локального журнала — 100 записей. Создайте новую сессию.",
      INVALID_PAPER_CALCULATION: "Моделирование отменено: неверные числовые данные.",
      STORAGE_UNAVAILABLE: "Браузер не разрешает сохранение: журнал исчезнет после обновления страницы.",
    }
    : {
      MARKET_QUOTE_NOT_FRESH: "No trusted fresh observed quote. Virtual fill blocked.",
      INVALID_EVENT_ORDER: "Invalid time sequence. Retry on a newer observation.",
      PAPER_EXPOSURE_LIMIT: "Cash-only virtual exposure is capped at 25% of current equity.",
      INSUFFICIENT_PAPER_CASH: "Not enough virtual cash including fees.",
      INVALID_NOTIONAL: "Enter a positive notional of at least $1.",
      NO_OPEN_PAPER_POSITION: "No position to close.",
      SESSION_LIMIT_REACHED: "This tab's 100-entry ledger is full; start a new session.",
      INVALID_PAPER_CALCULATION: "Non-finite modeled result. Fill blocked.",
      STORAGE_UNAVAILABLE: "Browser storage blocked. Results may disappear on refresh.",
    };

  function perform(action: "BUY" | "CLOSE") {
    if (!current) return;
    const result = executePaperFill(
      current, action, action === "BUY" ? Number(orderUsd) : null,
      market, connection, Date.now(),
    );
    if (result.ok) {
      setSession(result.session);
      setAlert("");
    } else {
      setAlert(result.reason);
    }
  }
  function startNew(balance: number) {
    if (current?.fills.length && !window.confirm(ru
      ? "Создать новую виртуальную сессию? Текущий журнал этой вкладки будет заменён."
      : "Start a new paper session? This tab's current ledger will be replaced.")) return;
    setSession(beginPaperSession(symbol, balance, Date.now() - 1));
    setAlert("");
  }

  return <section id="veto-paper-workbench" className="min-w-0" aria-label="VETO Paper Lab">
    <Panel
      title="PAPER LAB / MANUAL SIMULATION"
      subtitle={ru ? "Проверка виртуальных решений на наблюдаемых котировках. Отдельно от агента и научного форвард-эксперимента."
        : "Virtual decisions on observed quotes. Separate from Agent authority and registered forward research."}
      action={<Tag tone="info">BROWSER TAB ONLY · NO ORDERS</Tag>}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-semibold tracking-tight">{ru ? "Практика без реальных средств" : "Practice without real funds"}</h3>
          <p className="mt-1 max-w-3xl text-xs leading-5 text-muted-foreground">
            {ru
              ? "Реальные новые котировки Hyperliquid используются как ориентир. Покупки и продажи — математические, с условными комиссиями и проскальзыванием; они не записываются в серверную статистику VETO и не означают одобрение сделки."
              : "New Hyperliquid observations are indicative marks. Fills are mathematical with assumed fees and slippage; they are not server-tracked VETO orders, verified performance or trading approval."}
          </p>
        </div>
        <button
          type="button" onClick={() => setExpanded(v => !v)} aria-expanded={expanded}
          aria-controls="veto-paper-tools"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/20 px-4 text-xs font-semibold hover:bg-white/[.05] focus-visible:outline focus-visible:outline-2"
        >
          {expanded ? (ru ? "Свернуть" : "Collapse") : (ru ? "Открыть Paper Lab" : "Open Paper Lab")}
          <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>
      {expanded ? <div id="veto-paper-tools" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/25 p-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Tag tone={trusted ? "pos" : "warn"}>{evidenceLabel}</Tag>
            <strong>{symbol} / HYPERLIQUID</strong>
            <span className="font-mono">{trusted ? currency(market!.price) : "—"}</span>
            <time className="text-muted-foreground" dateTime={currentQuoteAt ? new Date(currentQuoteAt).toISOString() : undefined}>
              {currentQuoteAt ? new Date(currentQuoteAt).toLocaleTimeString(ru ? "ru-RU" : "en-US", { timeZone: "UTC" }) + " UTC" : "—"}
            </time>
          </div>
          <span className="inline-flex items-center gap-2 text-[11px] text-muted-foreground">
            <LockKeyhole size={14} />{ru ? "Без API ордеров и плеча" : "No order API, no leverage"}
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label={ru ? "Виртуальный капитал" : "Paper equity"} value={equity === null ? "—" : currency(equity)}
            sub={equity === null ? (ru ? "Нет свежей цены для оценки" : "Fresh mark required") : (ru ? "Оценка по котировке, не баланс биржи" : "Indicative, not exchange equity")} />
          <Stat label={ru ? "Свободные средства" : "Virtual cash"} value={current ? currency(current.cashUsd) : "—"} />
          <Stat label={ru ? "Открытая экспозиция" : "Exposure"} value={exposure === null ? "—" : currency(exposure)}
            sub={current ? (ru ? "Без кредитного плеча" : "Cash-only, no leverage") : undefined} />
          <Stat label={ru ? "Зафиксированный P&L" : "Realized net P&L"} value={current ? currency(current.realizedNetPnlUsd) : "—"}
            sub={current ? (ru ? "После условных комиссий" : "After modeled fees") : undefined} />
        </div>
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <label className="grid gap-1 text-xs">
                <span className="text-muted-foreground">{ru ? "Новый виртуальный счёт" : "New virtual account"}</span>
                <select
                  aria-label={ru ? "Виртуальный стартовый баланс" : "Paper starting balance"}
                  value={current?.initialCashUsd ?? 1000}
                  onChange={e => startNew(Number(e.target.value))}
                  className="min-h-11 rounded-lg border border-white/20 bg-[#10141a] px-3 text-foreground"
                >
                  {PAPER_STARTING_CASH.map(amount =>
                    <option key={amount} value={amount}>{currency(amount)}</option>)}
                </select>
              </label>
              <button onClick={() => startNew(current?.initialCashUsd ?? 1000)} type="button"
                className="mt-auto inline-flex min-h-11 items-center gap-2 rounded-lg border border-white/15 px-3 text-xs">
                <RotateCcw size={14} />{ru ? "Сбросить" : "Reset"}
              </button>
            </div>
            <label className="mt-4 grid gap-2 text-xs">
              <span>{ru ? "Объём виртуальной покупки, USD" : "Simulated buy notional, USD"}</span>
              <input type="number" min="1" step="1" inputMode="decimal" value={orderUsd}
                onChange={e => setOrderUsd(e.target.value)}
                className="min-h-12 w-full rounded-xl border border-white/20 bg-black/30 px-3 text-base text-[color:var(--paper-ink)]" />
            </label>
            <p className="mt-2 text-[11px] text-muted-foreground">
              {ru ? "Максимум свободной экспозиции" : "Additional allowed exposure"}: {capacity === null ? "—" : currency(capacity)}
              {" · "}{ru ? "лимит 25% капитала" : "25% equity cap"}
            </p>
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <button type="button" onClick={() => perform("BUY")}
                disabled={!current || !trusted || !Number.isFinite(Number(orderUsd)) || Number(orderUsd) < 1}
                className="min-h-12 rounded-xl border border-primary/40 bg-primary/15 px-3 text-xs font-bold text-foreground disabled:cursor-not-allowed disabled:opacity-35">
                {ru ? "Смоделировать покупку" : "Simulate buy"}
              </button>
              <button type="button" onClick={() => perform("CLOSE")}
                disabled={!current?.quantity || !trusted}
                className="min-h-12 rounded-xl border border-white/20 px-3 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-35">
                {ru ? "Закрыть виртуальную позицию" : "Close virtual position"}
              </button>
            </div>
            {alert ? <p role="alert" className="mt-3 rounded-xl border border-warn/25 bg-warn/[.05] px-3 py-2 text-xs text-warn">
              {reasons[alert] ?? alert}
            </p> : null}
            <div className="mt-4 space-y-1 rounded-xl border border-white/10 bg-white/[.025] p-3 text-[11px] leading-5 text-muted-foreground">
              <div><ShieldAlert size={13} className="mr-1 inline" />
                {ru ? "Только LONG, cash-only. Не робот и не сигнал VETO." : "Long-only cash simulation. Not a bot or VETO signal."}</div>
              <div>{ru ? "Условная комиссия" : "Assumed fee"}: {PAPER_FEE_BPS} bps · {ru ? "проскальзывание" : "slippage"}: {PAPER_SLIPPAGE_BPS} bps</div>
              <div>{ru ? "Нереализованный P&L (без выхода)" : "Unrealized before exit costs"}: {unrealized === null ? "—" : currency(unrealized)}</div>
              <div>{ru ? "Хранится только в этой вкладке. Не является доказательством исполнения или прибыли." : "Stored in this tab only. Not proof of fills or profits."}</div>
            </div>
          </div>
          <div className="min-w-0 rounded-2xl border border-white/10 bg-black/20 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Activity size={15} />{ru ? "Капитал после фактических действий пользователя" : "Equity recorded at user actions"}
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {ru ? "Только записанные события, без искусственных точек и исторического теста." : "Recorded action marks only; no fabricated candles or backtest."}
            </p>
            {current?.fills.length
              ? <div className="mt-4 h-56 w-full" role="img" aria-label={ru ? "График виртуального капитала по действиям" : "Paper equity by action"}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={current.fills.map((fill, index) => ({
                    index: index + 1, equity: fill.equityAtFillUsd, when: fill.at,
                  }))} margin={{ top: 8, right: 12, bottom: 12, left: 2 }}>
                    <CartesianGrid strokeDasharray="3 6" stroke="var(--paper-grid)" strokeOpacity={0.23} />
                    <XAxis dataKey="index" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} width={64} domain={["auto", "auto"]} />
                    <Tooltip contentStyle={{ background: "var(--paper-panel-deep)", border: "1px solid var(--paper-border)", color: "var(--paper-ink)", borderRadius: 12 }}
                      formatter={v => [currency(Number(v)), "Paper equity"]} />
                    <Line type="linear" dataKey="equity" stroke="var(--paper-line)" strokeWidth={2} dot={{ r: 4 }} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              : <div className="mt-4 grid h-56 place-items-center rounded-xl border border-dashed border-white/10 text-center text-xs text-muted-foreground">
                  {ru ? "Нет виртуальных сделок. График появится после первой моделируемой покупки." : "No modeled fills. The chart appears after your first virtual buy."}
                </div>}
            <div className="mt-4 text-xs font-semibold">
              {ru ? "Журнал условных исполнений" : "Modeled fills ledger"}
              <span className="ml-2 text-muted-foreground">{current?.fills.length ?? 0}</span>
            </div>
            <div className="mt-2 max-h-64 space-y-2 overflow-y-auto">
              {!current?.fills.length ? <p className="text-xs text-muted-foreground">{ru ? "Журнал пуст" : "No fills yet"}</p> :
                [...current.fills].reverse().map((fill, i) =>
                  <div key={fill.at + i} className="flex flex-wrap justify-between gap-2 rounded-xl border border-white/10 p-3 text-[11px]">
                    <div><Tag tone={fill.action === "BUY" ? "info" : "warn"}>{fill.action}</Tag>
                      <span className="ml-2 font-mono">{shortNum(fill.quantity)} {fill.symbol}</span>
                      <div className="mt-1 text-muted-foreground">{new Date(fill.at).toLocaleString(ru ? "ru-RU" : "en-US")}</div>
                    </div>
                    <div className="text-right">
                      <div>{currency(fill.modeledFillPrice)}</div>
                      <div className="mt-1 text-muted-foreground">{ru ? "Комиссия" : "Fee"} {currency(fill.feeUsd)}</div>
                    </div>
                  </div>)}
            </div>
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <Link to="/forward-paper" className="inline-flex min-h-12 items-center justify-between rounded-xl border border-white/15 px-4 text-xs font-semibold">
            <span className="inline-flex items-center gap-2"><FlaskConical size={16} />{ru ? "Серверные научные эксперименты · отдельно" : "Server forward research · separate"}</span><ArrowRight size={15}/>
          </Link>
          <Link to="/behavior-memory" className="inline-flex min-h-12 items-center justify-between rounded-xl border border-white/15 px-4 text-xs font-semibold">
            <span className="inline-flex items-center gap-2"><BookOpen size={16} />Decision Memory</span><ArrowRight size={15}/>
          </Link>
        </div>
      </div> : null}
    </Panel>
  </section>;
}
