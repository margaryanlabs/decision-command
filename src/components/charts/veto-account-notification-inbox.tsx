import { useEffect, useState } from "react";
import { vetoChartsSupabase } from "@/lib/veto-charts-identity";
import { chartAlertInterval } from "@/domain/chart-price-alert";
import { chartLinkForHistoricalCandle } from "@/domain/veto-charts-v74-market-links";
import { formatVetoPrice } from "@/domain/veto-price-format";
import { chartAlertDeliveryLabels } from "./veto-chart-price-alerts";

type Notification = {
  id: string;
  market: string;
  timeframe: string;
  direction: "ABOVE" | "BELOW";
  level: number;
  price: number;
  close_ms: number;
  read_at: string | null;
  telegram_status: string | null;
};
type Cursor = Pick<Notification, "close_ms" | "id">;
const pageSize = 25;

export function VetoAccountNotificationInbox({ ru }: { ru: boolean }) {
  const client = vetoChartsSupabase();
  const [unread, setUnread] = useState(false);
  const [cursors, setCursors] = useState<Cursor[]>([]);
  const [page, setPage] = useState<Notification[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [writeFailed, setWriteFailed] = useState(false);
  const [writing, setWriting] = useState(false);
  const [revision, setRevision] = useState(0);
  const cursor = cursors.at(-1);

  useEffect(() => {
    if (!client) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;
    async function read(polling = false) {
      if (!client || cancelled) return;
      if (!polling || document.visibilityState === "visible") {
        controller = new AbortController();
        const timeout = setTimeout(() => controller?.abort(), 8_000);
        try {
          const { data, error } = await client.rpc("vc_chart_notifications", {
            p_unread: unread,
            p_before_close: cursor?.close_ms ?? null,
            p_before_id: cursor?.id ?? null,
          }).abortSignal(controller.signal);
          if (error || !Array.isArray(data)) throw new Error("Notifications unavailable");
          if (!cancelled) {
            setPage(data as Notification[]);
            setLoadFailed(false);
          }
        } catch {
          if (!cancelled) setLoadFailed(true);
        } finally {
          clearTimeout(timeout);
        }
      }
      if (!cancelled && !cursor) timer = setTimeout(() => void read(true), 30_000);
    }
    void read();
    return () => {
      cancelled = true;
      controller?.abort();
      clearTimeout(timer);
    };
  }, [client, cursor, unread, revision]);

  const setFilter = (value: boolean) => {
    if (unread === value && !cursors.length) return;
    setUnread(value);
    setCursors([]);
    setPage(null);
    setLoadFailed(false);
    setWriteFailed(false);
  };
  async function toggleRead(row: Notification) {
    if (!client || writing || loadFailed) return;
    setWriting(true);
    setWriteFailed(false);
    try {
      const { error, data } = await client.rpc("vc_chart_notification_read", {
        p_id: row.id,
        p_read: row.read_at === null,
      }).abortSignal(AbortSignal.timeout(8_000));
      if (error || data !== true) throw new Error("Notification unavailable");
      setRevision(value => value + 1);
    } catch {
      setWriteFailed(true);
    } finally {
      setWriting(false);
    }
  }

  const rows = page?.slice(0, pageSize);
  const last = rows?.at(-1);
  const unavailable = !client || loadFailed;
  return <section className="vi-panel vi-notification-inbox" data-account-notifications aria-labelledby="vc-inbox-title">
    <header>
      <h3 id="vc-inbox-title">{ru ? "История уведомлений" : "Notification history"}</h3>
      <p>{ru ? "Ценовые алерты, подтверждённые закрытием свечи." : "Price alerts confirmed at candle close."}</p>
    </header>
    <div className="vi-actions" role="group" aria-label={ru ? "Фильтр прочтения" : "Read filter"}>
      <button type="button" className="vi-action" aria-pressed={!unread} disabled={writing}
        onClick={() => setFilter(false)}>{ru ? "Все" : "All"}</button>
      <button type="button" className="vi-action" aria-pressed={unread} disabled={writing}
        onClick={() => setFilter(true)}>{ru ? "Непрочитанные" : "Unread"}</button>
    </div>
    {unavailable && <p role="status">{ru ? "Журнал временно недоступен." : "Notification history is temporarily unavailable."}
      {client && <button type="button" className="vi-action" onClick={() => setRevision(value => value + 1)}>
        {ru ? "Повторить" : "Retry"}
      </button>}
    </p>}
    {writeFailed && <p role="status">{ru ? "Отметку прочтения не удалось сохранить." : "The read status could not be saved."}</p>}
    {!unavailable && !rows && <p role="status">{ru ? "Загрузка уведомлений…" : "Loading notifications…"}</p>}
    {!unavailable && rows?.length === 0 && <p>{unread
      ? (ru ? "Непрочитанных уведомлений нет." : "No unread notifications.")
      : (ru ? "Уведомлений пока нет." : "No notifications yet.")}</p>}
    {rows?.length ? <ul aria-busy={writing}>{rows.map(row => {
      const close = Number(row.close_ms);
      const href = chartAlertInterval(row.timeframe) ? chartLinkForHistoricalCandle(row.market, row.timeframe, close) : null;
      const name = row.market + " · " + row.timeframe.toUpperCase();
      const timestamp = new Date(close + 1).toISOString();
      const source = row.market.startsWith("BINANCE:") ? "Binance" : "Hyperliquid";
      const status = row.telegram_status
        ? (chartAlertDeliveryLabels[row.telegram_status] ?? chartAlertDeliveryLabels["UNKNOWN"])?.[ru ? 0 : 1]
        : null;
      return <li key={row.id}>
        <div>
          {href ? <a href={href}>{name}</a> : <strong>{name}</strong>}
          <p>{formatVetoPrice(Number(row.price))} {row.direction === "ABOVE" ? "↑" : "↓"} {formatVetoPrice(Number(row.level))}</p>
          <small>{source} · <time dateTime={timestamp}>{timestamp.slice(0, 16).replace("T", " ")} UTC</time></small>
          {status && <small>Telegram · {status}</small>}
        </div>
        <button type="button" className="vi-action" disabled={writing || unavailable} onClick={() => void toggleRead(row)}>
          {row.read_at ? (ru ? "Вернуть в непрочитанные" : "Mark unread") : (ru ? "Отметить прочитанным" : "Mark read")}
        </button>
      </li>;
    })}</ul> : null}
    {(cursors.length > 0 || (page && page.length > pageSize)) && <div className="vi-actions">
      {cursors.length > 0 && <button className="vi-action" type="button" disabled={writing} onClick={() => {
        setPage(null);
        setCursors(current => current.slice(0, -1));
      }}>{ru ? "К новым" : "Newer"}</button>}
      {last && page && page.length > pageSize && <button className="vi-action" type="button" disabled={writing} onClick={() => {
        setPage(null);
        setCursors(current => [...current, { close_ms: Number(last.close_ms), id: last.id }]);
      }}>{ru ? "К прошлым" : "Older"}</button>}
    </div>}
  </section>;
}
