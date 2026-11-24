import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Maximize, Minimize } from "lucide-react";
import { VetoChartFlowDetail } from "@/components/charts/veto-chart-flow-detail";
import { connectVetoMultiVenueMarket, emptyVetoMultiVenueMarket, vetoVenueFeed, type VetoFlowVenue, type VetoMultiVenueState } from "@/data/market/veto-multivenue-market-stream";
import { connectVetoMarketGateway } from "@/data/market/veto-market-gateway-client";
import {
  SCALP_BASE_SYMBOL, SCALP_BOOTSTRAP_SYMBOLS, SCALP_VENUES, scalpCatalogueSymbols, scalpVenue,
} from "@/domain/veto-scalp-catalogue";
import { BYBIT_REST_FRESH_MS, type BybitRestSnapshot, type VetoFlowQuality } from "@/domain/veto-multivenue-flow";
import { captureScalpReplay,readScalpReplay,scalpLargePrints,type ScalpReplay } from "@/domain/veto-scalp-replay";
import { chartBookDepthReadout } from "@/domain/chart-order-flow";
import { chartLinkForMarketContext } from "@/domain/veto-charts-v74-market-links";
import type { VetoLiveLevel } from "@/domain/veto-live-market";
import { useI18n } from "@/lib/i18n";
import "@/components/markets/veto-scalp.css";

const venueLabel = (venue:VetoFlowVenue) => SCALP_VENUES.find(([id])=>id===venue)?.[1] ?? venue;

export const Route = createFileRoute("/_shell/scalp")({
  validateSearch: (params: Record<string, unknown>) => ({
    symbol: typeof params["symbol"] === "string" ? params["symbol"].trim().toUpperCase() : "BTC",
    venue: params["venue"] === undefined
      ? "binance-spot" as const
      : scalpVenue(params["venue"]),
  }),
  head: () => ({ meta: [{ title: "VETO Scalp — Order Flow" }] }),
  component: ScalpPage,
});

function ScalpPage() {
  const { symbol, venue } = Route.useSearch();
  const { locale } = useI18n();
  const ru = locale === "ru";
  const workspace = useRef<HTMLElement>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [fullscreenAvailable, setFullscreenAvailable] = useState(false);
  const [fullscreenError, setFullscreenError] = useState(false);

  useEffect(() => {
    setFullscreenAvailable(Boolean(document.fullscreenEnabled && workspace.current?.requestFullscreen));
    function syncFullscreen() {
      setFullscreen(document.fullscreenElement === workspace.current);
    }
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);

  async function toggleFullscreen() {
    setFullscreenError(false);
    try {
      if (fullscreen) await document.exitFullscreen();
      else await workspace.current?.requestFullscreen();
    } catch {
      setFullscreenError(true);
    }
  }

  return <main className="veto-scalp" ref={workspace}>
    <header>
      <div className="veto-scalp__tools">
        <Link to="/markets">{ru ? "Рынки" : "Markets"}</Link>
        {fullscreenAvailable && <button type="button" onClick={() => void toggleFullscreen()}>
          {fullscreen ? <Minimize size={15} aria-hidden="true"/> : <Maximize size={15} aria-hidden="true"/>}
          {fullscreen ? (ru ? "Выйти из полного экрана" : "Exit full screen") : (ru ? "На весь экран" : "Full screen")}
        </button>}
      </div>
      {fullscreenError && <p role="status">{ru ? "Не удалось переключить полноэкранный режим." : "Full-screen mode could not be changed."}</p>}
      <h1>VETO Scalp</h1>
      <p>{ru ? "Реальные стаканы и сделки выбранной биржи" : "Venue-specific live order books and executions"}</p>
    </header>
    <nav className="veto-scalp__symbols veto-scalp__venues" aria-label={ru ? "Биржа и тип рынка" : "Venue and market type"}>
      {SCALP_VENUES.map(([id,label])=><Link key={id} to="/scalp" search={{symbol,venue:id}}
        aria-current={id===venue?"page":undefined}>{label}</Link>)}
    </nav>
    {venue ? <ScalpVenue key={venue} symbol={symbol} venue={venue} /> :
      <p role="status">{ru ? "Выберите поддерживаемую площадку." : "Choose a supported venue."}</p>}
  </main>;
}

type CatalogueState = { status: "loading" | "unavailable" } |
  { status: "ready"; symbols: string[]; complete: boolean };

function ScalpVenue({ symbol, venue }: { symbol: string; venue: VetoFlowVenue }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const navigate = Route.useNavigate();
  const [catalogue, setCatalogue] = useState<CatalogueState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [filter, setFilter] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ venue });
    fetch("/api/charts-scalp-catalogue?" + query, { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw Error("SCALP_CATALOGUE_UNAVAILABLE");
        const result = await response.json();
        if (result?.ok !== true || result.venue !== venue || result.authorizesTrade !== false ||
          !Array.isArray(result.symbols) || result.symbols.length === 0)
          throw Error("SCALP_CATALOGUE_UNAVAILABLE");
        const symbols = scalpCatalogueSymbols(result.symbols);
        if (!symbols.length) throw Error("SCALP_CATALOGUE_UNAVAILABLE");
        if (!controller.signal.aborted)
          setCatalogue({ status: "ready", symbols, complete: result.complete === true });
      })
      .catch(() => {
        if (!controller.signal.aborted) setCatalogue({ status: "unavailable" });
      });
    return () => controller.abort();
  }, [venue, attempt]);

  const available = catalogue.status === "ready" ? catalogue.symbols : SCALP_BOOTSTRAP_SYMBOLS;
  const selected = SCALP_BASE_SYMBOL.test(symbol) && available.includes(symbol);
  const matches = available.filter(market => market.includes(filter.trim().toUpperCase()));
  return <>
    <div className="veto-scalp__instrument">
      <label htmlFor="veto-scalp-ticker-filter">
        <span>{ru ? "Поиск тикера" : "Search ticker"}</span>
        <input id="veto-scalp-ticker-filter" type="search" value={filter} maxLength={20}
          onChange={event => setFilter(event.target.value)} />
      </label>
      <label htmlFor="veto-scalp-ticker">
        <span id="veto-scalp-ticker-label">{ru ? "Инструмент" : "Instrument"}</span>
        <select id="veto-scalp-ticker" aria-labelledby="veto-scalp-ticker-label" value={selected ? symbol : ""} onChange={event => {
          const next = event.target.value;
          if (next) void navigate({ search: { symbol: next, venue } });
        }}>
          <option value="" disabled>{ru ? "Выбрать инструмент" : "Select instrument"}</option>
          {selected && !matches.includes(symbol) && <option value={symbol}>{symbol}</option>}
          {matches.map(market => <option key={market} value={market}>{market}</option>)}
        </select>
      </label>
    </div>
    {catalogue.status === "loading" && <p role="status">
      {ru ? "Загружаем список инструментов биржи…" : "Loading the venue catalogue…"}
    </p>}
    {catalogue.status === "unavailable" && <div className="veto-scalp__catalogue-status">
      <p role="status">{ru ? "Список инструментов биржи временно недоступен." : "The venue catalogue is temporarily unavailable."}</p>
      <button type="button" onClick={() => {
        setCatalogue({ status: "loading" });
        setAttempt(value => value + 1);
      }}>{ru ? "Повторить" : "Retry"}</button>
    </div>}
    {catalogue.status === "ready" && !catalogue.complete && <p role="status">
      {ru ? "Биржа вернула часть списка инструментов." : "The venue returned a partial catalogue."}
    </p>}
    {selected ? <ScalpStream key={venue + ":" + symbol} symbol={symbol} venue={venue} /> :
      catalogue.status === "ready" && <p role="status">
        {ru ? "Тикер отсутствует в полученном списке этой площадки." : "This ticker is absent from the returned venue catalogue."}
      </p>}
  </>;
}

function ScalpStream({ symbol, venue }: { symbol: string; venue: VetoFlowVenue }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const tr = (en: string, translated: string) => ru ? translated : en;
  const feed = vetoVenueFeed(venue,symbol)!;
  const [state, setState] = useState(() => emptyVetoMultiVenueMarket(feed));
  const [replayAt, setReplayAt] = useState<number | null>(null);
  const [capture,setCapture]=useState<(ScalpReplay & { quality: VetoFlowQuality })|null>(null);
  const [largeThreshold,setLargeThreshold]=useState("10000");
  const [bybitSnapshot, setBybitSnapshot] = useState<BybitRestSnapshot | null>(null);
  const [streamInterrupted, setStreamInterrupted] = useState(false);
  const [showDepth, setShowDepth] = useState(true);
  const [showTape, setShowTape] = useState(true);
  const [depthWidth, setDepthWidth] = useState(55);
  const needsSnapshot = (venue === "bybit-spot" || venue === "bybit-linear") && streamInterrupted;
  useEffect(() => {
    const currentFeed = vetoVenueFeed(venue,symbol)!;
    setState(emptyVetoMultiVenueMarket(currentFeed));
    setReplayAt(null);
    setCapture(null);
    const receive = (next: VetoMultiVenueState) => {
      setState(next);
      if (next.status === "DEGRADED") setStreamInterrupted(true);
      if (next.status === "LIVE" || next.status === "PAUSED") setStreamInterrupted(false);
    };
    return import.meta.env["VITE_VETO_MARKET_GATEWAY_CLIENT_ENABLED"] === "true"
      ? connectVetoMarketGateway(currentFeed, receive)
      : connectVetoMultiVenueMarket(currentFeed, receive);
  }, [venue,symbol]);
  useEffect(() => {
    setBybitSnapshot(null);
    if (!needsSnapshot) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ venue, symbol });
    let timer: number | undefined;
    async function poll() {
      let delay = 8_000;
      try {
        const response = await fetch("/api/charts-bybit-snapshot?" + query, {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12_000)]),
        });
        const retry = Number(response.headers.get("Retry-After"));
        if (Number.isFinite(retry) && retry > 0) delay = Math.max(delay, retry * 1_000);
        const data = response.ok ? await response.json() as {
          transport?: string; snapshot?: BybitRestSnapshot;
        } : null;
        const snapshot = data?.snapshot;
        if (!controller.signal.aborted) setBybitSnapshot(
          data?.transport === "REST_SNAPSHOT" && snapshot?.venue === venue &&
          snapshot.exchangeSymbol === feed.exchangeSymbol ? snapshot : null,
        );
      } catch {
        if (!controller.signal.aborted) setBybitSnapshot(null);
      }
      if (!controller.signal.aborted) timer = window.setTimeout(() => void poll(), delay);
    }
    void poll();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [needsSnapshot, venue, symbol, feed.exchangeSymbol]);

  const currentTime = Date.now();
  const isFresh = (timestamp: number) => timestamp <= currentTime + 5_000 &&
    currentTime - timestamp <= BYBIT_REST_FRESH_MS;
  const restBook = needsSnapshot && bybitSnapshot?.book && isFresh(bybitSnapshot.book.observedAt)
    ? bybitSnapshot.book : null;
  const restTrades = needsSnapshot && bybitSnapshot ? bybitSnapshot.trades.filter(trade => isFresh(trade.time)) : [];
  const usingRest = capture===null && (restBook !== null || restTrades.length > 0);

  const replay= capture && replayAt!==null ? readScalpReplay(capture,replayAt):null;
  const replayIndex = capture?.frames.findIndex(frame=>frame.observedAt===replayAt)??-1;
  const inReplay = replay!==null;
  const book = usingRest ? restBook : replay ? replay.book : state.book;
  const quality = capture?.quality ?? state.quality;
  const binanceSpotSnapshot = venue === "binance-spot" && quality === "BINANCE_SNAPSHOT_20";
  const replayFrames = replay ? replay.frames : state.depthFrames;
  const flow = replay ? replay.prints : state.flowPrints;
  const prints = usingRest ? restTrades.slice(0, 12) : inReplay ? flow.slice().sort((a, b) => b.time - a.time || a.id.localeCompare(b.id)).slice(0, 12) : state.tradesCurrent ? state.trades : [];
  const readout = book && chartBookDepthReadout(book);
  const now = inReplay ? replayAt! : Date.now();
  const alerts= !usingRest&&(inReplay||state.tradesCurrent)&&largeThreshold.trim()!==""?scalpLargePrints(flow,feed.symbol,now,Number(largeThreshold)):[];
  const { price, size, compact, tiny, money, date } = useMemo(() => ({
    price: new Intl.NumberFormat(locale, { maximumFractionDigits: 16, useGrouping: false }),
    size: new Intl.NumberFormat(locale, { maximumSignificantDigits: 8 }),
    compact: new Intl.NumberFormat(locale, { notation: "compact", maximumSignificantDigits: 4 }),
    tiny: new Intl.NumberFormat(locale, { notation: "scientific", maximumSignificantDigits: 6 }),
    money: new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }),
    date: new Intl.DateTimeFormat(locale, {
      hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "UTC", hourCycle: "h23",
    }),
  }), [locale]);
  const quotePrice = (value: number) => value < 0.000000000001 ? tiny.format(value) : price.format(value);
  const time = (timestamp: number) => date.format(timestamp) + " UTC";
  const depthGroups: { label: string; side: string; levels: VetoLiveLevel[] }[] = book ? [
    { label: tr("Bids", "Покупка"), side: "bid", levels: book.bids.slice(0, 14) },
    { label: tr("Asks", "Продажа"), side: "ask", levels: book.asks.slice(0, 14) },
  ] : [];
  const topLevelSize = Math.max(1e-12, ...depthGroups.flatMap(group => group.levels.map(level => level.size)));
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
        usingRest?tr("Periodic Bybit REST snapshots","Периодические снимки Bybit REST"):
        !book ? tr("Waiting for market depth","Ожидаем стакан"):
        quality==="BINANCE_SEQUENCED_20"?tr("Sequence-verified top 20","20 уровней, последовательность проверена"):
        binanceSpotSnapshot ? tr("Top 20 · WebSocket snapshots","20 уровней · снимки WebSocket"):
        quality==="BINANCE_SNAPSHOT_20"?tr("Top 20 depth snapshots","Снимки 20 уровней"):
        quality==="HL_SNAPSHOT_20"?tr("Venue snapshots","Снимки площадки"):
        quality==="KRAKEN_CRC32_VERIFIED"?tr("L2 depth 25 · CRC32 on top 10","L2 25 уровней · CRC32 для первых 10"):
        tr("Reconstructed L2 · no checksum certification","Восстановленный L2 · без проверки checksum")
      }</p></div>
      <div className="veto-scalp__source">
        <span role="status" data-scalp-source-status={state.status}
          data-scalp-transport={usingRest ? "rest" : undefined}>
          {usingRest ? tr("REST snapshot · WebSocket unavailable", "Снимок REST · WebSocket недоступен") :
            inReplay ? tr("Session replay", "Повтор сессии") : status}
        </span>
        {chartLink && <a href={chartLink}>{tr("Open chart", "Открыть график")}</a>}
      </div>
    </div>
    <dl className="veto-scalp__summary">
      <div><dt>{tr("Spread", "Спред")}</dt><dd>{readout ? size.format(readout.spreadBps) + " bps" : "—"}</dd></div>
      <div><dt>{binanceSpotSnapshot ? tr("Snapshot received", "Снимок получен") : tr("Book time", "Время стакана")}</dt><dd>{book ? time(book.observedAt) : "—"}</dd></div>
      <div><dt>{tr("Session CVD", "CVD сессии") + " · " + feed.quote}</dt>
        <dd>{!usingRest && !inReplay && state.tradesCurrent && state.session.tradeCount ? money.format(state.session.buyQuote - state.session.sellQuote) : "—"}</dd></div>
    </dl>
    {!usingRest && (capture || state.depthFrames.length>1) && <div className="veto-scalp__replay">
      <button type="button" onClick={()=>{
        if(capture){setCapture(null);setReplayAt(null);return;}
        const frozen=captureScalpReplay(feed.symbol,state.depthFrames,state.flowPrints,Date.now());
        if(frozen){setCapture({...frozen,quality:state.quality});setReplayAt(frozen.frames[0]!.observedAt);}
      }}>{inReplay ? tr("Return to live", "К текущему потоку") : tr("Freeze & replay session", "Зафиксировать и повторить сессию")}</button>
      {inReplay && capture && <><label>{tr("Recorded L2 snapshot", "Записанный снимок стакана")}
        <input type="range" min={0} max={capture.frames.length - 1} value={replayIndex}
          onChange={event => setReplayAt(capture.frames[Number(event.target.value)]?.observedAt ?? null)}
          aria-valuetext={time(replayAt!)}/>
      </label><span>{time(replayAt!)} · {replayIndex+1}/{capture.frames.length}</span>
      <button type="button" disabled={replayIndex<=0} onClick={()=>setReplayAt(capture.frames[replayIndex-1]?.observedAt??null)}>{tr("Previous","Назад")}</button>
      <button type="button" disabled={replayIndex>=capture.frames.length-1} onClick={()=>setReplayAt(capture.frames[replayIndex+1]?.observedAt??null)}>{tr("Next","Вперёд")}</button>
      <small>{tr("Frozen session capture; not a historical exchange archive.","Зафиксированная сессия, не исторический архив биржи.")}</small></>}
    </div>}
    <div className="veto-scalp__tools" role="group" aria-label={tr("Panel layout", "Панели рабочего пространства")}>
      <button type="button" aria-pressed={showDepth} aria-controls="veto-scalp-depth-panel"
        onClick={() => setShowDepth(value => !value)}>{tr("Order book", "Стакан")}</button>
      <button type="button" aria-pressed={showTape} aria-controls="veto-scalp-tape-panel"
        onClick={() => setShowTape(value => !value)}>{tr("Trade tape", "Лента сделок")}</button>
      {showDepth && showTape && <label className="veto-scalp__resize">
        {tr("Book width", "Ширина стакана")}
        <input type="range" min={40} max={70} value={depthWidth}
          onChange={event => setDepthWidth(Number(event.target.value))}
          aria-valuetext={depthWidth + "%"}/>
      </label>}
    </div>
    <div className="veto-scalp__panels" data-side-by-side={showDepth && showTape}
      style={{ "--veto-scalp-book-share": depthWidth / 100 } as CSSProperties}>
      <section id="veto-scalp-depth-panel" hidden={!showDepth} aria-label={tr("Depth of market", "Стакан заявок")}>
        <h3>{tr("Depth of market", "Стакан заявок")}</h3>
        {book ? <div className="veto-scalp__depth" data-scalp-book>
          {depthGroups.map(group => <table key={group.side} data-side={group.side}>
            <caption>{group.label}</caption>
            <thead><tr><th scope="col">{tr("Price", "Цена")}</th><th scope="col">{symbol}</th></tr></thead>
            <tbody>{group.levels.map(level => <tr key={level.price}>
              <td>{quotePrice(level.price)}</td>
              <td className="veto-scalp__level" title={size.format(level.size) + " " + symbol}>
                <span aria-hidden="true" className="veto-scalp__level-bar" style={{ width: 100 * level.size / topLevelSize + "%" }} />
                <span aria-label={size.format(level.size)}>{compact.format(level.size)}</span>
              </td>
            </tr>)}</tbody>
          </table>)}
        </div> : <p>{tr("Waiting for a current L2 snapshot.", "Ожидаем свежий снимок стакана.")}</p>}
      </section>
      <section id="veto-scalp-tape-panel" hidden={!showTape} aria-label={tr("Time and sales", "Лента сделок")}>
        <h3>{tr("Time and sales", "Лента сделок")}</h3>
        {(venue === "binance-usdm" || venue === "okx-spot" || venue === "okx-swap") &&
          <p>{tr("Venue-aggregated prints", "Сделки сгруппированы биржей")}</p>}
        {prints.length ? <div className="veto-scalp__table" role="region" aria-label={tr("Recent executions", "Последние сделки")} tabIndex={0}>
          <table data-scalp-prints>
          <thead><tr><th scope="col">UTC</th><th scope="col">{tr("Side", "Сторона")}</th><th scope="col">{tr("Price", "Цена")}</th><th scope="col">{symbol}</th></tr></thead>
          <tbody>{prints.map(trade => <tr key={trade.id} data-side={trade.side === "B" ? "bid" : "ask"}>
            <td>{date.format(trade.time)}</td><td>{trade.side === "B" ? tr("Buy", "Покупка") : tr("Sell", "Продажа")}</td>
            <td>{quotePrice(trade.price)}</td><td>{size.format(trade.size)}</td>
          </tr>)}</tbody>
        </table></div> : <p>{tr("Waiting for recent confirmed trades.", "Ожидаем свежие подтверждённые сделки.")}</p>}
      </section>
    </div>
    {!usingRest && <section className="veto-scalp__analysis veto-scalp-alerts" aria-label={tr("Large prints","Крупные сделки")}>
      <h3>{tr("Large prints monitor","Монитор крупных сделок")}</h3>
      <label>{tr("Minimum print notional","Минимальный объём сделки")} · {feed.quote}
        <input type="number" inputMode="decimal" min="0.01" step="any" value={largeThreshold} onChange={e=>setLargeThreshold(e.target.value)}/>
      </label>
      <p>{tr("Observed executions in the preceding 30 seconds; venue aggregates may represent several trades. No inference of trader identity.","Наблюдаемые сделки за предыдущие 30 секунд; агрегаты биржи могут включать несколько сделок. Личность участников не определяется.")}</p>
      {alerts.length?<div className="veto-scalp__table" role="region" aria-label={tr("Large executions","Крупные исполнения")} tabIndex={0}><table><thead><tr><th>UTC</th><th>{tr("Side","Сторона")}</th><th>{tr("Price","Цена")}</th><th>{feed.quote}</th></tr></thead><tbody>{alerts.map(t=><tr key={t.id} data-side={t.side==="B"?"bid":"ask"}><td>{date.format(t.time)}</td><td>{t.side==="B"?tr("Buy","Покупка"):tr("Sell","Продажа")}</td><td>{quotePrice(t.price)}</td><td>{money.format(t.quoteNotional)}</td></tr>)}</tbody></table></div>:<p role="status">{tr("No qualifying observed prints.","Нет наблюдаемых сделок выше порога.")}</p>}
    </section>}
    {usingRest ? <p className="veto-scalp__analysis">{tr(
      "Session CVD, replay and order-flow analytics require the streaming feed.",
      "Для CVD сессии, повтора и анализа потока заявок требуется WebSocket.",
    )}</p> : <section className="veto-scalp__analysis" aria-label={tr("Order-flow analytics", "Анализ потока заявок")}>
      <h3>{tr("Order-flow analytics", "Анализ потока заявок")}</h3>
      <VetoChartFlowDetail symbol={feed.symbol} venueLabel={label} trades={flow} books={replayFrames}
        tradesCurrent={inReplay || state.tradesCurrent} bookCurrent={inReplay || state.bookCurrent} now={now} ru={ru}/>
      <p>{tr("Order-book depth represents only the selected venue and feed quality. Replay covers observed session frames only; CVD resets on reconnect. No order execution or cross-venue blending.",
        "Стакан относится только к выбранной бирже и качеству её потока. Повтор показывает записанные кадры сессии; CVD сбрасывается при переподключении. Ордеров и смешения бирж здесь нет.")}</p>
    </section>}
  </>;
}
