import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, ArrowUpRight, Pause, RotateCcw, ShieldCheck } from "lucide-react";
import { fetchCandles } from "@/data/market/market-intelligence";
import { observedClosedCandles, type PublicCandleObservation } from "@/domain/observed-closed-candles";
import { useI18n } from "@/lib/i18n";
import "./veto-hero-market-experience.css";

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
const VIEW_WIDTH = 1000;
const VIEW_HEIGHT = 440;
const WINDOW_SIZE = 62;
const REVEAL_RESERVE = 26;
const MIN_CANDLES = 36;

const currency = (price: number) =>
  new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: price < 1 ? 5 : 2,
  }).format(price);

function drawPath(values: Array<{ x: number; y: number }>) {
  return values.map((point, index) =>
    (index === 0 ? "M" : "L") + point.x.toFixed(1) + " " + point.y.toFixed(1),
  ).join(" ");
}

function sma(candles: readonly PublicCandleObservation[], index: number, period: number) {
  if (index + 1 < period) return null;
  let total = 0;
  for (let i = index - period + 1; i <= index; i++) total += candles[i]!.close;
  return total / period;
}

export function VetoHeroMarketExperience() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const [symbol, setSymbol] = useState<HeroAsset>("BTC");
  const [view, setView] = useState<View>("WAIT");
  const [revision, setRevision] = useState(0);
  const [holding, setHolding] = useState(false);
  const [shown, setShown] = useState(0);
  const [compact, setCompact] = useState(false);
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
  const windowSize = compact ? 30 : WINDOW_SIZE;
  const chartWidth = compact ? 510 : VIEW_WIDTH;
  // Leave enough room for the longest visible price-scale labels on narrow screens.
  const plotEnd = compact ? 398 : 860;
  const start = Math.max(0, end - windowSize);
  const visible = candles.slice(start, end);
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
    setSymbol(next);
  };
  const step = () => setShown(n => Math.min(n + 1, candles.length));
  const reset = () => {
    setHolding(false);
    setShown(replayStart);
  };

  useEffect(() => {
    if (!holding || complete || candles.length === 0) return;
    const interval = window.setInterval(() => {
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

  const geometry = useMemo(() => {
    if (visible.length === 0) return null;
    const rawMin = Math.min(...visible.map(c => c.low));
    const rawMax = Math.max(...visible.map(c => c.high));
    const range = Math.max(rawMax - rawMin, rawMax * 0.001);
    const min = rawMin - range * 0.15;
    const max = rawMax + range * 0.15;
    const y = (price: number) => 36 + (max - price) / (max - min) * 299;
    const pitch = (plotEnd - 35) / windowSize;
    const bodyWidth = Math.max(5, pitch * 0.58);
    const bars = visible.map((c, index) => {
      const x = 30 + (windowSize - visible.length + index) * pitch;
      return {
        x, wickTop: y(c.high), wickBottom: y(c.low),
        bodyTop: y(Math.max(c.open, c.close)),
        bodyHeight: Math.max(1.8, Math.abs(y(c.open) - y(c.close))),
        up: c.close >= c.open,
        volume: c.volume,
      };
    });
    const average = visible.flatMap((_, index) => {
      const avg = sma(candles, start + index, 20);
      return avg === null ? [] : [{ x: bars[index]!.x, y: y(avg) }];
    });
    return {
      bars, bodyWidth, average: drawPath(average),
      lines: Array.from({ length: 5 }, (_, index) => ({
        y: 36 + index * 74.75, price: max - index / 4 * (max - min),
      })),
      maxVolume: Math.max(...visible.map(c => c.volume), 1),
      markerY: last ? y(last.close) : 0,
      markerX: bars.at(-1)?.x ?? 0,
    };
  }, [visible, candles, start, last, plotEnd, windowSize]);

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
    <div className="veto-hero-experience__stage">
      <div className="veto-hero-experience__topline">
        <div><small>HYPERLIQUID <i>/</i> {symbol} / USD <i>/</i> 15M</small>
          <strong>{last ? currency(last.close) : "—"}</strong></div>
        <div className="veto-hero-experience__topline-right">
          <small>{ru ? "ДВИЖЕНИЕ В РЕПЛЕЕ" : "REPLAY PRICE MOVE"}</small>
          <strong data-direction={movement !== null && movement < 0 ? "down" : "neutral"}>{result}</strong>
        </div>
      </div>
      {geometry ? <button type="button" className="veto-hero-experience__chart-surface"
        disabled={complete}
        aria-label={ru ? "График " + symbol + ". Нажмите и удерживайте для воспроизведения следующих свечей; короткое нажатие раскрывает одну свечу."
          : symbol + " chart. Press and hold to reveal closed candles; tap once to reveal one candle."}
        onPointerDown={event => { if (event.button === 0 || event.pointerType === "touch") setHolding(true); }}
        onPointerUp={() => setHolding(false)} onPointerCancel={() => setHolding(false)}
        onPointerLeave={() => setHolding(false)} onBlur={() => setHolding(false)}
        onClick={step}>
        <svg className="veto-hero-experience__chart" viewBox={"0 0 " + chartWidth + " " + VIEW_HEIGHT}
          aria-hidden="true" focusable="false" preserveAspectRatio="none">
        <defs>
          <linearGradient id="veto-hero-stage-shade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#681A2B" stopOpacity=".12"/>
            <stop offset="1" stopColor="#681A2B" stopOpacity="0"/>
          </linearGradient>
        </defs>
        <rect x="0" y="0" width={chartWidth} height={VIEW_HEIGHT} fill="url(#veto-hero-stage-shade)"/>
        {geometry.lines.map((line, index) => <g key={index}>
          <line x1="0" y1={line.y} x2={plotEnd} y2={line.y} stroke="#FFFFFF" strokeOpacity=".075" strokeDasharray="3 7"/>
          <text x={plotEnd + 12} y={line.y + 4} fill="#A8AAB0" fontSize={compact ? 15 : 12} fontFamily="monospace">{currency(line.price)}</text>
        </g>)}
        {geometry.bars.map((bar, index) => <g key={visible[index]!.at}>
          <line x1={bar.x} y1={bar.wickTop} x2={bar.x} y2={bar.wickBottom}
            stroke={bar.up ? "#F5F5F6" : "#AF3F50"} strokeWidth="1.4" vectorEffect="non-scaling-stroke"/>
          <rect x={bar.x - geometry.bodyWidth / 2} y={bar.bodyTop} width={geometry.bodyWidth}
            height={bar.bodyHeight} fill={bar.up ? "#F5F5F6" : "#AF3F50"} rx=".5"/>
          <rect x={bar.x - geometry.bodyWidth / 2} y={420 - bar.volume / geometry.maxVolume * 57}
            width={geometry.bodyWidth} height={bar.volume / geometry.maxVolume * 57}
            fill={bar.up ? "#F5F5F6" : "#8A2D3E"} fillOpacity=".23"/>
        </g>)}
        {geometry.average && <path d={geometry.average} stroke="#A5A8B0" strokeWidth="1.75"
          fill="none" opacity=".72" vectorEffect="non-scaling-stroke" strokeLinejoin="round"/>}
        <line x1="0" x2={plotEnd} y1={geometry.markerY} y2={geometry.markerY}
          stroke="#F5F5F6" strokeOpacity=".28" strokeDasharray="5 7"/>
        <circle cx={geometry.markerX} cy={geometry.markerY} r="4.4" fill="#F5F5F6" stroke="#0A0A0C" strokeWidth="2"/>
        <text x="26" y="429" fontSize="10" letterSpacing="2" fill="#85878D">VETO / OBSERVED MARKET HISTORY</text>
        </svg>
      </button> : <div className="veto-hero-experience__empty" role="status">
        <span className="veto-hero-experience__empty-mark">V.</span>
        <strong>{market.status === "LOADING" ? (ru ? "Подключаем наблюдаемые свечи" : "Connecting to observed candles")
          : (ru ? "Нет проверенного непрерывного ряда" : "Verified contiguous history is unavailable")}</strong>
        <p>{ru ? "Исторические цены не подменяются искусственным графиком." : "Historical prices are never replaced with synthetic candles."}</p>
        {market.status === "UNAVAILABLE" && <button type="button" onClick={() => setRevision(n => n + 1)}>{ru ? "Повторить" : "Retry"}</button>}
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
        <button className="veto-hero-experience__hold" type="button" disabled={candles.length === 0 || complete}
          aria-label={instruction}
          onPointerDown={event => { if (event.button === 0 || event.pointerType === "touch") setHolding(true); }}
          onPointerUp={() => setHolding(false)} onPointerCancel={() => setHolding(false)}
          onKeyDown={event => { if (event.key === " " || event.key === "Enter") setHolding(true); }}
          onKeyUp={event => { if (event.key === " " || event.key === "Enter") setHolding(false); }}
          onBlur={() => setHolding(false)} onClick={() => step()}>
          <Pause size={15} aria-hidden="true"/>{instruction}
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
