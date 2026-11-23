import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { VetoChartFlowDetail } from "@/components/charts/veto-chart-flow-detail";
import { connectVetoLiveMarket, emptyVetoLiveMarket } from "@/data/market/veto-live-market-stream";
import { chartBookDepthReadout } from "@/domain/chart-order-flow";
import { chartLinkForMarketContext } from "@/domain/veto-charts-v74-market-links";
import type { VetoLiveLevel } from "@/domain/veto-live-market";
import { useI18n } from "@/lib/i18n";
import "@/components/markets/veto-scalp.css";

const SYMBOLS = ["BTC", "ETH", "SOL"] as const;
type ScalpSymbol = (typeof SYMBOLS)[number];

export const Route = createFileRoute("/_shell/scalp")({
  validateSearch: (params: Record<string, unknown>) => ({
    symbol: typeof params["symbol"] === "string" ? params["symbol"].slice(0, 16).toUpperCase() : "BTC",
  }),
  head: () => ({ meta: [{ title: "VETO Scalp — Order Flow" }] }),
  component: ScalpPage,
});

function ScalpPage() {
  const { symbol } = Route.useSearch();
  const { locale } = useI18n();
  const ru = locale === "ru";
  const instrument = SYMBOLS.find(market => market === symbol);
  return <main className="veto-scalp">
    <header>
      <Link to="/markets">{ru ? "Рынки" : "Markets"}</Link>
      <h1>VETO Scalp</h1>
      <p>{ru ? "Поток сделок и глубина Hyperliquid" : "Hyperliquid order flow and depth"}</p>
    </header>
    <nav className="veto-scalp__symbols" aria-label={ru ? "Бессрочные контракты" : "Perpetuals"}>
      {SYMBOLS.map(market => <Link key={market} to="/scalp" search={{ symbol: market }}
        aria-current={market === symbol ? "page" : undefined}>{market}</Link>)}
    </nav>
    {instrument ? <ScalpStream key={instrument} symbol={instrument} /> :
      <p role="status">{ru ? "Для этого инструмента здесь нет доступного потока L2." : "This instrument has no supported L2 stream in Scalp."}</p>}
  </main>;
}

function ScalpStream({ symbol }: { symbol: ScalpSymbol }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const tr = (en: string, translated: string) => ru ? translated : en;
  const [state, setState] = useState(() => emptyVetoLiveMarket("USD"));
  const [replayAt, setReplayAt] = useState<number | null>(null);
  useEffect(() => connectVetoLiveMarket(symbol, "USD", setState), [symbol]);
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
  const chartLink = chartLinkForMarketContext(symbol, null);
  return <>
    <div className="veto-scalp__meta">
      <div><h2>{symbol} {tr("perpetual", "бессрочный")}</h2><p>Hyperliquid · USD</p></div>
      {chartLink && <a href={chartLink}>{tr("Open chart", "Открыть график")}</a>}
      <span role="status" data-scalp-source-status={state.status}>{inReplay ? tr("Session replay", "Повтор сессии") : status}</span>
    </div>
    <dl className="veto-scalp__summary">
      <div><dt>{tr("Spread", "Спред")}</dt><dd>{readout ? number.format(readout.spreadBps) + " bps" : "—"}</dd></div>
      <div><dt>{tr("Book time", "Время стакана")}</dt><dd>{book ? time(book.observedAt) : "—"}</dd></div>
      <div><dt>{tr("Session CVD · USD", "CVD сессии · USD")}</dt>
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
      <VetoChartFlowDetail symbol={symbol} trades={flow} books={replayFrames}
        tradesCurrent={inReplay || state.tradesCurrent} bookCurrent={inReplay || state.bookCurrent} now={now} ru={ru}/>
      <p>{tr("Depth uses independent venue snapshots. Replay covers up to five minutes captured in this connection. Session CVD resets on reconnect.", "Глубина рассчитана по независимым снимкам площадки. Повтор охватывает до пяти минут текущего подключения. CVD сбрасывается при переподключении.")}</p>
    </section>
  </>;
}
