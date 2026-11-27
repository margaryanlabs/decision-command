import { useEffect, useState } from "react";
import { fetchChartMidQuote } from "@/data/market/market-intelligence";
import { formatVetoPrice } from "@/domain/veto-price-format";
import {v195QuoteSourceCaption,type V195SourceState} from "@/domain/veto-charts-v195-quote-presentation";
import {v200ClosedBarUtc} from "@/domain/veto-charts-v200-source-time";
import type { AutoChartInterval } from "@/domain/auto-chart-analysis";
import type { VetoNowCondition } from "@/domain/veto-charts-now";

type MidObservation = {
  symbol: string; value: number; at: number;
  change: "up" | "down" | "flat";
};

const INTERVAL_MS = 8_000;
const REQUEST_LIMIT_MS = 6_000;
const MAX_MID_AGE_MS = INTERVAL_MS + REQUEST_LIMIT_MS;

export function useChartMidQuote(symbol: string, enabled: boolean) {
  const [quote, setQuote] = useState<MidObservation | null>(null);
  useEffect(() => {
    setQuote(null); // prevents the last instrument flashing on new symbol
    if (!enabled) return;
    let active = true;
    let busy = false;
    let controller: AbortController | null = null;
    let expiry: number | undefined;
    const poll = async () => {
      if (!active || busy || document.visibilityState === "hidden" || !navigator.onLine) return;
      busy = true;
      const request = new AbortController();
      controller = request;
      let deadline: number | undefined;
      const timeout = new Promise<never>((_, reject) => {
        deadline = window.setTimeout(() => {
          request.abort();
          reject(new Error("MID_TIMEOUT"));
        }, REQUEST_LIMIT_MS);
      });
      try {
        const value = await Promise.race([fetchChartMidQuote(symbol, request.signal), timeout]);
        // Read the actual post-await visibility, not TypeScript's earlier narrowed state.
        if (!active || request.signal.aborted || document.hidden || !navigator.onLine) return;
        const at = Date.now();
        window.clearTimeout(expiry);
        expiry = window.setTimeout(() => setQuote(null), MAX_MID_AGE_MS);
        setQuote(previous => {
          const old = previous?.symbol === symbol && at - previous.at <= MAX_MID_AGE_MS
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
        if (deadline !== undefined) window.clearTimeout(deadline);
        if (controller === request) controller = null;
        busy = false;
      }
    };
    const resume = () => {
      if (document.visibilityState !== "hidden" && navigator.onLine) void poll();
      else {
        controller?.abort();
        setQuote(null);
      }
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
      window.clearTimeout(expiry);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
      window.removeEventListener("offline", resume);
    };
  }, [symbol, enabled]);
  return enabled && quote?.symbol === symbol ? quote : null;
}

export function VetoLiveMidQuote({ symbol, enabled, mid, ru, closedPrice, closedAt, sourceState, interval, condition, compact=false }: {
  compact?:boolean;
  symbol: string; enabled: boolean; mid: MidObservation | null; ru: boolean;
  closedPrice: number | null; closedAt: number | null;
  sourceState: V195SourceState;
  interval: AutoChartInterval;
  condition: VetoNowCondition | null;
}) {

  const midChange = mid && sourceState === "ready" && closedPrice && closedPrice > 0
    ? (mid.value / closedPrice - 1) * 100 : null;
  const rising = mid?.change === "up";
  const falling = mid?.change === "down";
  const displayPrice = mid?.value ?? closedPrice;
  const closedUtc = v200ClosedBarUtc(closedAt);
  const caption = v195QuoteSourceCaption({
    state:sourceState,midAvailable:!!mid,midEnabled:enabled,ru,
  });
  const hasClosedReference = mid != null &&
    typeof closedPrice === "number" && Number.isFinite(closedPrice) && closedUtc != null;
  const passedBoundary = mid && condition && (condition.direction === "ABOVE"
    ? mid.value > condition.trigger : mid.value < condition.trigger);
  const quoteDetails=<>
    <small className="v53-price-origin" data-v53-quote-kind={mid ? "MID" : "CLOSED"}
      title={mid
        ? (ru ? "Hyperliquid allMids. Ориентир книги, не цена исполнения. Опрашивается раз в 8 секунд." :
            "Hyperliquid allMids. Indicative book mid, not an executable trade. Polled every 8 seconds.")
        : (ru ? "Не получено подтверждённой mid-котировки. Число из закрытой свечи." :
            "No verified mid quote. Value comes from last closed candle.")}>
      <i aria-hidden="true"/>
      {mid ? "Live MID · Hyperliquid" : caption}
    </small>
    {midChange != null && <small data-live-mid-change>
      {ru ? "MID к закрытию" : "MID vs. last close"} · {midChange >= 0 ? "+" : ""}{midChange.toFixed(2)}%
    </small>}
    {hasClosedReference && <small className="v195-closed-reference"
      data-v195-price-kind="closed" title={closedUtc ?? ""}>
      <span>{ru?"Закрытие":"Close"} {interval.toUpperCase()}</span>
      <b>{formatVetoPrice(closedPrice)}</b>
      <time dateTime={closedUtc ?? undefined}>{closedUtc?.slice(5,16).replace("T"," ") + " UTC"}</time>
    </small>}
    {passedBoundary && condition && <small className="v53-boundary-context" data-veto-mid-past-condition>
      {condition.direction === "ABOVE" ? (ru ? "MID выше " : "MID above ") : (ru ? "MID ниже " : "MID below ")}
      {formatVetoPrice(condition.trigger)}
      <span>{ru ? "Подтверждение по закрытиям ожидается" : "Closed-bar confirmation pending"}</span>
    </small>}
    {!mid && <small className="v25-quote-clock" title={closedUtc ?? ""}>
      {closedUtc ? closedUtc.slice(5,16).replace("T"," · ") + " UTC"
        : (ru ? "НЕТ ЗАКРЫТОЙ СВЕЧИ" : "NO CLOSED BAR")}
    </small>}
  </>;
  return <>
    <strong data-v18-last-price data-v53-mid-state={mid ? "fresh" : "unavailable"}
      data-v53-movement={mid?.change ?? "flat"}
      aria-label={mid ? (ru ? "Ориентировочная mid-цена " : "Indicative mid price ") + formatVetoPrice(mid.value) :
        caption + " " + formatVetoPrice(closedPrice)}>
      <span key={mid && (rising || falling) ? mid.at : symbol + ":static"}
        className={"v53-price-digits" + (rising ? " is-up" : falling ? " is-down" : "")}>
        {formatVetoPrice(displayPrice)}
        {rising || falling ? <span className="v53-price-arrow" aria-hidden="true">
          {rising ? "↗" : "↘"}</span> : null}
      </span>
    </strong>
    {compact?<details className="vcd-quote-detail">
      <summary data-v53-quote-kind={mid?"MID":"CLOSED"} title={caption}>{mid?"MID":sourceState==="ready"||sourceState==="replay"?(ru?"Закр.":"Close"):caption}<span aria-hidden="true"> ▾</span></summary>
      <div className="vcd-quote-popover">{quoteDetails}</div>
    </details>:quoteDetails}
  </>;
}
