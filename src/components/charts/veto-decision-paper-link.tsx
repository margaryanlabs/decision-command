import { useEffect, useRef, useState } from "react";
import { accountHref } from "@/domain/veto-charts-account-route";
import { vetoChartsSupabase } from "@/lib/veto-charts-identity";

import { parseDecisionPaperOutcome, type DecisionPaperOutcome } from "@/domain/veto-decision-paper-outcome";

type LinkProps = {
  anchor: string; instrument: string; momentum: boolean; breakout: boolean; ru: boolean;
};
export function VetoDecisionPaperLink(props: LinkProps) {
  // Remount on a different anchor, instrument or strategy eligibility.
  return <DecisionPaperLinkSession key={JSON.stringify([props.anchor,props.instrument,props.momentum,props.breakout])} {...props}/>;
}

function DecisionPaperLinkSession({ anchor, instrument, momentum, breakout, ru }: LinkProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<DecisionPaperOutcome | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [notice, setNotice] = useState("");
  const [capital, setCapital] = useState("1000");
  const [strategy, setStrategy] = useState(momentum ? "MOMENTUM" : "BREAKOUT");
  const generation = useRef(0);
  const pending = useRef<AbortController | null>(null);
  const client = vetoChartsSupabase();
  const amount = Number(capital);
  const symbol = instrument.split(":").at(-1) ?? "";
  useEffect(() => {
    if (!client) return;
    const { data } = client.auth.onAuthStateChange(() => {
      generation.current++;
      pending.current?.abort();
      pending.current = null;
      setOutcome(null);
      setLoaded(false);
      setBusy(false);
      setNotice("");
    });
    return () => {
      generation.current++;
      pending.current?.abort();
      pending.current = null;
      data.subscription.unsubscribe();
    };
  }, [client]);

  async function load(start: boolean) {
    const eligible = strategy === "MOMENTUM" ? momentum : strategy === "BREAKOUT" && breakout;
    if (!client || pending.current || busy || !/^v175-[a-f0-9]{64}$/.test(anchor) ||
        !["HYPERLIQUID:PERP:BTC","HYPERLIQUID:PERP:ETH"].includes(instrument) ||
        (start && (!loaded || outcome || !eligible || !Number.isFinite(amount) || !(amount >= 1 && amount <= 1e12)))) return;
    const request = ++generation.current;
    const controller = new AbortController();
    pending.current = controller;
    const isCurrent = () => request === generation.current && !controller.signal.aborted;
    const timer = setTimeout(() => controller.abort(), 12_000);
    setBusy(true);
    setNotice("");
    try {
      const before = await client.auth.getUser();
      if (before.error || !before.data.user) throw Error("OWNER_UNAVAILABLE");
      if (!isCurrent()) throw Error("REQUEST_RETIRED");
      const signal = controller.signal;
      const result = start ? await client.rpc("vc_chart_start_decision_paper", {
        p_anchor: anchor, p_strategy: strategy, p_risk: "conservative", p_initial_usd: amount,
      }).abortSignal(signal) : await client.rpc("vc_chart_decision_paper_outcome", {
        p_anchor: anchor,
      }).abortSignal(signal);
      const after = await client.auth.getUser();
      if (after.error || after.data.user?.id !== before.data.user.id) throw Error("OWNER_UNAVAILABLE");
      if (!isCurrent()) throw Error("REQUEST_RETIRED");
      if (result.error) throw result.error;
      const row = parseDecisionPaperOutcome(result.data, anchor, symbol);
      if ((start || result.data != null) && !row) throw Error("PAPER_LINK_UNAVAILABLE");
      setOutcome(row);
      setLoaded(true);
    } catch {
      if (request !== generation.current) return;
      setLoaded(false);
      setOutcome(null);
      setNotice(start
        ? (ru ? "Результат запуска не подтверждён. Сначала обновите журнал." : "Start not verified. Refresh the ledger before retrying.")
        : (ru ? "Связь с Paper-журналом недоступна." : "Paper ledger connection unavailable."));
    } finally {
      clearTimeout(timer);
      if (request === generation.current) {
        pending.current = null;
        setBusy(false);
      }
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
        <details><summary>{ru ? "Идентификаторы серверной связи" : "Server association identifiers"}</summary>
          <p>{ru ? "Сохранённый Decision anchor" : "Persisted decision anchor"} · <code style={{overflowWrap:"anywhere"}}>{anchor}</code></p>
          <p>Paper Run ID · <code style={{overflowWrap:"anywhere"}}>{outcome.run_id}</code></p>
          <small>{ru ? "Агрегированный результат запуска. Отдельные исполнения и Outcome ID проверяются в Paper-журнале." : "Run-level aggregate. Individual fills and outcome IDs are verified in the Paper ledger."}</small>
        </details>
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
