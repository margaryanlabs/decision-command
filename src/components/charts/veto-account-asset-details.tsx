import { useEffect, useState } from "react";
import { fetchCandles, type Candle } from "@/data/market/market-intelligence";
import { collectVetoDerivatives, DERIVATIVES_MAX_AGE_MS, parseDerivativesEnvelope, type DerivativesRow } from "@/data/market/veto-derivatives-context";
import { chartReturnRelationship } from "@/domain/chart-asset-relationships";
import { chartLinkForMarketContext } from "@/domain/veto-charts-v74-market-links";
import type { VetoMarket } from "@/domain/veto-market-catalog";
import { useVetoEyeLiveContext } from "./veto-eye-lite-context";

type Panel = "relationship" | "derivatives" | "news";
const asTime = (ms: number) => new Date(ms).toISOString().slice(0, 16).replace("T", " ") + " UTC";

export function VetoAccountAssetDetails({ market, reference, rows, asOf, clock, hours, ru }: {
  market: VetoMarket; reference: VetoMarket | null; rows: Candle[]; asOf: number; clock: number; hours: 24 | 168; ru: boolean;
}) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const derivatives = market.kind === "perp" && !market.dex && ["BTC", "ETH", "SOL"].includes(market.base) &&
    (market.venue === "Hyperliquid" ? market.coin === market.base :
      market.binanceMarket === "usdm" && market.binanceSymbol === market.base + "USDT");
  const panels: { id: Panel; label: string }[] = [
    { id: "news", label: ru ? "Новости рынка" : "Market headlines" },
    ...(reference ? [{ id: "relationship" as const, label: ru ? "Связь с BTC" : "BTC relationship" }] : []),
    ...(derivatives ? [{ id: "derivatives" as const, label: ru ? "Фандинг и позиции" : "Funding and positioning" }] : []),
  ];
  return <div className="ve-asset-evidence" data-asset-evidence>
    <div className="vi-actions" role="group" aria-label={ru ? "Контекст рынка" : "Market context"}>
      {panels.map(item => <button key={item.id} className="vi-action" aria-pressed={panel === item.id}
        type="button" onClick={() => setPanel(current => current === item.id ? null : item.id)}>{item.label}</button>)}
    </div>
    {panel === "relationship" && reference && <AssetRelationship key={reference.coin}
      rows={rows} reference={reference} asOf={asOf} hours={hours} ru={ru}/>}
    {panel === "derivatives" && derivatives && <AssetDerivatives key={market.coin} market={market} clock={clock} ru={ru}/>}
    {panel === "news" && <AssetNews base={market.base} ru={ru}/>}
  </div>;
}

function AssetRelationship({ rows, reference, asOf, hours, ru }: {
  rows: Candle[]; reference: VetoMarket; asOf: number; hours: 24 | 168; ru: boolean;
}) {
  const [peer, setPeer] = useState<Candle[] | "loading" | "error">("loading");
  useEffect(() => {
    const request = new AbortController();
    void fetchCandles(reference.coin, "1h", 180, AbortSignal.any([request.signal, AbortSignal.timeout(8_000)]))
      .then(result => { if (!request.signal.aborted) setPeer(result); })
      .catch(() => { if (!request.signal.aborted) setPeer("error"); });
    return () => request.abort();
  }, [reference.coin]);
  const measured = Array.isArray(peer) ? chartReturnRelationship(rows, peer, asOf, hours) : null;
  return <div aria-live="polite">
    {measured ? <dl>
      <div><dt>{ru ? "Корреляция часовых лог-доходностей" : "Correlation of hourly log returns"}</dt>
        <dd>{new Intl.NumberFormat(ru ? "ru-RU" : "en-GB", { maximumFractionDigits: 3 }).format(measured.coefficient)}</dd></div>
      <div><dt>{ru ? "Совпавшие наблюдения" : "Aligned observations"}</dt>
        <dd>{measured.samples} · {asTime(measured.first + 1)} → {asTime(measured.last + 1)}</dd></div>
    </dl> : <p>{peer === "loading" ? (ru ? "Проверяем закрытия BTC…" : "Checking BTC closes…") :
      ru ? "Нет полной сопоставимой выборки закрытий." : "A complete, comparable set of closes is unavailable."}</p>}
    <small>{reference.coin} · {reference.venue} · {ru ? "Связь за выбранный период" : "Relationship over the selected window"}</small>
    <a className="vi-action" href={chartLinkForMarketContext(reference.coin, "1h") ?? undefined}>{ru ? "График BTC" : "BTC chart"}</a>
  </div>;
}

function AssetDerivatives({ market, clock, ru }: { market: VetoMarket; clock: number; ru: boolean }) {
  const [row, setRow] = useState<DerivativesRow | "loading" | null>("loading");
  useEffect(() => {
    const abort = new AbortController();
    const request = async () => {
      let data: unknown = null;
      if (market.venue === "Binance") {
        const response = await fetch("/api/charts-derivatives?symbol=" + encodeURIComponent(market.base), {
          method: "GET", cache: "no-store", credentials: "omit", signal: AbortSignal.any([abort.signal, AbortSignal.timeout(8_000)]),
        });
        if (response.ok && response.headers.get("content-type")?.includes("application/json")) data = await response.json();
      } else {
        data = await collectVetoDerivatives(market.base, Date.now(), fetch, ["Hyperliquid"]);
      }
      const parsed = parseDerivativesEnvelope(data, market.base, Date.now());
      if (!abort.signal.aborted) setRow(parsed?.rows.find(item => item.venue === market.venue) ?? null);
    };
    void request().catch(() => { if (!abort.signal.aborted) setRow(null); });
    return () => abort.abort();
  }, [market.base, market.venue]);
  const format = new Intl.NumberFormat(ru ? "ru-RU" : "en-GB", { maximumFractionDigits: 4 });
  if (!row || row === "loading") return <p role="status">{row === "loading"
    ? ru ? "Проверяем данные деривативов…" : "Checking derivatives data…"
    : ru ? "Данные выбранной биржи недоступны." : "Data from the selected venue is unavailable."}</p>;
  return <div>
    <dl>
      <div><dt>{ru ? "Фандинг" : "Funding"} · {row.fundingPeriod === "1h" ? "1H" : ru ? "период биржи" : "venue period"}</dt>
        <dd>{format.format(row.fundingRate * 100)}%</dd></div>
      <div><dt>{ru ? "Открытый интерес" : "Open interest"}</dt><dd>{format.format(row.openInterestNotional)} {row.quote}</dd></div>
      <div><dt>{ru ? "Маркировочная цена" : "Mark price"}</dt><dd>{format.format(row.markPrice)} {row.quote}</dd></div>
    </dl>
    {clock - row.observedAt > DERIVATIVES_MAX_AGE_MS && <p role="status">{ru
      ? "Снимок устарел. Откройте раздел повторно для обновления." : "Older snapshot. Reopen this section for a fresh observation."}</p>}
    <small>{row.source} · {row.timeProvenance === "EXCHANGE" ? ru ? "Биржевое время" : "Exchange time" : ru ? "Время получения" : "Received"} · {asTime(row.observedAt)}</small>
  </div>;
}

function AssetNews({ base, ru }: { base: string; ru: boolean }) {
  const { data, state, reload } = useVetoEyeLiveContext();
  const news = data.news.filter(item => {
    if (!item || !Array.isArray(item.assets) || !item.assets.includes(base) || typeof item.title !== "string" ||
        typeof item.source !== "string" || !Number.isFinite(item.publishedAt) ||
        item.publishedAt > data.asOf || data.asOf - item.publishedAt > 2 * 86_400_000) return false;
    try {
      const link = new URL(item.url);
      return link.protocol === "https:" && !link.username && !link.password;
    } catch { return false; }
  }).slice(0, 6);
  return <div>
    {state === "loading" && <p role="status">{ru ? "Загружаем публичные источники…" : "Loading public sources…"}</p>}
    {(state === "error" || state === "stale" || data.sources.news === "UNAVAILABLE" && state === "ready") &&
      <p role="status">{state === "stale" ? ru ? "Сохранённый снимок новостей" : "Cached news snapshot" :
        ru ? "Лента новостей недоступна" : "News sources are unavailable"} <button type="button" className="vi-action" onClick={reload}>
        {ru ? "Обновить" : "Refresh"}</button></p>}
    {news.length ? <ul className="ve-changes-list">{news.map(item => <li key={item.url}>
      <a href={item.url} target="_blank" rel="noopener noreferrer"><span><strong>{item.title}</strong>
        <span>{item.source} · {asTime(item.publishedAt)}</span></span></a>
    </li>)}</ul> : state === "ready" && data.sources.news !== "UNAVAILABLE" &&
      <p>{ru ? "В источниках нет свежих публикаций с меткой этого актива." : "The source sample has no recent headlines tagged with this asset."}</p>}
  </div>;
}
