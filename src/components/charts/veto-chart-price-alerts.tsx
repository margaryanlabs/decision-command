import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { vetoChartsSupabase } from "@/lib/veto-charts-identity";
import { chartAlertMarket, validChartAlertPrice, type ChartPriceDirection } from "@/domain/chart-price-alert";
import type { AutoChartInterval } from "@/domain/auto-chart-analysis";
import { formatVetoPrice } from "@/domain/veto-price-format";

type PriceAlert = {
  id: string; market: string; timeframe: string; direction: ChartPriceDirection;
  level: number; telegram: boolean; fired_close_ms: number | null; fired_price: number | null;
};
const fields = "id,market,timeframe,direction,level,telegram,fired_close_ms,fired_price";

export function VetoChartPriceAlerts({ symbol, interval, verified, signedIn, ru }: {
  symbol: string; interval: AutoChartInterval; verified: boolean; signedIn: boolean; ru: boolean;
}) {
  const client = vetoChartsSupabase();
  const [open, setOpen] = useState(false);
  const [level, setLevel] = useState("");
  const [direction, setDirection] = useState<ChartPriceDirection>("ABOVE");
  const [telegram, setTelegram] = useState(false);
  const [rows, setRows] = useState<PriceAlert[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [schedulerAvailable, setSchedulerAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const active = useRef(false);
  const [refresh, setRefresh] = useState(0);
  const allowed = verified && chartAlertMarket(symbol);
  const unavailable = ru ? "Сервер алертов недоступен." : "The alert service is unavailable.";
  useEffect(() => {
    setRows([]);
    setLoaded(false);
    setSchedulerAvailable(false);
    if (!client || !signedIn || !open) return;
    let stopped = false;
    let controller: AbortController | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const done = () => {
      if (!stopped) timer = setTimeout(() => void read(), 30_000);
    };
    async function read() {
      if (!client || stopped) return;
      if (document.hidden) { done(); return; }
      controller = new AbortController();
      const timeout = setTimeout(() => controller?.abort(), 8_000);
      try {
        const [configuration, { data, error }] = await Promise.all([
          fetch("/api/charts-server-health", { signal: controller.signal, cache: "no-store" })
            .then(response => response.ok ? response.json() : null)
            .catch(() => null),
          client.from("vc_chart_price_alerts").select(fields)
            .order("created_at", { ascending: false }).limit(25).abortSignal(controller.signal),
        ]);
        if (stopped) return;
        if (error) throw error;
        setSchedulerAvailable(configuration?.priceAlertsEnabled === true);
        setRows((data ?? []) as PriceAlert[]);
        setLoaded(true);
      } catch {
        if (!stopped) {
          setRows([]);
          setLoaded(false);
          setSchedulerAvailable(false);
          setMessage(unavailable);
        }
      } finally {
        clearTimeout(timeout);
        done();
      }
    }
    void read();
    return () => {
      stopped = true;
      clearTimeout(timer);
      controller?.abort();
    };
  }, [client, signedIn, open, refresh, unavailable]);

  async function mutate(id?: string) {
    if (!client || active.current || !signedIn || !loaded ||
        (!id && (!schedulerAvailable || !allowed || !validChartAlertPrice(Number(level))))) return;
    active.current = true;
    setBusy(true);
    setMessage("");
    try {
      const table = client.from("vc_chart_price_alerts");
      const signal = AbortSignal.timeout(8_000);
      const { error } = id
        ? await table.delete().eq("id", id).select("id").abortSignal(signal).single()
        : await table.insert({ market: symbol, timeframe: interval, direction, level: Number(level), telegram })
          .abortSignal(signal);
      if (error) {
        setMessage(error.code === "23505" ? (ru ? "Такой активный алерт уже есть." : "This alert already exists.") :
          error.message === "CHART_ALERT_LIMIT" ? (ru ? "Достигнут лимит в 25 алертов." : "The 25-alert limit has been reached.") : unavailable);
        return;
      }
      if (!id) setLevel("");
      setRefresh(value => value + 1);
    } catch {
      setMessage(unavailable);
    } finally {
      setBusy(false);
      active.current = false;
    }
  }

  return <details className="veto-chart-studies vc-chart-price-alerts" onToggle={event => setOpen(event.currentTarget.open)} data-chart-price-alerts>
    <summary>{ru ? "Ценовые алерты" : "Price alerts"}</summary>
    {!signedIn ? <p><Link to="/login">{ru ? "Войдите для создания алерта" : "Sign in to create an alert"}</Link></p> : open && <>
      <p>{ru ? "Одно уведомление при пересечении уровня закрытием свечи." : "One notification when a closed candle crosses the level."}</p>
      <form className="vc-chart-workspace-options" onSubmit={event => { event.preventDefault(); void mutate(); }}>
        <label>{symbol} · {interval.toUpperCase()} <select value={direction}
          onChange={event => setDirection(event.target.value === "BELOW" ? "BELOW" : "ABOVE")}>
          <option value="ABOVE">{ru ? "Выше" : "Crosses up"}</option>
          <option value="BELOW">{ru ? "Ниже" : "Crosses down"}</option>
        </select></label>
        <label>{ru ? "Цена" : "Price"} <input type="number" step="any" min="0.000000000001"
          value={level} inputMode="decimal" onChange={event => setLevel(event.target.value)} /></label>
        <label><input type="checkbox" checked={telegram} onChange={event => setTelegram(event.target.checked)} /> Telegram</label>
        <button type="submit" disabled={!schedulerAvailable || !allowed || !loaded || busy || !validChartAlertPrice(Number(level))}>
          {ru ? "Создать" : "Create"}
        </button>
      </form>
      <small>{ru ? "Telegram доставляет алерт, если аккаунт связан и уведомления включены." :
        "Telegram delivers the alert when your account is linked and notifications are enabled."}</small>
      {(message || (loaded && !schedulerAvailable)) && <p role="status">{message || unavailable}</p>}
      {rows.length ? <ul>{rows.map(row => <li key={row.id}>
        <span>{row.market} {row.timeframe} · {row.direction === "ABOVE" ? "↑" : "↓"} {formatVetoPrice(Number(row.level))}</span>
        <span>{row.fired_close_ms === null ? (ru ? "Ожидает" : "Waiting") :
          (ru ? "Сработал" : "Triggered") + " · " + formatVetoPrice(Number(row.fired_price)) + " · " +
          new Date(Number(row.fired_close_ms)).toISOString().slice(0, 16).replace("T", " ") + " UTC"}</span>
        <button type="button" disabled={busy || !loaded} onClick={() => void mutate(row.id)}>{ru ? "Удалить" : "Remove"}</button>
      </li>)}</ul> : loaded && <p>{ru ? "Нет сохранённых алертов." : "No saved alerts."}</p>}
    </>}
  </details>;
}
