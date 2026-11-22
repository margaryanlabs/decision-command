import { useEffect, useState } from "react";
import { accountHref } from "@/domain/veto-charts-account-route";
import { vetoChartsSupabase } from "@/lib/veto-charts-identity";

type Outcome = {
  run_id: string; strategy: string; status: string; observed_at: string | null;
  fills: number; closed_fills: number; realized_usd: number; fees_usd: number;
};

function parseOutcome(value: unknown, anchor: string, symbol: string): Outcome | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (row["mode"] !== "FORWARD_PAPER" || row["anchor_id"] !== anchor || row["symbol"] !== symbol ||
      typeof row["run_id"] !== "string" || !/^[0-9a-f-]{36}$/i.test(row["run_id"]) ||
      !["MOMENTUM", "BREAKOUT"].includes(String(row["strategy"])) ||
      !["RUNNING", "PAUSED", "RISK_HALTED", "ERROR"].includes(String(row["status"])) ||
      !(row["observed_at"] === null || (typeof row["observed_at"] === "string" && Number.isFinite(Date.parse(row["observed_at"])))) ||
      ![row["fills"], row["closed_fills"], row["realized_usd"], row["fees_usd"]].every(
        n => typeof n === "number" && Number.isFinite(n))) return null;
  return row as Outcome;
}

export function VetoDecisionPaperLink({ anchor, instrument, momentum, breakout, ru }: {
  anchor: string; instrument: string; momentum: boolean; breakout: boolean; ru: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [notice, setNotice] = useState("");
  const [capital, setCapital] = useState("1000");
  const [strategy, setStrategy] = useState(momentum ? "MOMENTUM" : "BREAKOUT");
  const client = vetoChartsSupabase();
  const amount = Number(capital);
  const symbol = instrument.split(":").at(-1) ?? "";
  useEffect(() => {
    if (!client) return;
    const { data } = client.auth.onAuthStateChange(() => {
      setOutcome(null);
      setLoaded(false);
    });
    return () => data.subscription.unsubscribe();
  }, [client]);

  async function load(start: boolean) {
    if (!client || busy || (start && (!loaded || outcome || !(amount >= 1 && amount <= 1e12)))) return;
    setBusy(true);
    setNotice("");
    try {
      const before = await client.auth.getUser();
      if (before.error || !before.data.user) throw Error("OWNER_UNAVAILABLE");
      const signal = AbortSignal.timeout(12_000);
      const result = start ? await client.rpc("vc_chart_start_decision_paper", {
        p_anchor: anchor, p_strategy: strategy, p_risk: "conservative", p_initial_usd: amount,
      }).abortSignal(signal) : await client.rpc("vc_chart_decision_paper_outcome", {
        p_anchor: anchor,
      }).abortSignal(signal);
      const after = await client.auth.getUser();
      if (after.error || after.data.user?.id !== before.data.user.id) throw Error("OWNER_UNAVAILABLE");
      if (result.error) throw result.error;
      const row = parseOutcome(result.data, anchor, symbol);
      if ((start || result.data != null) && !row) throw Error("PAPER_LINK_UNAVAILABLE");
      setOutcome(row);
      setLoaded(true);
    } catch {
      setLoaded(false);
      setOutcome(null);
      setNotice(start
        ? (ru ? "Результат запуска не подтверждён. Сначала обновите журнал." : "Start not verified. Refresh the ledger before retrying.")
        : (ru ? "Связь с Paper-журналом недоступна." : "Paper ledger connection unavailable."));
    } finally {
      setBusy(false);
    }
  }

  const money = (value: number) => new Intl.NumberFormat(ru ? "ru-RU" : "en-US", { style: "currency", currency: "USD" }).format(value);
  return <details className="v176-replay-later" open={open} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{ru ? "Paper-запуск этого решения" : "Decision-linked Paper run"}</summary>
    {open && <>
      <p>{ru ? "Связанный запуск использует собственные правила Paper. Результаты относятся к симуляции." :
        "The linked run uses its own Paper rules. Results are simulated."}</p>
      <button type="button" disabled={busy} onClick={() => void load(false)}>{ru ? "Обновить журнал" : "Refresh ledger"}</button>
      {notice && <p role="status">{notice}</p>}
      {outcome ? <>
        <p>{outcome.strategy} · {outcome.status} · {outcome.fills} {ru ? "исполнений" : "fills"}</p>
        {outcome.observed_at && <time dateTime={outcome.observed_at}>{new Date(outcome.observed_at).toISOString()}</time>}
        <p>{ru ? "Реализованный Paper PnL" : "Realized Paper PnL"} · {outcome.closed_fills ? money(outcome.realized_usd) : "—"}
           {" · "}{ru ? "Смоделированные комиссии" : "Modeled fees"} {money(outcome.fees_usd)}</p>
        <a href={accountHref("bots", outcome.run_id)}>{ru ? "Открыть Paper-журнал" : "Open Paper ledger"}</a>
      </> : loaded && <>
        <p>{ru ? "Связанного запуска пока нет." : "No run is linked yet."}</p>
        {(momentum || breakout) && <form onSubmit={event => { event.preventDefault(); void load(true); }}>
          <label>{ru ? "Модель Paper" : "Paper model"} <select value={strategy} onChange={event => setStrategy(event.target.value)}>
            {momentum && <option value="MOMENTUM">Momentum</option>}
            {breakout && <option value="BREAKOUT">Breakout</option>}
          </select></label>
          <label>{ru ? "Виртуальный капитал USD" : "Virtual capital USD"} <input type="number" min="1" max="1000000000000"
            step="any" value={capital} onChange={event => setCapital(event.target.value)} /></label>
          <button type="submit" disabled={busy || !(amount >= 1 && amount <= 1e12)}>
            {ru ? "Создать Paper-запуск" : "Start linked Paper run"}</button>
        </form>}
      </>}
    </>}
  </details>;
}
