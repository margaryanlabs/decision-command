import { useCallback, useEffect, useRef, useState } from "react";
import { Activity, Bot, CirclePause, History, Play, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import { supabase } from "@/lib/supabase";

type Trade = {
  bar_at: string; entered_at: string; exited_at: string; generated_at: string;
  direction: "LONG" | "SHORT"; entry_price: number; exit_price: number;
  quantity: number; fees_usd: number; pnl_usd: number;
  balance_after_usd: number; source: string; methodology: string;
};
type Run = {
  id: string; symbol: string; status: "RUNNING" | "PAUSED";
  initial: number; balance: number; created_at: string;
  updated_at: string; last_bar_at: string | null; trades: Trade[];
};
const money = (value: number) => new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", maximumFractionDigits: 2,
}).format(Number(value));
const timestamp = (value: string) => {
  const d = new Date(value);
  return Number.isFinite(d.getTime()) ? d.toLocaleString() : "—";
};

export function PrivateHindsightLab({ ru }: { ru: boolean }) {
  const [symbol, setSymbol] = useState("BTC");
  const [capital, setCapital] = useState("1000");
  const [runs, setRuns] = useState<Run[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const seq = useRef(0);
  const owner = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    const request = ++seq.current;
    if (!supabase) {
      setLoading(false);
      setError(ru ? "Подключение Supabase не настроено." : "Supabase is not configured.");
      return;
    }
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (request !== seq.current) return;
      if (authError || !user) throw new Error("AUTH_REQUIRED");
      if (owner.current !== user.id) {
        owner.current = user.id;
        setRuns([]);
        setSelectedId("");
      }
      const { data, error: rpcError } = await supabase.rpc("veto_private_hindsight_dashboard");
      if (request !== seq.current || owner.current !== user.id) return;
      if (rpcError) throw rpcError;
      const raw = (data as { runs?: unknown } | null)?.runs;
      if (!Array.isArray(raw)) throw new Error("INVALID_HINDSIGHT_RESPONSE");
      const loaded = raw.filter((x): x is Run => {
        if (!x || typeof x !== "object") return false;
        const r = x as Partial<Run>;
        return typeof r.id === "string" && Array.isArray(r.trades) &&
          typeof r.symbol === "string" && Number.isFinite(Number(r.balance));
      });
      setRuns(loaded);
      setSelectedId(current => loaded.some(x => x.id === current)
        ? current : (loaded[0]?.id ?? ""));
      setError("");
    } catch (err) {
      if (request === seq.current) {
        setError(err instanceof Error ? err.message : "HINDSIGHT_DATA_UNAVAILABLE");
      }
    } finally {
      if (request === seq.current) setLoading(false);
    }
  }, [ru]);

  useEffect(() => {
    if (!supabase) { void refresh(); return; }
    let enabled = true;
    const schedule = () => { if (enabled) void refresh(); };
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user.id !== owner.current) {
        owner.current = null;
        seq.current++;
        setRuns([]);
        setSelectedId("");
        window.setTimeout(schedule, 0);
      }
    });
    void refresh();
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") schedule();
    }, 30000);
    return () => {
      enabled = false;
      seq.current++;
      subscription.unsubscribe();
      window.clearInterval(interval);
    };
  }, [refresh]);

  async function control(action: "START" | "PAUSE" | "RESUME", runId?: string) {
    if (!supabase || busy) return;
    const initial = Number(capital);
    if (action === "START" && (!Number.isFinite(initial) ||
      initial < 1 || initial > 1_000_000_000_000)) {
      setError(ru ? "Допустимый баланс: от $1 до $1 трлн." : "Balance must be $1 to $1 trillion.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const { data: controlData, error: rpcError } = await supabase.rpc("veto_private_hindsight_control", {
        p_action: action, p_symbol: symbol,
        p_initial_usd: action === "START" ? initial : 1000,
        p_run_id: runId ?? null,
      });
      if (rpcError) throw rpcError;
      const confirmedId = (controlData as { id?: unknown } | null)?.id;
      if (action === "START" && typeof confirmedId === "string") setSelectedId(confirmedId);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "CONTROL_NOT_CONFIRMED");
    } finally { setBusy(false); }
  }

  const active = runs.find(x => x.id === selectedId) ?? runs[0] ?? null;
  const pnl = active ? Number(active.balance) - Number(active.initial) : null;
  const fresh = Boolean(active?.last_bar_at &&
    Date.now() - Date.parse(active.last_bar_at) >= 0 &&
    Date.now() - Date.parse(active.last_bar_at) < 180000);

  return <section className="space-y-4" aria-label="Private hindsight simulation">
    <div className="rounded-[22px] border border-[var(--paper-border)] bg-[var(--paper-panel)] p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[.15em] text-[color:var(--paper-brand)]">
            <Bot size={16}/> PRIVATE HINDSIGHT ENGINE / AFTER TRADE
          </div>
          <h2 className="mt-3 text-2xl font-semibold">
            {ru ? "Автономный исторический симулятор" : "Autonomous hindsight simulator"}
          </h2>
          <p className="mt-2 max-w-3xl text-xs leading-6 text-[color:var(--paper-secondary)]">
            {ru
              ? "Бот анализирует уже закрытые свечи и выбирает направление, зная исход. Эти виртуальные входы задним числом не являются исполненными ордерами, прогнозами или доходностью VETO. При наличии запущенного серверного расписания сценарий продолжается после закрытия браузера."
              : "The engine selects retrospective entries after each bar is already closed. These hypothetical trades are not real fills, predictions, or VETO performance. Server-side scheduling is required to continue after you close the app."}
          </p>
        </div>
        <span className="rounded-xl border border-amber-400/25 bg-amber-400/[.08] px-3 py-2 text-[11px] font-bold text-amber-300">
          EX-POST / NOT LIVE PAPER
        </span>
      </div>
      <div className="mt-6 grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
        <label className="space-y-2 text-xs">
          <span className="text-[color:var(--paper-secondary)]">{ru ? "Актив" : "Asset"}</span>
          <select value={symbol} onChange={event => setSymbol(event.target.value)}
            className="min-h-12 w-full rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] px-3">
            <option value="BTC">BTC</option><option value="ETH">ETH</option><option value="SOL">SOL</option>
          </select>
        </label>
        <label className="space-y-2 text-xs">
          <span className="text-[color:var(--paper-secondary)]">
            {ru ? "Любой виртуальный баланс (USD)" : "Custom virtual balance (USD)"}
          </span>
          <input type="number" min="1" max="1000000000000" step="any"
            inputMode="decimal" value={capital}
            onChange={event => setCapital(event.target.value)}
            className="min-h-12 w-full rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] px-3 font-mono"/>
        </label>
        <button type="button" disabled={busy || !supabase}
          onClick={() => void control("START")}
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[var(--paper-accent-muted)] px-5 text-xs font-bold text-[color:var(--paper-ink)] disabled:opacity-50">
          <Play size={16}/>{ru ? "Запустить симулятор" : "Start simulation"}
        </button>
      </div>
      <p className="mt-3 text-[11px] text-[color:var(--paper-secondary)]">
        {ru ? "Только виртуальный капитал · 25% экспозиции на сценарную сделку · 1 bp комиссии и 1 bp проскальзывания на сторону · прибыльные движения выбираются задним числом."
          : "Virtual funds only · 25% notional per illustrative trade · 1 bp fee and 1 bp slippage per side · profitable moves selected with hindsight."}
      </p>
      {error && <p role="alert" className="mt-4 rounded-lg border border-amber-400/30 p-3 text-xs text-amber-300">
        <ShieldAlert size={14} className="mr-2 inline"/>{error}
      </p>}
    </div>
    <div className="grid gap-4 lg:grid-cols-[minmax(220px,.65fr)_minmax(0,1.35fr)]">
      <div className="rounded-[22px] border border-[var(--paper-border)] bg-[var(--paper-panel)] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold">{ru ? "Мои сценарии" : "My scenarios"}</h3>
          <button onClick={() => void refresh()} type="button" aria-label="Refresh"
            className="rounded-lg p-2 hover:bg-white/10"><RefreshCw size={16}/></button>
        </div>
        {loading && !runs.length && <p className="text-xs text-[color:var(--paper-secondary)]">{ru ? "Загрузка..." : "Loading..."}</p>}
        {!loading && !runs.length && <p className="text-xs leading-5 text-[color:var(--paper-secondary)]">
          {ru ? "Сценариев пока нет." : "No scenarios yet."}
        </p>}
        <div className="space-y-2">
          {runs.map(run => <button type="button" key={run.id}
            onClick={() => setSelectedId(run.id)}
            className={"w-full rounded-xl border p-3 text-left " +
              (active?.id === run.id
                ? "border-[var(--paper-accent-border)] bg-[var(--paper-accent-muted)]"
                : "border-[var(--paper-border)] bg-[var(--paper-inset)]")}>
            <div className="flex justify-between text-xs font-semibold">
              <span>{run.symbol} · {run.status}</span>
              <span className="font-mono">{money(run.balance)}</span>
            </div>
            <p className="mt-2 text-[10px] text-[color:var(--paper-secondary)]">{timestamp(run.created_at)}</p>
          </button>)}
        </div>
      </div>
      <div className="space-y-3">
        <div className="rounded-[22px] border border-[var(--paper-border)] bg-[var(--paper-panel)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-[11px] uppercase tracking-wide text-[color:var(--paper-secondary)]">
              {ru ? "Виртуальный баланс сценария" : "Illustrative equity"}
            </div>
            <span className="flex items-center gap-2 text-[11px] text-[color:var(--paper-secondary)]">
              <Activity size={14}/>{!active ? "IDLE" : fresh ? "RECENT CANDLES" : "WORKER / NO RECENT BAR"}
            </span>
          </div>
          <div className="mt-3 font-mono text-3xl font-semibold">{active ? money(active.balance) : "—"}</div>
          <div className="mt-1 font-mono text-sm" style={{ color: (pnl ?? 0) >= 0 ? "var(--paper-positive)" : "var(--paper-negative)" }}>
            {pnl === null ? "—" : (pnl >= 0 ? "+" : "") + money(pnl)}
            {active && " / " + ((pnl / Number(active.initial)) * 100).toFixed(3) + "%"}
          </div>
          {active && <div className="mt-5 flex flex-wrap gap-2">
            <button type="button" disabled={busy || active.status === "PAUSED"}
              onClick={() => void control("PAUSE", active.id)}
              className="flex min-h-10 items-center gap-2 rounded-lg border border-[var(--paper-border)] px-4 text-xs disabled:opacity-50">
              <CirclePause size={14}/>{ru ? "Пауза" : "Pause"}
            </button>
            <button type="button" disabled={busy || active.status === "RUNNING"}
              onClick={() => void control("RESUME", active.id)}
              className="flex min-h-10 items-center gap-2 rounded-lg border border-[var(--paper-border)] px-4 text-xs disabled:opacity-50">
              <Play size={14}/>{ru ? "Продолжить" : "Resume"}
            </button>
            <span className="flex items-center gap-1 text-[10px] text-[color:var(--paper-secondary)]">
              <ShieldCheck size={14}/>{ru ? "Никаких реальных ордеров" : "No real orders"}
            </span>
          </div>}
          {active && <p className="mt-4 text-[11px] text-[color:var(--paper-secondary)]">
            {ru ? "Последняя обработанная свеча:" : "Last processed closed bar:"} {active.last_bar_at ? timestamp(active.last_bar_at) : "—"}
          </p>}
        </div>
        <div className="overflow-hidden rounded-[22px] border border-[var(--paper-border)] bg-[var(--paper-panel)]">
          <div className="flex items-center gap-2 border-b border-[var(--paper-border)] p-4 text-sm font-semibold">
            <History size={16}/>{ru ? "Сгенерированные виртуальные сделки" : "Generated hypothetical trades"}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[610px] text-left text-xs">
              <thead><tr className="border-b border-[var(--paper-border)] text-[10px] uppercase text-[color:var(--paper-secondary)]">
                <th className="px-4 py-3">{ru ? "Свеча" : "Bar"}</th>
                <th className="px-3 py-3">Side</th>
                <th className="px-3 py-3">Entry</th>
                <th className="px-3 py-3">Exit</th>
                <th className="px-3 py-3">P&L</th>
                <th className="px-4 py-3">{ru ? "Создано фактически" : "Generated at"}</th>
              </tr></thead>
              <tbody>{(active?.trades ?? []).map(trade => <tr
                key={trade.bar_at} className="border-b border-[var(--paper-border)]">
                <td className="whitespace-nowrap px-4 py-3">{timestamp(trade.bar_at)}</td>
                <td className="px-3 py-3 font-semibold">{trade.direction}</td>
                <td className="px-3 py-3 font-mono">{money(trade.entry_price)}</td>
                <td className="px-3 py-3 font-mono">{money(trade.exit_price)}</td>
                <td className="px-3 py-3 font-mono text-[color:var(--paper-positive)]">+{money(trade.pnl_usd)}</td>
                <td className="whitespace-nowrap px-4 py-3 text-[color:var(--paper-secondary)]">{timestamp(trade.generated_at)}</td>
              </tr>)}</tbody>
            </table>
            {!active?.trades.length && <p className="p-6 text-xs text-[color:var(--paper-secondary)]">
              {ru ? "Нет исторических сценарных сделок. Нужны завершённые свечи, движение после затрат и работающий серверный планировщик."
                : "No illustrative trades. Requires completed price bars, movement exceeding costs, and an active server scheduler."}
            </p>}
          </div>
        </div>
      </div>
    </div>
  </section>;
}
