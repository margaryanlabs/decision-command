import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { VetoChartFlowDetail } from "@/components/charts/veto-chart-flow-detail";
import { connectVetoMultiVenueMarket, emptyVetoMultiVenueMarket, vetoVenueFeed, type VetoFlowVenue } from "@/data/market/veto-multivenue-market-stream";
import { connectVetoMarketGateway } from "@/data/market/veto-market-gateway-client";
import { chartBookDepthReadout } from "@/domain/chart-order-flow";
import { chartLinkForMarketContext } from "@/domain/veto-charts-v74-market-links";
import type { VetoLiveLevel } from "@/domain/veto-live-market";
import { useI18n } from "@/lib/i18n";
import "@/components/markets/veto-scalp.css";

const SYMBOLS = ["BTC", "ETH", "SOL"] as const;
type ScalpSymbol = (typeof SYMBOLS)[number];
const VENUES = [
  ["binance-spot","Binance Spot"],["binance-usdm","Binance Futures"],
  ["bybit-spot","Bybit Spot"],["bybit-linear","Bybit Perpetual"],
  ["okx-spot","OKX Spot"],["okx-swap","OKX SWAP"],
  ["kraken-spot","Kraken Spot"],
  ["hyperliquid","Hyperliquid"]
] as const satisfies readonly (readonly [VetoFlowVenue,string])[];
const venueLabel = (venue:VetoFlowVenue) => VENUES.find(([id])=>id===venue)?.[1] ?? venue;

export const Route = createFileRoute("/_shell/scalp")({
  validateSearch: (params: Record<string, unknown>) => ({
    symbol: typeof params["symbol"] === "string" ? params["symbol"].slice(0, 16).toUpperCase() : "BTC",
    venue: params["venue"] === undefined
      ? "binance-spot" as const
      : VENUES.find(([id]) => id === params["venue"])?.[0] ?? null,
  }),
  head: () => ({ meta: [{ title: "VETO Scalp — Order Flow" }] }),
  component: ScalpPage,
});

function ScalpPage() {
  const { symbol, venue } = Route.useSearch();
  const { locale } = useI18n();
  const ru = locale === "ru";
  const instrument = SYMBOLS.find(market => market === symbol);
  return <main className="veto-scalp">
    <header>
      <Link to="/markets">{ru ? "Рынки" : "Markets"}</Link>
      <h1>VETO Scalp</h1>
      <p>{ru ? "Реальные стаканы и сделки выбранной биржи" : "Venue-specific live order books and executions"}</p>
    </header>
    <nav className="veto-scalp__symbols veto-scalp__venues" aria-label={ru ? "Биржа и тип рынка" : "Venue and market type"}>
      {VENUES.map(([id,label])=><Link key={id} to="/scalp" search={{symbol,venue:id}}
        aria-current={id===venue?"page":undefined}>{label}</Link>)}
    </nav>
    <nav className="veto-scalp__symbols" aria-label={ru ? "Актив" : "Asset"}>
      {SYMBOLS.map(market => <Link key={market} to="/scalp" search={{ symbol: market,venue }}
        aria-current={market === symbol ? "page" : undefined}>{market}</Link>)}
    </nav>
    {instrument && venue ? <ScalpStream key={venue+":"+instrument} symbol={instrument} venue={venue} /> :
      <p role="status">{ru ? "Для этого инструмента здесь нет доступного потока L2." : "This instrument has no supported L2 stream in Scalp."}</p>}
  </main>;
}

function ScalpStream({ symbol,venue }: { symbol: ScalpSymbol;venue:VetoFlowVenue }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const tr = (en: string, translated: string) => ru ? translated : en;
  const feed = vetoVenueFeed(venue,symbol)!;
  const [state, setState] = useState(() => emptyVetoMultiVenueMarket(feed));
  const [replayAt, setReplayAt] = useState<number | null>(null);
  useEffect(() => {
    const currentFeed = vetoVenueFeed(venue,symbol)!;
    setState(emptyVetoMultiVenueMarket(currentFeed));
    setReplayAt(null);
    return import.meta.env["VITE_VETO_MARKET_GATEWAY_CLIENT_ENABLED"] === "true"
      ? connectVetoMarketGateway(currentFeed,setState)
      : connectVetoMultiVenueMarket(currentFeed,setState);
  }, [venue,symbol]);
  const replayIndex = replayAt === null ? -1 : state.depthFrames.findIndex(frame => frame.observedAt === replayAt);
  const inReplay = replayIndex >= 0;
  const book = inReplay ? state.depthFrames[replayIndex] ?? null : state.book;
  const replayFrames = inReplay ? state.depthFrames.slice(0, replayIndex + 1) : state.depthFrames;
  const flow = inReplay ? state.flowPrints.filter(print => print.time <= replayAt!) : state.flowPrints;
  const prints = inReplay ? flow.slice().sort((a, b) => b.time - a.time || a.id.localeCompare(b.id)).slice(0, 12) : state.tradesCurrent ? state.trades : [];
  const readout = book && chartBookDepthReadout(book);
  const now = inReplay ? replayAt! : Date.now();
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 7 });
  const money = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const date = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone:"UTC", hourCycle:"h23" });
  const time = (timestamp: number) => date.format(timestamp) + " UTC";
  const depthGroups: { label: string; side: string; levels: VetoLiveLevel[] }[] = book ? [
    { label: tr("Bids", "Покупка"), side: "bid", levels: book.bids.slice(0, 14) },
    { label: tr("Asks", "Продажа"), side: "ask", levels: book.asks.slice(0, 14) },
  ] : [];
  const status = {
    LIVE: tr("Live trades and depth", "Сделки и глубина в реальном времени"),
    CONNECTING: tr("Connecting to venue", "Подключение к площадке"),
    DEGRADED: tr("Partial or delayed feed", "Частичный поток или задержка"),
    PAUSED: tr("Paused while offline or hidden", "Пауза вне сети или в фоновой вкладке"),
  }[state.status];
  const linkedInstrument = venue==="hyperliquid"?symbol:
    venue==="binance-spot"?"BINANCE:SPOT:"+symbol+"USDT":
    venue==="binance-usdm"?"BINANCE:USDM:"+symbol+"USDT":null;
  const chartLink = linkedInstrument?chartLinkForMarketContext(linkedInstrument, null):null;
  const label=venueLabel(venue);
  return <>
    <div className="veto-scalp__meta">
      <div><h2>{symbol} · {label}</h2><p>{feed.exchangeSymbol} · {feed.quote} · {
        state.quality==="BINANCE_SEQUENCED_20"?tr("Sequence-verified top 20","20 уровней, последовательность проверена"):
        state.quality==="BINANCE_SNAPSHOT_20"?tr("Top 20 depth snapshots","Снимки 20 уровней"):
        state.quality==="HL_SNAPSHOT_20"?tr("Venue snapshots","Снимки площадки"):
        state.quality==="KRAKEN_CRC32_VERIFIED"?tr("L2 depth 25 · CRC32 on top 10","L2 25 уровней · CRC32 для первых 10"):
        tr("Reconstructed L2 · no checksum certification","Восстановленный L2 · без проверки checksum")
      }</p></div>
      {chartLink && <a href={chartLink}>{tr("Open chart", "Открыть график")}</a>}
      <span role="status" data-scalp-source-status={state.status}>{inReplay ? tr("Session replay", "Повтор сессии") : status}{state.issue?" · "+state.issue:""}</span>
    </div>
    <dl className="veto-scalp__summary">
      <div><dt>{tr("Spread", "Спред")}</dt><dd>{readout ? number.format(readout.spreadBps) + " bps" : "—"}</dd></div>
      <div><dt>{tr("Book time", "Время стакана")}</dt><dd>{book ? time(book.observedAt) : "—"}</dd></div>
      <div><dt>{tr("Session CVD", "CVD сессии") + " · " + feed.quote}</dt>
        <dd>{!inReplay && state.tradesCurrent && state.session.tradeCount ? money.format(state.session.buyQuote - state.session.sellQuote) : "—"}</dd></div>
    </dl>
    {state.depthFrames.length > 1 && <div className="veto-scalp__replay">
      <button type="button" onClick={() => setReplayAt(inReplay ? null : state.depthFrames[0]?.observedAt ?? null)}>
        {inReplay ? tr("Return to live", "К текущему потоку") : tr("Replay this session", "Повторить эту сессию")}
      </button>
      {inReplay && <label>{tr("Recorded L2 snapshot", "Записанный снимок стакана")}
        <input type="range" min={0} max={state.depthFrames.length - 1} value={replayIndex}
          onChange={event => setReplayAt(state.depthFrames[Number(event.target.value)]?.observedAt ?? null)}
          aria-valuetext={time(replayAt!)}/>
      </label>}
    </div>}
    <div className="veto-scalp__panels">
      <section aria-label={tr("Depth of market", "Стакан заявок")}>
        <h3>{tr("Depth of market", "Стакан заявок")}</h3>
        {book ? <div className="veto-scalp__depth" data-scalp-book>
          {depthGroups.map(group => <table key={group.side} data-side={group.side}>
            <caption>{group.label}</caption>
            <thead><tr><th>{tr("Price", "Цена")}</th><th>{tr("Size", "Объём")}</th></tr></thead>
            <tbody>{group.levels.map(level => <tr key={level.price}><td>{number.format(level.price)}</td><td>{number.format(level.size)}</td></tr>)}</tbody>
          </table>)}
        </div> : <p>{tr("Waiting for a current L2 snapshot.", "Ожидаем свежий снимок стакана.")}</p>}
      </section>
      <section aria-label={tr("Time and sales", "Лента сделок")}>
        <h3>{tr("Time and sales", "Лента сделок")}</h3>
        {(venue === "binance-usdm" || venue === "okx-spot" || venue === "okx-swap") &&
          <p>{tr("Venue-aggregated prints", "Сделки сгруппированы биржей")}</p>}
        {prints.length ? <table data-scalp-prints>
          <thead><tr><th>UTC</th><th>{tr("Side", "Сторона")}</th><th>{tr("Price", "Цена")}</th><th>{tr("Size", "Объём")}</th></tr></thead>
          <tbody>{prints.map(trade => <tr key={trade.id} data-side={trade.side === "B" ? "bid" : "ask"}>
            <td>{date.format(trade.time)}</td><td>{trade.side === "B" ? tr("Buy", "Покупка") : tr("Sell", "Продажа")}</td>
            <td>{number.format(trade.price)}</td><td>{number.format(trade.size)}</td>
          </tr>)}</tbody>
        </table> : <p>{tr("Waiting for recent confirmed trades.", "Ожидаем свежие подтверждённые сделки.")}</p>}
      </section>
    </div>
    <section className="veto-scalp__analysis" aria-label={tr("Order-flow analytics", "Анализ потока заявок")}>
      <h3>{tr("Order-flow analytics", "Анализ потока заявок")}</h3>
      <VetoChartFlowDetail symbol={feed.symbol} venueLabel={label} trades={flow} books={replayFrames}
        tradesCurrent={inReplay || state.tradesCurrent} bookCurrent={inReplay || state.bookCurrent} now={now} ru={ru}/>
      <p>{tr("Order-book depth represents only the selected venue and feed quality. Replay covers observed session frames only; CVD resets on reconnect. No order execution or cross-venue blending.",
        "Стакан относится только к выбранной бирже и качеству её потока. Повтор показывает записанные кадры сессии; CVD сбрасывается при переподключении. Ордеров и смешения бирж здесь нет.")}</p>
    </section>
  </>;
}
