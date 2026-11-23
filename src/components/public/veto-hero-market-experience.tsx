import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, Maximize2, Minimize2, Pause, Play, RotateCcw, ShieldCheck } from "lucide-react";
import { fetchCandles } from "@/data/market/market-intelligence";
import { observedClosedCandles, type PublicCandleObservation } from "@/domain/observed-closed-candles";
import { useI18n } from "@/lib/i18n";
import "./veto-hero-market-experience.css";
import { VetoHeroCanvasTheatre } from "./veto-hero-canvas-theatre";

/**
 * Editorial-only market replay. Uses the existing verified, contiguous CLOSED
 * 15-minute observations. It does not simulate prices, P&L, orders or VETO signals.
 * The public live decision / source panel remains available from the homepage.
 */
const ASSETS = ["BTC", "ETH", "SOL", "BNB", "XRP", "AAVE", "AVAX", "LINK", "SUI", "DOGE"] as const;
type HeroAsset = (typeof ASSETS)[number];
type View = "LONG" | "WAIT" | "SHORT";
type MarketState = {
  symbol: HeroAsset;
  status: "LOADING" | "OBSERVED" | "UNAVAILABLE";
  candles: PublicCandleObservation[];
  checkedAt: number | null;
};
const REVEAL_RESERVE = 26;
const MIN_CANDLES = 36;

const currency = (price: number) =>
  new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: price < 1 ? 5 : 2,
  }).format(price);

export function VetoHeroMarketExperience() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const [symbol, setSymbol] = useState<HeroAsset>("BTC");
  const [view, setView] = useState<View>("WAIT");
  const [revision, setRevision] = useState(0);
  const [holding, setHolding] = useState(false);
  const [shown, setShown] = useState(0);
  const [compact, setCompact] = useState(false);
  const [zoom, setZoom] = useState(1);
  const holdAdvancedRef = useRef(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const [browserFullscreen, setBrowserFullscreen] = useState(false);
  const [fallbackFullscreen, setFallbackFullscreen] = useState(false);
  const [market, setMarket] = useState<MarketState>({
    symbol: "BTC", status: "LOADING", candles: [], checkedAt: null,
  });

  useEffect(() => {
    const query = window.matchMedia("(max-width: 700px)");
    const sync = () => setCompact(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const syncFullscreen = () => {
      setBrowserFullscreen(document.fullscreenElement === stageRef.current);
    };
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);

  useEffect(() => {
    if (!fallbackFullscreen) return;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const exitFallback = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFallbackFullscreen(false);
    };
    window.addEventListener("keydown", exitFallback);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", exitFallback);
    };
  }, [fallbackFullscreen]);

  const isImmersive = browserFullscreen || fallbackFullscreen;
  const toggleFullscreen = () => {
    const stage = stageRef.current;
    if (!stage) return;
    if (fallbackFullscreen) {
      setFallbackFullscreen(false);
    } else if (document.fullscreenElement === stage) {
      void document.exitFullscreen();
    } else if (stage.requestFullscreen) {
      void stage.requestFullscreen().catch(() => setFallbackFullscreen(true));
    } else {
      setFallbackFullscreen(true);
    }
  };

  useEffect(() => {
    let cancelled = false;
    setHolding(false);
    setMarket({ symbol, status: "LOADING", candles: [], checkedAt: null });
    setShown(0);
    void (async () => {
      try {
        const now = Date.now();
        const fetched = await fetchCandles(symbol, "15m", 96);
        const verified = observedClosedCandles(fetched, now);
        if (verified.length < MIN_CANDLES) throw new Error("INSUFFICIENT_VERIFIED_CANDLES");
        if (!cancelled) {
          setShown(Math.max(24, verified.length - REVEAL_RESERVE));
          setMarket({ symbol, status: "OBSERVED", candles: verified, checkedAt: now });
        }
      } catch {
        if (!cancelled) {
          setMarket({ symbol, status: "UNAVAILABLE", candles: [], checkedAt: Date.now() });
        }
      }
    })();
    return () => { cancelled = true; };
  }, [symbol, revision]);

  const candles = market.symbol === symbol && market.status === "OBSERVED" ? market.candles : [];
  const end = Math.min(shown, candles.length);
  const complete = candles.length > 0 && end >= candles.length;
  const replayStart = candles.length ? Math.max(24, candles.length - REVEAL_RESERVE) : 0;
  const reference = candles[replayStart - 1]?.close ?? null;
  const last = candles[end - 1] ?? null;
  const movement = reference && last && end > replayStart ? ((last.close / reference) - 1) * 100 : null;
  const lastDate = last?.completedAt
    ? new Date(last.completedAt).toLocaleString(ru ? "ru-RU" : "en-GB", {
        timeZone: "UTC", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
      }) + " UTC"
    : "—";
  const selectAsset = (next: HeroAsset) => {
    if (next === symbol) return;
    setHolding(false);
    setView("WAIT");
    setZoom(1);
    setSymbol(next);
  };
  const step = () => setShown(n => Math.min(n + 1, candles.length));
  const beginHold = () => { if (complete || candles.length === 0) return; holdAdvancedRef.current = false; setHolding(true); };
  const releaseHold = () => setHolding(false);
  const clickStep = () => { if (!complete && !holdAdvancedRef.current) step(); holdAdvancedRef.current = false; };
  const reset = () => {
    setHolding(false);
    setShown(replayStart);
  };

  useEffect(() => {
    if (!holding || complete || candles.length === 0) return;
    const interval = window.setInterval(() => {
      holdAdvancedRef.current = true;
      setShown(n => Math.min(n + 1, candles.length));
    }, 170);
    const stop = () => setHolding(false);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
    window.addEventListener("blur", stop);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      window.removeEventListener("blur", stop);
    };
  }, [holding, complete, candles.length]);

  const status = market.status === "LOADING"
    ? (ru ? "ЗАГРУЗКА НАБЛЮДЕНИЙ" : "LOADING OBSERVATIONS")
    : market.status === "OBSERVED"
      ? (ru ? "ЗАКРЫТЫЕ СВЕЧИ" : "OBSERVED CLOSED CANDLES")
      : (ru ? "ИСТОЧНИК НЕДОСТУПЕН" : "SOURCE UNAVAILABLE");
  const instruction = complete
    ? (ru ? "Конец доступного исторического ряда" : "End of available historical sequence")
    : (ru ? "Удерживайте, чтобы раскрывать следующие свечи" : "Press and hold to reveal the next candles");
  const result = movement === null ? "—" : (movement >= 0 ? "+" : "") + movement.toFixed(2) + "%";
  const hypothesisNote = view === "WAIT"
    ? (ru ? "Наблюдение без позиции" : "Observation without a position")
    : movement === null
      ? (ru ? "Раскройте следующие свечи" : "Reveal the next candles")
      : (view === "LONG" ? movement >= 0 : movement <= 0)
        ? (ru ? "Направление совпало с движением" : "Direction aligned with the observed move")
        : (ru ? "Направление против движения" : "Direction opposed the observed move");

  return <section className="veto-hero-experience" aria-label={ru ? "Интерактивный график исторических наблюдений VETO" : "VETO interactive historical market replay"}>
    <div className="veto-hero-experience__toolbar">
      <div className="veto-hero-experience__identity">
        <span className="veto-hero-experience__accent" aria-hidden="true"/>
        <b>VETO <span>/ MARKET REPLAY</span></b>
        <small>{ru ? "Интерактивное исследование рынка" : "Interactive market observation"}</small>
      </div>
      <div className="veto-hero-experience__status"><span aria-hidden="true"/>{status}</div>
    </div>
    <div className="veto-hero-experience__assets" role="group" aria-label={ru ? "Выбор актива для воспроизведения" : "Choose replay asset"}>
      {ASSETS.map(asset => <button type="button" key={asset} aria-pressed={symbol === asset}
        className={symbol === asset ? "is-active" : ""} onClick={() => selectAsset(asset)}>{asset}</button>)}
      <Link to="/markets">{ru ? "ВСЕ РЫНКИ" : "ALL MARKETS"} <ArrowUpRight size={13}/></Link>
    </div>
    <div ref={stageRef} className={"veto-hero-experience__stage" + (fallbackFullscreen ? " is-immersive-fallback" : "")}>
      <div className="veto-hero-experience__topline">
        <div><small>HYPERLIQUID <i>/</i> {symbol} / USD <i>/</i> 15M</small>
          <strong>{last ? currency(last.close) : "—"}</strong></div>
        <div className="veto-hero-experience__topline-right">
          <small>{ru ? "ДВИЖЕНИЕ В РЕПЛЕЕ" : "REPLAY PRICE MOVE"}</small>
          <strong data-direction={movement !== null && movement < 0 ? "down" : "neutral"}>{result}</strong>
        </div>
      </div>
      {candles.length ? <button type="button" className="veto-hero-experience__chart-surface"
        aria-disabled={complete}
        aria-label={ru ? "График " + symbol + ". Нажмите и удерживайте для воспроизведения следующих свечей; короткое нажатие раскрывает одну свечу."
          : symbol + " chart. Press and hold to reveal closed candles; tap once to reveal one candle."}
        onPointerDown={event => { if (event.button === 0 || event.pointerType === "touch") beginHold(); }}
        onPointerUp={releaseHold} onPointerCancel={releaseHold}
        onPointerLeave={releaseHold} onBlur={releaseHold}
        onWheel={event => {
          // Avoid hijacking normal page scrolling; wheel zoom is opt-in in fullscreen.
          if (!isImmersive) return;
          // A fullscreen stage has no page scroll. Do not invoke preventDefault on React's passive wheel listener.
          setZoom(current => Math.min(2, Math.max(.75, current + (event.deltaY < 0 ? .1 : -.1))));
        }}
        onClick={clickStep}>
        <VetoHeroCanvasTheatre key={symbol} candles={candles} shown={end} compact={compact} zoom={zoom} active={holding} />

      </button> : <div className="veto-hero-experience__empty" role="status">
        <span className="veto-hero-experience__empty-mark">V.</span>
        <strong>{market.status === "LOADING" ? (ru ? "Подключаем наблюдаемые свечи" : "Connecting to observed candles")
          : (ru ? "Нет проверенного непрерывного ряда" : "Verified contiguous history is unavailable")}</strong>
        <p>{ru ? "Исторические цены не подменяются искусственным графиком." : "Historical prices are never replaced with synthetic candles."}</p>
        {market.status === "UNAVAILABLE" && <button type="button" onClick={() => setRevision(n => n + 1)}>{ru ? "Повторить" : "Retry"}</button>}
      </div>}
      {isImmersive && candles.length > 0 && <div className="veto-hero-experience__immersive-actions"
        role="group" aria-label={ru ? "Управление воспроизведением" : "Replay controls"}>
        <button type="button" className="veto-hero-experience__immersive-hold" disabled={complete}
          onPointerDown={event => { if (event.button === 0 || event.pointerType === "touch") beginHold(); }}
          onPointerUp={releaseHold} onPointerCancel={releaseHold} onBlur={releaseHold}
          onKeyDown={event => { if (!event.repeat && (event.key === " " || event.key === "Enter")) beginHold(); }}
          onKeyUp={event => { if (event.key === " " || event.key === "Enter") releaseHold(); }}
          onClick={clickStep}
          aria-label={instruction} data-holding={holding}>
          {holding ? <Pause size={14} aria-hidden="true"/> : <Play size={14} aria-hidden="true"/>}
          {holding ? (ru ? "ИСТОРИЯ..." : "REVEALING...") : complete
            ? (ru ? "ЗАВЕРШЕНО" : "COMPLETE") : (ru ? "УДЕРЖИВАЙТЕ" : "HOLD TO REVEAL")}
        </button>
        <button type="button" onClick={reset} className="veto-hero-experience__immersive-reset"
          aria-label={ru ? "Вернуться к началу реплея" : "Restart replay"}>
          <RotateCcw size={15} aria-hidden="true"/>
        </button>
      </div>}
      {candles.length > 0 && <div className="veto-hero-experience__camera" role="group"
        aria-label={ru ? "Масштаб графика" : "Chart zoom"}>
        <button type="button" disabled={zoom <= .75} onClick={() => setZoom(current => Math.max(.75, current - .25))}
          aria-label={ru ? "Уменьшить масштаб" : "Zoom out"}>−</button>
        <span aria-live="polite">{Math.round(zoom * 100)}%</span>
        <button type="button" disabled={zoom >= 2} onClick={() => setZoom(current => Math.min(2, current + .25))}
          aria-label={ru ? "Увеличить масштаб" : "Zoom in"}>+</button>
        <span className="veto-hero-experience__camera-divider" aria-hidden="true"/>
        <button type="button" onClick={toggleFullscreen} aria-label={isImmersive
          ? (ru ? "Выйти из полноэкранного режима" : "Exit fullscreen")
          : (ru ? "Полноэкранный график" : "Fullscreen chart")}
          title={isImmersive ? (ru ? "Свернуть" : "Exit fullscreen") : (ru ? "Развернуть" : "Fullscreen")}>
          {isImmersive ? <Minimize2 size={15}/> : <Maximize2 size={15}/>}
        </button>
      </div>}
      <div className="veto-hero-experience__stage-bottom">
        <div className="veto-hero-experience__legend"><span><i/>{ru ? "Рост" : "Up"}</span>
          <span><i/>{ru ? "Снижение" : "Down"}</span><span>MA 20</span></div>
        <span>{lastDate}</span>
      </div>
    </div>
    <div className="veto-hero-experience__interaction">
      <div className="veto-hero-experience__scenario">
        <span>{ru ? "ВАША ГИПОТЕЗА" : "YOUR HYPOTHESIS"} <small>{ru ? "/ только наблюдение" : "/ observation only"}</small></span>
        <div role="group" aria-label={ru ? "Выберите гипотезу" : "Choose a hypothesis"}>
          {(["LONG", "WAIT", "SHORT"] as View[]).map(choice => <button key={choice}
            type="button" aria-pressed={view === choice} onClick={() => setView(choice)}>{choice}</button>)}
        </div>
        <small className="veto-hero-experience__hypothesis-note">{hypothesisNote}</small>
      </div>
      <div className="veto-hero-experience__advance">
        <button className="veto-hero-experience__hold" type="button" data-holding={holding} disabled={candles.length === 0 || complete}
          aria-label={instruction}
          onPointerDown={event => { if (event.button === 0 || event.pointerType === "touch") beginHold(); }}
          onPointerUp={releaseHold} onPointerCancel={releaseHold}
          onKeyDown={event => { if (!event.repeat && (event.key === " " || event.key === "Enter")) beginHold(); }}
          onKeyUp={event => { if (event.key === " " || event.key === "Enter") releaseHold(); }}
          onBlur={releaseHold} onClick={clickStep}>
          {holding ? <Pause size={15} aria-hidden="true"/> : <Play size={15} aria-hidden="true"/>}
          <span>{complete ? (ru ? "СЕРИЯ ЗАВЕРШЕНА" : "REPLAY COMPLETE") : holding
            ? (ru ? "РАСКРЫВАЕМ РЫНОК" : "REVEALING MARKET")
            : (ru ? "УДЕРЖИВАЙТЕ" : "PRESS & HOLD")}</span>
        </button>
        <button type="button" className="veto-hero-experience__reset" disabled={candles.length === 0}
          onClick={reset} aria-label={ru ? "С начала реплея" : "Restart replay"} title={ru ? "Сначала" : "Restart"}>
          <RotateCcw size={16}/>
        </button>
      </div>
    </div>
    <div className="veto-hero-experience__foot">
      <p><ShieldCheck size={15} aria-hidden="true"/>{ru
        ? "Наблюдение по закрытым биржевым свечам. LONG / SHORT / WAIT — ваш выбор в исследовании, не сигнал VETO и не торговый ордер."
        : "Replay uses closed exchange candles. LONG / SHORT / WAIT is your exploration, not a VETO signal or trade order."}</p>
      <Link to="/live">{ru ? "Открыть реальные решения VETO" : "Explore VETO decisions"} <ArrowRight size={15}/></Link>
    </div>
  </section>;
}
