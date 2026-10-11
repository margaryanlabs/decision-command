import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Clock3, RadioTower, ShieldAlert } from "lucide-react";
import { fetchCandles, type Candle } from "@/data/market/market-intelligence";
import { useI18n } from "@/lib/i18n";

const FIFTEEN_MINUTES = 15 * 60_000;
type WindowHours = 4 | 12 | 24;
type SourceState = "LOADING" | "OBSERVED" | "UNAVAILABLE";
type Observation = { at: number; close: number; completedAt: number };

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

/** Only real, chronological CLOSED exchange candles. Disconnected records are not joined. */
export function observedClosedCandles(rows: Candle[], now: number): Observation[] {
  const verified = rows.filter((row) =>
    Number.isFinite(row.openTime) && Number.isFinite(row.closeTime)
    && row.closeTime > row.openTime && row.closeTime <= now
    && row.closeTime >= now - 25 * 60 * 60_000
    && Number.isFinite(row.close) && row.close > 0
    && Number.isFinite(row.low) && Number.isFinite(row.high)
    && row.low > 0 && row.low <= row.close && row.close <= row.high,
  ).sort((a, b) => a.openTime - b.openTime);
  const tail: Observation[] = [];
  for (const row of verified) {
    if (tail.length > 0 && row.openTime - tail[tail.length - 1]!.at !== FIFTEEN_MINUTES) {
      tail.length = 0;
    }
    tail.push({ at: row.openTime, close: row.close, completedAt: row.closeTime });
  }
  return tail.slice(-96);
}

export function CommandMarketTrace({ symbol }: { symbol: string }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const [windowHours, setWindowHours] = useState<WindowHours>(12);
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
  const low = ready ? Math.min(...points.map((row) => row.close)) : null;
  const high = ready ? Math.max(...points.map((row) => row.close)) : null;
  const last = ready ? (points[points.length - 1] ?? null) : null;
  const first = ready ? (points[0] ?? null) : null;
  const rising = Boolean(first && last && last.close >= first.close);
  const selectedIndex = Math.max(0, Math.min(points.length - 1, hoverIndex ?? points.length - 1));
  const selected = ready ? (points[selectedIndex] ?? null) : null;
  const selectedX = points.length > 1 ? 13 + selectedIndex * (794 / (points.length - 1)) : 13;
  const selectedY = selected && low !== null && high !== null
    ? (high > low ? 206 - ((selected.close - low) / (high - low)) * 170 : 121) : 121;
  const fresh = source.symbol === symbol && last !== null && last.completedAt <= Date.now()
    && Date.now() - last.completedAt <= 32 * 60_000;
  const path = useMemo(() => {
    if (!ready || low === null || high === null) return "";
    const span = high - low;
    return points.map((point, index) => {
      const x = 13 + index * (794 / (points.length - 1));
      const y = span > 0 ? 206 - ((point.close - low) / span) * 170 : 121;
      return (index ? "L" : "M") + x.toFixed(2) + " " + y.toFixed(2);
    }).join(" ");
  }, [points, ready, low, high]);

  return <section className="veto-home-trace" aria-label={ru ? "Подтверждённая история рыночной цены" : "Observed market price history"}>
    <div className="veto-home-trace__head">
      <div>
        <div className="veto-home-trace__eyebrow"><RadioTower aria-hidden="true" size={14}/> MARKET CONTEXT / {symbol}</div>
        <h2>{ru ? "Движение цены — контекст, не сигнал." : "Price action is context, not a signal."}</h2>
        <p>{ru ? "Закрытые 15-минутные свечи публичного рынка Hyperliquid. Не прогноз, не исполнение и не решение VETO."
          : "Verified closed 15-minute public Hyperliquid candles. Not a forecast, execution or VETO decision."}</p>
      </div>
      <div className="veto-home-trace__intervals" role="group" aria-label={ru ? "Период графика" : "Chart history window"}>
        {([4, 12, 24] as const).map((hours) =>
          <button key={hours} type="button" aria-pressed={windowHours === hours} onClick={() => setWindowHours(hours)}>{hours}H</button>)}
      </div>
    </div>
    <div className="veto-home-trace__status">
      <span data-status={fresh && ready ? "recent" : "historic"}>{ready && fresh ? (ru ? "СВЕЖАЯ ИСТОРИЯ" : "RECENT HISTORY") : source.state === "LOADING" || source.symbol !== symbol
        ? (ru ? "ЗАГРУЖАЕМ" : "LOADING") : ready ? (ru ? "ИСТОРИЧЕСКАЯ ЗАПИСЬ" : "HISTORICAL OBSERVATION") : (ru ? "НЕТ РЯДА" : "NO SERIES")}</span>
      <span><Clock3 size={12} />{source.symbol === symbol && last && ready ? timeLabel(last.completedAt, ru) : "—"}</span>
    </div>
    {ready && path && first && last && low !== null && high !== null
      ? <div className="veto-home-trace__plot" role="group" tabIndex={0}
        aria-label={(ru ? "Цена " : "Price ") + symbol + (ru ? ". Стрелки влево/вправо показывают фактическую цену свечи. Записей: " : ". Use arrow keys to inspect actual candle closes. Records: ") + points.length}
        onPointerMove={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect();
          if (bounds.width <= 0) return;
          setHoverIndex(Math.max(0, Math.min(points.length - 1,
            Math.round((event.clientX - bounds.left) / bounds.width * (points.length - 1)))));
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
          <path d={path} fill="none" stroke={rising ? "#93d5b3" : "#f1a39b"} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          <line x1={selectedX} x2={selectedX} y1="13" y2="220" stroke="#ee9f8b" strokeOpacity={hoverIndex === null ? 0 : .65} strokeDasharray="4 6"/>
          <circle cx={selectedX} cy={selectedY} r="5.5" fill={rising ? "#93d5b3" : "#f1a39b"} />
        </svg>
        {hoverIndex !== null && selected ? <div className="veto-home-trace__tooltip" style={{left: Math.max(15, Math.min(85, selectedX / 820 * 100)) + "%"}} aria-live="polite">
          <span>{timeLabel(selected.at + FIFTEEN_MINUTES, ru)}</span><strong>{dollars(selected.close, ru)}</strong>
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
