import { useEffect, useState } from "react";
import { fetchChartMidQuote } from "@/data/market/market-intelligence";
import { formatVetoPrice } from "@/domain/veto-price-format";

type MidObservation = {
  symbol: string; value: number; at: number;
  change: "up" | "down" | "flat";
};

const INTERVAL_MS = 8_000;
const REQUEST_LIMIT_MS = 6_000;

/** Independent tiny renderer: a mid update must never cause the huge candle
 * SVG and its intelligence overlays to rerender eight times per minute. */
export function VetoLiveMidQuote({ symbol, enabled, ru, closedPrice, closedAt }: {
  symbol: string; enabled: boolean; ru: boolean;
  closedPrice: number | null; closedAt: number | null;
}) {
  const [quote, setQuote] = useState<MidObservation | null>(null);
  useEffect(() => {
    setQuote(null); // prevents the last instrument flashing on new symbol
    if (!enabled) return;
    let active = true;
    let busy = false;
    let controller: AbortController | null = null;
    const poll = async () => {
      if (!active || busy || document.visibilityState === "hidden" || !navigator.onLine) return;
      busy = true;
      const request = new AbortController();
      controller = request;
      const deadline = window.setTimeout(() => request.abort(), REQUEST_LIMIT_MS);
      try {
        const value = await fetchChartMidQuote(symbol, request.signal);
        if (!active || request.signal.aborted) return;
        const at = Date.now();
        setQuote(previous => {
          const old = previous?.symbol === symbol && at - previous.at <= 30_000
            ? previous : null;
          const change = old == null || old.value === value
            ? "flat" : value > old.value ? "up" : "down";
          return {symbol, value, at, change};
        });
      } catch {
        // Don't animate phantom price changes. A failed or timed-out
        // request must not leave the quote labeled current.
        if (active) setQuote(null);
      } finally {
        window.clearTimeout(deadline);
        if (controller === request) controller = null;
        busy = false;
      }
    };
    const resume = () => {
      if (document.visibilityState !== "hidden" && navigator.onLine) void poll();
      else setQuote(null);
    };
    void poll();
    const timer = window.setInterval(poll, INTERVAL_MS);
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    window.addEventListener("offline", resume);
    return () => {
      active = false;
      controller?.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
      window.removeEventListener("offline", resume);
    };
  }, [symbol, enabled]);
  const mid = enabled && quote?.symbol === symbol ? quote : null;
  const rising = mid?.change === "up";
  const falling = mid?.change === "down";
  const displayPrice = mid?.value ?? closedPrice;
  return <>
    <strong data-v18-last-price data-v53-mid-state={mid ? "fresh" : "unavailable"}
      data-v53-movement={mid?.change ?? "flat"}
      aria-label={mid ? (ru ? "Ориентировочная mid-цена " : "Indicative mid price ") + formatVetoPrice(mid.value) :
        (ru ? "Последняя закрытая свеча " : "Last closed candle ") + formatVetoPrice(closedPrice)}>
      <span key={mid && (rising || falling) ? mid.at : symbol + ":static"}
        className={"v53-price-digits" + (rising ? " is-up" : falling ? " is-down" : "")}>
        {formatVetoPrice(displayPrice)}
        {rising || falling ? <span className="v53-price-arrow" aria-hidden="true">
          {rising ? "↗" : "↘"}</span> : null}
      </span>
    </strong>
    <small className="v53-price-origin" data-v53-quote-kind={mid ? "MID" : "CLOSED"}
      title={mid
        ? (ru ? "Hyperliquid allMids. Ориентир книги, не цена исполнения. Опрашивается раз в 8 секунд." :
            "Hyperliquid allMids. Indicative book mid, not an executable trade. Polled every 8 seconds.")
        : (ru ? "Не получено подтверждённой mid-котировки. Число из закрытой свечи." :
            "No verified mid quote. Value comes from last closed candle.")}>
      <i aria-hidden="true"/>
      {mid ? (ru ? "MID · Hyperliquid · ~8 с" : "MID · Hyperliquid · ~8s")
        : (ru ? "Закрытая свеча · не live" : "Closed bar · not live")}
    </small>
    <small className="v25-quote-clock" title={closedAt != null ? new Date(closedAt).toISOString() : ""}>
      {closedAt != null && Number.isFinite(closedAt)
        ? new Date(closedAt).toISOString().slice(5, 16).replace("T", " · ") + " UTC"
        : (ru ? "НЕТ ЗАКРЫТОЙ СВЕЧИ" : "NO CLOSED BAR")}
    </small>
  </>;
}
