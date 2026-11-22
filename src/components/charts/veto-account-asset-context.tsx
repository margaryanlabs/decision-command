import { useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { fetchCandles, fetchChartMarkets, type Candle } from "@/data/market/market-intelligence";
import { compareChartMarket } from "@/domain/chart-market-comparison";
import { isChartSourceFetchRecent } from "@/domain/chart-source-receipt";
import { chartLinkForMarketContext, chartLinkForHistoricalCandle } from "@/domain/veto-charts-v74-market-links";
import { resolveVerifiedSelectedMarket, type VetoMarket } from "@/domain/veto-market-catalog";
import type { AutoChartInterval } from "@/domain/auto-chart-analysis";
import { formatVetoPrice } from "@/domain/veto-price-format";
import "./veto-member-experience.css";

type Observation =
  | { state: "loading" | "unavailable" }
  | { state: "ready"; rows: Candle[]; requestedAt: number; receivedAt: number; market: VetoMarket | null };

export function VetoAccountAssetContext({
  symbol, interval, catalogVerified = false, ru,
}: { symbol: string; interval: AutoChartInterval; catalogVerified?: boolean; ru: boolean }) {
  const [observation, setObservation] = useState<Observation>({ state: "loading" });
  const [hours, setHours] = useState<24 | 168>(24);
  const [retry, setRetry] = useState(0);
  const [clock, setClock] = useState(0);

  useEffect(() => {
    const tick = () => setClock(Date.now());
    tick();
    const timer = window.setInterval(tick, 15_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const abort = new AbortController();
    const deadline = AbortSignal.any([abort.signal, AbortSignal.timeout(24_000)]);
    setObservation({ state: "loading" });
    async function load() {
      let market: VetoMarket | null = null;
      if (!catalogVerified) {
        const includeBinance = symbol.startsWith("BINANCE:");
        const catalog = await fetchChartMarkets(deadline, { includeBinance });
        market = resolveVerifiedSelectedMarket(symbol, catalog.markets,
          catalog.perpOk, catalog.spotOk, catalog.binanceSpotOk, catalog.binanceUsdmOk);
        if (!market) throw new Error("Unverified market");
      }
      const requestedAt = Date.now();
      const rows = await fetchCandles(symbol, "1h", 180, deadline);
      deadline.throwIfAborted();
      if (!abort.signal.aborted) {
        const receivedAt = Date.now();
        setClock(receivedAt);
        setObservation({ state: "ready", rows, market, requestedAt, receivedAt });
      }
    }
    void load().catch(() => {
      if (!abort.signal.aborted) setObservation({ state: "unavailable" });
    });
    return () => abort.abort();
  }, [symbol, catalogVerified, retry]);

  const comparison = observation.state === "ready"
    ? compareChartMarket(observation.rows, observation.requestedAt, hours) : null;
  const stale = observation.state === "ready" && !isChartSourceFetchRecent(observation.receivedAt, clock);
  const chart = observation.state === "ready" ? chartLinkForMarketContext(symbol, interval) : null;
  const historical = comparison && chartLinkForHistoricalCandle(symbol, "1h", comparison.baseline.closeTime);
  const marketLabel = observation.state === "ready" && observation.market
    ? observation.market.label + " · " + (observation.market.binanceMarket === "usdm" ? "USD-M" :
      observation.market.kind === "spot" ? "Spot" : "Perpetual")
    : symbol + (catalogVerified ? " · Perpetual" : "");
  const venue = symbol.startsWith("BINANCE:") ? "Binance / klines" : "Hyperliquid / candleSnapshot";
  const format = new Intl.NumberFormat(ru ? "ru-RU" : "en-GB", { maximumFractionDigits: 2 });
  const utc = (time: number) => new Date(time).toISOString();
  const visibleUtc = (time: number) => utc(time).slice(0, 16).replace("T", " ") + " UTC";
  return <section className="ve-market-brief-body ve-asset-context" aria-label={ru ? "Анализ рынка" : "Asset intelligence"}>
    <h3>{marketLabel}</h3>
    <div role="group" aria-label={ru ? "Период сравнения" : "Comparison period"} className="vi-actions">
      <button type="button" className="vi-action" aria-pressed={hours === 24} onClick={() => setHours(24)}>24{ru ? "ч" : "h"}</button>
      <button type="button" className="vi-action" aria-pressed={hours === 168} onClick={() => setHours(168)}>7{ru ? "д" : "d"}</button>
    </div>
    {observation.state === "loading" && <p role="status">{ru ? "Проверяем свечи источника…" : "Checking source candles…"}</p>}
    {observation.state === "unavailable" && <p role="status">{ru ? "Для этого рынка источник свечей сейчас недоступен." : "This market’s candle source is currently unavailable."}</p>}
    {observation.state === "ready" && <p role="status">
      {venue} · 1H · {ru ? "Получено" : "Received"}{" "}
      <time dateTime={utc(observation.receivedAt)}>{visibleUtc(observation.receivedAt)}</time>
      {stale && (ru ? " · Снимок устарел" : " · Stale snapshot")}
    </p>}
    {observation.state === "ready" && !comparison && <p>{ru
      ? "Недостаточно непрерывных закрытых свечей за выбранный период."
      : "There are too few consecutive closed candles for this period."}</p>}
    {comparison && <dl>
      <div><dt>{ru ? "Два сопоставимых закрытия" : "Comparable closes"}</dt>
        <dd><time dateTime={utc(comparison.baseline.closeTime + 1)}>{visibleUtc(comparison.baseline.closeTime + 1)}</time>
          {" · "}{formatVetoPrice(comparison.baseline.close)}<br/>
          <time dateTime={utc(comparison.latest.closeTime + 1)}>{visibleUtc(comparison.latest.closeTime + 1)}</time>
          {" · "}{formatVetoPrice(comparison.latest.close)}</dd></div>
      <div><dt>{ru ? "Изменение цены" : "Price change"}</dt><dd>{comparison.returnPct > 0 ? "+" : ""}{format.format(comparison.returnPct)}%</dd></div>
      <div><dt>{ru ? "Реализованная волатильность" : "Realized volatility"}</dt><dd>{format.format(comparison.realizedVolPct)}%</dd></div>
      <div><dt>{ru ? "Объём в базовом активе" : "Volume in base asset"}</dt><dd>{format.format(comparison.baseVolume)}</dd></div>
    </dl>}
    <div className="vi-actions">
      {(stale || observation.state === "unavailable") && <button className="vi-action" type="button" onClick={() => setRetry(value => value + 1)}>
        {ru ? "Обновить" : "Refresh"}
      </button>}
      {historical && <a href={historical} className="vi-action">{ru ? "Свеча сравнения" : "Replay comparison candle"} <ArrowUpRight size={15} aria-hidden="true"/></a>}
      {chart && <a href={chart} className="vi-action">{ru ? "Открыть график" : "Open chart"} <ArrowUpRight size={15} aria-hidden="true"/></a>}
    </div>
  </section>;
}
