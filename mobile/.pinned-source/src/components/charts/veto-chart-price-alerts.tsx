import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { vetoChartsSupabase } from "@/lib/veto-charts-identity";
import { chartAlertMarket, validChartAlertPrice, type ChartPriceDirection } from "@/domain/chart-price-alert";
import type { AutoChartInterval } from "@/domain/auto-chart-analysis";
import { chartLinkForMarketContext } from "@/domain/veto-charts-v74-market-links";
import { formatVetoPrice } from "@/domain/veto-price-format";

type PriceAlert = {
  id: string; market: string; timeframe: string; direction: ChartPriceDirection;
  level: number; telegram: boolean; paused_at: string | null; fired_close_ms: number | null; fired_price: number | null;
};
const fields = "id,market,timeframe,direction,level,telegram,paused_at,fired_close_ms,fired_price";

export const chartAlertDeliveryLabels: Record<string, [string, string]> = {
  NOT_QUEUED: ["Не поставлен в очередь", "Not queued"],
  PENDING: ["В очереди", "Queued"],
  DELIVERED: ["Отправлен", "Sent"],
  UNCERTAIN: ["Результат отправки неизвестен", "Delivery uncertain"],
  FAILED: ["Ошибка отправки", "Delivery failed"],
  SKIPPED: ["Отправка пропущена", "Delivery skipped"],
  UNKNOWN: ["Подтверждения отправки нет", "No delivery confirmation"],
};
type AlertAction = { kind: "create" } | { kind: "remove" | "pause" | "resume"; id: string };

export function VetoChartPriceAlerts({ symbol, interval, verified, signedIn, ru }: {
  symbol?: string; interval?: AutoChartInterval; verified?: boolean; signedIn: boolean; ru: boolean;
}) {
  const client = vetoChartsSupabase();
  const [open, setOpen] = useState(false);
  const [level, setLevel] = useState("");
  const [direction, setDirection] = useState<ChartPriceDirection>("ABOVE");
  const [telegram, setTelegram] = useState(false);
  const [rows, setRows] = useState<PriceAlert[]>([]);
  const [delivery, setDelivery] = useState<Record<string, string>>({});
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
    setDelivery({});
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
        const [configuration, { data, error }, deliveryResult] = await Promise.all([
          fetch("/api/charts-server-health", { signal: controller.signal, cache: "no-store" })
            .then(response => response.ok ? response.json() : null)
            .catch(() => null),
          client.from("vc_chart_price_alerts").select(fields)
            .order("created_at", { ascending: false }).limit(25).abortSignal(controller.signal),
          client.rpc("vc_chart_alert_delivery").abortSignal(controller.signal),
        ]);
        if (stopped) return;
        if (error) throw error;
        setSchedulerAvailable(configuration?.priceAlertsEnabled === true);
        setRows((data ?? []) as PriceAlert[]);
        setDelivery(!deliveryResult.error && Array.isArray(deliveryResult.data)
          ? Object.fromEntries(deliveryResult.data.flatMap(row =>
            typeof row?.id === "string" && typeof row.status === "string" ? [[row.id, row.status]] : []))
          : {});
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

  async function mutate(action: AlertAction) {
    const create = action.kind === "create";
    if (!client || active.current || !signedIn || !loaded ||
        (create && (!symbol || !interval || !schedulerAvailable || !allowed || !validChartAlertPrice(Number(level))))) return;
    active.current = true;
    setBusy(true);
    setMessage("");
    try {
      const table = client.from("vc_chart_price_alerts");
      const signal = AbortSignal.timeout(8_000);
      const result = action.kind === "create"
        ? await table.insert({ market: symbol, timeframe: interval, direction, level: Number(level), telegram }).abortSignal(signal)
        : action.kind === "remove"
          ? await table.delete().eq("id", action.id).select("id").abortSignal(signal).single()
          : await client.rpc("vc_chart_alert_pause", {
            p_id: action.id, p_paused: action.kind === "pause",
          }).abortSignal(signal);
      const { error } = result;
      if (!error && result.data === false) {
        setMessage(ru ? "Алерт изменился. Обновляем список." : "This alert has changed. Refreshing the list.");
        setRefresh(value => value + 1);
        return;
      }
      if (error) {
        setMessage(error.code === "23505" ? (ru ? "Такой активный алерт уже есть." : "This alert already exists.") :
          error.message === "CHART_ALERT_LIMIT" ? (ru ? "Достигнут лимит в 25 алертов." : "The 25-alert limit has been reached.") : unavailable);
        return;
      }
      if (create) setLevel("");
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
      {symbol && interval ? <form className="vc-chart-workspace-options" onSubmit={event => { event.preventDefault(); void mutate({ kind: "create" }); }}>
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
      </form> : <p><Link to="/veto-charts">{ru ? "Открыть график для создания алерта" : "Open a chart to create an alert"}</Link></p>}
      <small>{ru ? "Telegram доставляет алерт, если аккаунт связан и уведомления включены." :
        "Telegram delivers the alert when your account is linked and notifications are enabled."}</small>
      {(message || (loaded && !schedulerAvailable)) && <p role="status">{message || unavailable}</p>}
      {rows.length ? <ul>{rows.map(row => {
        const href = chartLinkForMarketContext(row.market, row.timeframe);
        const rule = row.market + " " + row.timeframe + " · " +
          (row.direction === "ABOVE" ? "↑" : "↓") + " " + formatVetoPrice(Number(row.level));
        const waiting = row.fired_close_ms === null;
        return <li key={row.id}>
          {href ? <a href={href}>{rule}</a> : <span>{rule}</span>}
          <span>{waiting ? row.paused_at ? (ru ? "Пауза" : "Paused") : (ru ? "Ожидает" : "Waiting") :
            (ru ? "Сработал" : "Triggered") + " · " + formatVetoPrice(Number(row.fired_price)) + " · " +
            new Date(Number(row.fired_close_ms) + 1).toISOString().slice(0, 16).replace("T", " ") + " UTC"}</span>
          {!waiting && row.telegram && <small>Telegram · {(chartAlertDeliveryLabels[delivery[row.id] ?? "UNKNOWN"] ??
            chartAlertDeliveryLabels["UNKNOWN"])?.[ru ? 0 : 1]}</small>}
          {waiting && <button type="button" disabled={busy || !loaded} onClick={() =>
            void mutate({ kind: row.paused_at ? "resume" : "pause", id: row.id })}>
            {row.paused_at ? (ru ? "Возобновить" : "Resume") : (ru ? "На паузу" : "Pause")}
          </button>}
          <button type="button" disabled={busy || !loaded} onClick={() => void mutate({ kind: "remove", id: row.id })}>
            {ru ? "Удалить" : "Remove"}
          </button>
        </li>;
      })}</ul> : loaded && <p>{ru ? "Нет сохранённых алертов." : "No saved alerts."}</p>}
    </>}
  </details>;
}
