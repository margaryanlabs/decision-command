import { memo, useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Clock3, RadioTower, ShieldAlert } from "lucide-react";
import { fetchCandles } from "@/data/market/market-intelligence";
import { observedClosedCandles, PUBLIC_CANDLE_INTERVAL_MS, type PublicCandleObservation } from "@/domain/observed-closed-candles";
import { useI18n } from "@/lib/i18n";
import { AssetMark } from "@/components/shared/asset-identity";

const FIFTEEN_MINUTES = PUBLIC_CANDLE_INTERVAL_MS;
type WindowHours = 4 | 12 | 24;
type SourceState = "LOADING" | "OBSERVED" | "UNAVAILABLE";
type Observation = PublicCandleObservation;

function timeLabel(value: number, ru: boolean) {
  return new Date(value).toLocaleTimeString(ru ? "ru-RU" : "en-GB", {
    timeZone: "UTC", hour: "2-digit", minute: "2-digit", hour12: false,
  }) + " UTC";
}
function dollars(value: number, ru: boolean) {
  return new Intl.NumberFormat(ru ? "ru-RU" : "en-US", {
    style: "currency", currency: "USD", maximumFractionDigits: value >= 1000 ? 0 : 2,
  }).format(value);
}

function CommandMarketTraceView({ symbol }: { symbol: string }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const [windowHours, setWindowHours] = useState<WindowHours>(12);
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  const [chartMode, setChartMode] = useState<"candles" | "line">("candles");
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const [source, setSource] = useState<{ symbol: string; points: Observation[]; state: SourceState }>({
    symbol, points: [], state: "LOADING",
  });
  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      try {
        const rows = await fetchCandles(symbol, "15m", 98);
        const points = observedClosedCandles(rows, Date.now());
        if (!cancelled) setSource({
          symbol, points, state: points.length >= 8 ? "OBSERVED" : "UNAVAILABLE",
        });
      } catch {
        if (!cancelled) setSource({ symbol, points: [], state: "UNAVAILABLE" });
      }
    };
    setHoverIndex(null);
    setSource({ symbol, points: [], state: "LOADING" });
    void refresh();
    const timer = window.setInterval(() => void refresh(), 120_000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [symbol]);

  const points = source.symbol === symbol ? source.points.slice(-windowHours * 4) : [];
  const ready = points.length >= 8;
  const low = ready ? Math.min(...points.map((row) => row.low)) : null;
  const high = ready ? Math.max(...points.map((row) => row.high)) : null;
  const last = ready ? (points[points.length - 1] ?? null) : null;
  const first = ready ? (points[0] ?? null) : null;
  const rising = Boolean(first && last && last.close >= first.close);
  const observedChangePct = first && last && first.close > 0 ? ((last.close / first.close) - 1) * 100 : null;
  const selectedIndex = Math.max(0, Math.min(points.length - 1, hoverIndex ?? points.length - 1));
  const selected = ready ? (points[selectedIndex] ?? null) : null;
  // The cursor marks the selected candle, not the overall window trend.
  const selectedRising = selected !== null && selected.close >= selected.open;
  const selectedX = points.length > 1 ? 13 + selectedIndex * (794 / (points.length - 1)) : 13;
  const selectedY = selected && low !== null && high !== null
    ? (high > low ? 206 - ((selected.close - low) / (high - low)) * 170 : 121) : 121;
  const lastCloseAgeMinutes = last && last.completedAt <= clock
    ? Math.floor((clock - last.completedAt) / 60_000)
    : null;
  const fresh = source.symbol === symbol && last !== null
    && last.completedAt <= clock && clock - last.completedAt <= 32 * 60_000;
  const path = useMemo(() => {
    if (!ready || low === null || high === null) return "";
    const span = high - low;
    return points.map((point, index) => {
      const x = 13 + index * (794 / (points.length - 1));
      const y = span > 0 ? 206 - ((point.close - low) / span) * 170 : 121;
      return (index ? "L" : "M") + x.toFixed(2) + " " + y.toFixed(2);
    }).join(" ");
  }, [points, ready, low, high]);

  const maxVolume = ready ? Math.max(0,...points.map((row) => row.volume)) : 0;
  const xyFor = (price: number) => high !== null && low !== null && high > low
    ? 206 - (price - low) / (high - low) * 170 : 121;
  const xFor = (index: number) => 13 + index * (794 / Math.max(1, points.length - 1));
  const candleWidth = Math.min(10, Math.max(2.2, 794 / Math.max(1, points.length) * .68));
  return <section className="veto-home-trace" aria-label={ru ? "Подтверждённая история рыночной цены" : "Observed market price history"}>
    <div className="veto-home-trace__head">
      <div>
        <div className="veto-home-trace__eyebrow"><AssetMark symbol={symbol} size={28}/><RadioTower aria-hidden="true" size={14}/> MARKET CONTEXT / {symbol}</div>
        <h2>{ru ? "Движение цены — контекст, не сигнал." : "Price action is context, not a signal."}</h2>
        <p>{ru ? "Закрытые 15-минутные свечи публичного рынка Hyperliquid. Не прогноз, не исполнение и не решение VETO."
          : "Verified closed 15-minute public Hyperliquid candles. Not a forecast, execution or VETO decision."}</p>
      </div>
      <div className="veto-home-trace__controls">
        <div className="veto-home-trace__intervals" role="group" aria-label={ru ? "Период графика" : "Chart history window"}>
          {([4, 12, 24] as const).map((hours) =>
            <button key={hours} type="button" aria-pressed={windowHours === hours} onClick={() => {setWindowHours(hours);setHoverIndex(null);}}>{hours}H</button>)}
        </div>
        <div className="veto-home-trace__modes" role="group" aria-label={ru ? "Вид графика" : "Chart type"}>
          {(["candles","line"] as const).map((mode) => <button key={mode} type="button" aria-pressed={chartMode === mode} onClick={() => setChartMode(mode)}>
            {mode === "candles" ? (ru ? "Свечи" : "Candles") : (ru ? "Линия" : "Line")}
          </button>)}
        </div>
      </div>
    </div>
    <div className="veto-home-trace__status">
      <span data-status={fresh && ready ? "recent" : "historic"}>{ready && fresh ? (ru ? "СВЕЖАЯ ИСТОРИЯ" : "RECENT HISTORY") : source.state === "LOADING" || source.symbol !== symbol
        ? (ru ? "ЗАГРУЖАЕМ" : "LOADING") : ready ? (ru ? "ИСТОРИЧЕСКАЯ ЗАПИСЬ" : "HISTORICAL OBSERVATION") : (ru ? "НЕТ РЯДА" : "NO SERIES")}</span>
      <span className="veto-home-trace__coverage" data-complete={ready && points.length >= windowHours * 4}>{ready ? (ru ? "Свечей: " : "Closed bars: ") + points.length + " / " + windowHours * 4 : "—"}</span>
      <span><Clock3 size={12} />{source.symbol === symbol && last && ready ? timeLabel(last.completedAt, ru) : "—"}
        {ready && lastCloseAgeMinutes !== null ? (
          <small className="veto-home-trace__age">
            {ru ? `закрыто ${lastCloseAgeMinutes} мин назад` : `closed ${lastCloseAgeMinutes}m ago`}
          </small>
        ) : null}
      </span>
    </div>
    {ready && path && first && last && low !== null && high !== null
      ? <div className="veto-home-trace__range" aria-label={ru ? "Измерения выбранного периода" : "Observed window measurements"}>
          <span><small>{ru ? "МАКСИМУМ" : "OBSERVED HIGH"}</small><strong>{dollars(high, ru)}</strong></span>
          <span><small>{ru ? "МИНИМУМ" : "OBSERVED LOW"}</small><strong>{dollars(low, ru)}</strong></span>
          <span><small>{ru ? "ИЗМЕНЕНИЕ ЗАКРЫТИЯ" : "CLOSE-TO-CLOSE"}</small>
            <strong data-sign={rising ? "up" : "down"}>{observedChangePct === null ? "—" : (observedChangePct >= 0 ? "+" : "") + observedChangePct.toFixed(2) + "%"}</strong>
          </span>
        </div>
      : null}
    {ready && path && first && last && low !== null && high !== null
      ? <div className="veto-home-trace__plot" role="group" tabIndex={0}
        aria-label={(ru ? "Цена " : "Price ") + symbol + (ru ? ". Стрелки влево/вправо показывают фактическую цену свечи. Записей: " : ". Use arrow keys to inspect actual candle closes. Records: ") + points.length}
        onPointerMove={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect();
          if (bounds.width <= 0) return;
          // SVG coordinates span 0..820 while data occupies only 13..807.
          // Match the cursor to the plotted OHLC candle, including at edges.
          const viewportX = (event.clientX - bounds.left) / bounds.width * 820;
          const normalizedX = Math.max(0, Math.min(1, (viewportX - 13) / 794));
          setHoverIndex(Math.round(normalizedX * (points.length - 1)));
        }}
        onPointerLeave={() => setHoverIndex(null)}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft" || event.key === "ArrowRight" || event.key === "Home" || event.key === "End") {
            event.preventDefault();
            setHoverIndex((index) => event.key === "Home" ? 0 : event.key === "End" ? points.length - 1
              : Math.max(0, Math.min(points.length - 1, (index ?? points.length - 1) + (event.key === "ArrowLeft" ? -1 : 1))));
          }
        }}>
        <div className="veto-home-trace__grid" aria-hidden="true"/>
        <svg viewBox="0 0 820 236" preserveAspectRatio="none" aria-hidden="true">
          {[36,121,206].map((y) => <line key={y} x1="13" x2="807" y1={y} y2={y} stroke="rgba(255,255,255,.085)" strokeDasharray="3 9" />)}
          {chartMode === "line"
            ? <path d={path} fill="none" stroke={rising ? "#93d5b3" : "#f1a39b"} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            : points.map((candle, index) => {
                const x = xFor(index);
                const openY = xyFor(candle.open);
                const closeY = xyFor(candle.close);
                const rise = candle.close >= candle.open;
                const stroke = rise ? "#8bc6a7" : "#e79a91";
                return <g key={candle.at}>
                  <line x1={x} y1={xyFor(candle.high)} x2={x} y2={xyFor(candle.low)} stroke={stroke} strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
                  <rect x={x - candleWidth / 2} y={Math.min(openY,closeY)} width={candleWidth}
                    height={Math.max(1,Math.abs(openY-closeY))} fill={stroke} opacity={rise ? .96 : .86} rx=".75" />
                </g>;
              })}

          <line x1={selectedX} x2={selectedX} y1="13" y2="220" stroke="#ee9f8b" strokeOpacity={hoverIndex === null ? 0 : .65} strokeDasharray="4 6"/>
          <circle cx={selectedX} cy={selectedY} r="5.5" fill={selectedRising ? "#93d5b3" : "#f1a39b"} />
        </svg>
        <div className="veto-home-trace__volume" aria-label={ru ? "Объёмы фактических закрытых свечей" : "Observed closed-candle volume"}>
          <span>{ru ? "ОБЪЁМ / " + symbol + " · ЗАКРЫТЫЕ СВЕЧИ" : "VOLUME / " + symbol + " · CLOSED CANDLES"}</span>
          <svg viewBox="0 0 820 39" preserveAspectRatio="none" aria-hidden="true">
            {points.map((candle,index) => <rect key={candle.at}
              x={xFor(index) - candleWidth / 2} y={maxVolume > 0 ? 39 - candle.volume / maxVolume * 32 : 39}
              width={candleWidth} height={maxVolume > 0 ? candle.volume / maxVolume * 32 : 0}
              fill={candle.close >= candle.open ? "#7fb9a0" : "#d88e83"} opacity=".53" />)}
          </svg>
        </div>
        {hoverIndex !== null && selected ? <div className="veto-home-trace__tooltip" style={{left: Math.max(15, Math.min(85, selectedX / 820 * 100)) + "%"}} aria-live="polite">
          <span>{timeLabel(selected.completedAt, ru)}</span><strong>{dollars(selected.close, ru)}</strong><small>{dollars(selected.open, ru)} O · {dollars(selected.high, ru)} H · {dollars(selected.low, ru)} L</small><small>VOL {new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:2}).format(selected.volume)} {symbol}</small>
        </div> : null}
        <div className="veto-home-trace__legend"><span>{dollars(first.close, ru)}</span><strong>{dollars(last.close, ru)}</strong></div>
      </div>
      : <div className="veto-home-trace__empty" role="status"><ShieldAlert aria-hidden="true" size={23}/>
        <strong>{source.state === "LOADING" || source.symbol !== symbol
          ? (ru ? "Проверяем закрытые биржевые свечи" : "Checking closed exchange candles")
          : (ru ? "Нет непрерывного подтверждённого ряда" : "No contiguous verified candle history")}</strong>
        <p>{ru ? "Никаких искусственных точек или нулевых котировок. Рыночная история восстановится при доступности источника."
          : "No artificial points or zero-valued quotes. History appears only with valid source records."}</p>
      </div>}
    <div className="veto-home-trace__foot">
      <span>{ru ? "Неполные и разорванные интервалы исключаются" : "Incomplete and disconnected intervals excluded"}</span>
      <Link to="/markets">{ru ? "Расширенная аналитика" : "Advanced markets"}<ArrowUpRight aria-hidden="true" size={15}/></Link>
    </div>
  </section>;
}

/** Shared asset ticker changes frequently; market chart repaints only on source/window/clock updates. */
export const CommandMarketTrace = memo(CommandMarketTraceView);
