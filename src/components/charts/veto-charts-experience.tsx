import { useEffect, useMemo, useState, type PointerEvent } from "react";
import { Link } from "@tanstack/react-router";
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, BookOpen, Check,
  ChevronDown, CircleAlert, CircleHelp, Clock3, Copy, Crosshair,
  Download, Eye, EyeOff, Focus, Layers3, LockKeyhole, Maximize2,
  Orbit, Radio, RefreshCw, ShieldCheck, Sparkles, X,
} from "lucide-react";
import { fetchCandles, type Candle } from "@/data/market/market-intelligence";
import {
  analyzeAutoChart, AUTO_CHART_INTERVALS,
  type AutoChartInterval, type AutoChartLevel, type AutoChartResult,
} from "@/domain/auto-chart-analysis";
import { useI18n } from "@/lib/i18n";
import "./veto-charts-experience.css";

const MARKETS = ["BTC", "ETH", "SOL"] as const;
type Market = (typeof MARKETS)[number];
type Layer = "levels" | "ema" | "fibonacci" | "pivots";
type MarketRequest = { key: string; pending: boolean; failed: boolean; candles: Candle[]; fetchedAt: number };
const PERIODS: AutoChartInterval[] = ["15m", "1h", "4h", "1d", "5m"];
const LAYER_IDS: Layer[] = ["levels", "ema", "fibonacci", "pivots"];
const INITIAL: MarketRequest = { key: "", pending: true, failed: false, candles: [], fetchedAt: 0 };
const formatPrice = (n: number | null | undefined) =>
  n == null || !Number.isFinite(n) ? "—" :
    new Intl.NumberFormat("en-US", { maximumFractionDigits: n < 10 ? 4 : n < 100 ? 3 : 2 }).format(n);
const formatTime = (n: number | null | undefined, ru: boolean) =>
  n == null || !Number.isFinite(n) ? "—" :
    new Date(n).toLocaleString(ru ? "ru-RU" : "en-US", {
      timeZone: "UTC", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
    }) + " UTC";
const levelKey = (v: AutoChartLevel) => v.kind + ":" + v.price;
const colors = { support: "#36dfc5", resistance: "#f3b77d" };
const safeNow = () => Date.now();

function MarketOrb() {
  return <div className="vx-orbit" aria-hidden="true">
    <div className="vx-orbit-halo" />
    <svg viewBox="0 0 220 220" role="presentation">
      <defs>
        <radialGradient id="vxOrb" cx="40%" cy="32%"><stop offset="0" stopColor="#77e7dc" stopOpacity=".65"/>
          <stop offset=".35" stopColor="#1d7e88" stopOpacity=".29"/><stop offset="1" stopColor="#0c2736" stopOpacity=".06"/></radialGradient>
        <linearGradient id="vxRing" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#5eead4" stopOpacity=".9"/><stop offset="1" stopColor="#7898ff" stopOpacity=".08"/></linearGradient>
      </defs>
      <circle cx="110" cy="110" r="67" fill="url(#vxOrb)"/>
      <circle cx="110" cy="110" r="79" fill="none" stroke="#71bbcb" opacity=".18" strokeWidth=".7"/>
      <circle cx="110" cy="110" r="94" fill="none" stroke="#d5f5ff" opacity=".1" strokeDasharray="1 8"/>
      <ellipse cx="110" cy="110" rx="98" ry="30" fill="none" stroke="url(#vxRing)" strokeWidth="1.3" transform="rotate(-26 110 110)"/>
      <ellipse cx="110" cy="110" rx="83" ry="40" fill="none" stroke="#61c7cd" strokeOpacity=".36" strokeWidth=".9" transform="rotate(54 110 110)"/>
      <ellipse cx="110" cy="110" rx="45" ry="70" fill="none" stroke="#7ee9f0" strokeOpacity=".22" strokeWidth=".7"/>
      <path d="M45 112Q110 75 176 113 M48 128Q110 157 175 128 M58 86Q110 119 164 86" fill="none" stroke="#7ae9d9" strokeOpacity=".20"/>
      <circle cx="36" cy="144" r="3.3" fill="#74f9df"/><circle cx="173" cy="71" r="2.5" fill="#c9a8ff"/>
      <circle cx="110" cy="110" r="3" fill="#dcfff5" opacity=".9"/>
    </svg>
  </div>;
}

type Geometry = {
  x: (i: number) => number;
  y: (v: number) => number;
  volumeY: (v: number) => number;
  width: number;
  emaPath: (data: Array<number | null>) => string;
  closePath: string;
  lastX: number;
  lastY: number;
  labels: number[];
};

function useGeometry(result: AutoChartResult, layers: Layer[]): Geometry | null {
  return useMemo(() => {
    const rows = result.rows;
    if (rows.length < 2) return null;
    const prices = rows.flatMap((v) => [v.low, v.high]);
    if (layers.includes("levels")) {
      prices.push(...result.supports.map((v) => v.price), ...result.resistances.map((v) => v.price));
    }
    const min = Math.min(...prices), max = Math.max(...prices);
    if (!Number.isFinite(min) || !Number.isFinite(max)) return null;
    const spread = Math.max((max - min) * 1.21, max * .004);
    const middle = (min + max) / 2;
    const lo = middle - spread / 2, hi = middle + spread / 2;
    const left = 44, width = 930, top = 40, bottom = 486;
    const x = (i: number) => left + (i + .5) * width / rows.length;
    const y = (v: number) => top + (hi - v) * (bottom - top) / (hi - lo);
    const maxVolume = Math.max(...rows.map((v) => v.volume), 1);
    const volumeY = (v: number) => 574 - (v / maxVolume) * 56;
    const emaPath = (data: Array<number | null>) =>
      data.map((v, i) => v == null ? "" : (i === 0 || data[i - 1] == null ? "M" : "L") +
        x(i).toFixed(2) + " " + y(v).toFixed(2)).join(" ");
    const closePath = rows.map((c, i) => (i === 0 ? "M" : "L") +
      x(i).toFixed(2) + " " + y(c.close).toFixed(2)).join(" ");
    return {
      x, y, volumeY, width: Math.max(2.6, Math.min(11, (width / rows.length) * .64)),
      emaPath, closePath, lastX: x(rows.length - 1),
      lastY: y(rows[rows.length - 1]!.close),
      labels: Array.from({ length: 6 }, (_, i) => hi - i * (hi - lo) / 5),
    };
  }, [result, layers]);
}

function ImmersiveChart({
  result, layers, selected, onSelect, ru, waiting,
}: {
  result: AutoChartResult;
  layers: Layer[];
  selected: AutoChartLevel | null;
  onSelect: (value: string | null) => void;
  ru: boolean;
  waiting: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const geometry = useGeometry(result, layers);
  const rows = result.rows;
  const levels = [...result.supports, ...result.resistances];
  const selectedRow = hover == null ? null : rows[hover] ?? null;
  const state = result.status;
  const sourceReady = state === "READY";

  const highlightedPivots = useMemo(() => {
    if (!selected) return [];
    const pool = selected.kind === "support" ? result.confirmedLows : result.confirmedHighs;
    const tolerance = Math.max((result.latestPrice ?? 0) * .003, (result.atr14 ?? 0) * .6);
    return pool.filter((p) => p.time >= selected.firstTime && p.time <= selected.lastTime &&
      Math.abs(p.price - selected.price) <= tolerance);
  }, [selected, result]);

  function pointerMove(event: PointerEvent<SVGSVGElement>) {
    if (!geometry || rows.length < 2) return;
    const r = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - r.left) / r.width) * 1120;
    const i = Math.floor((x - 44) / 930 * rows.length);
    setHover(x < 44 || x > 974 ? null : Math.max(0, Math.min(rows.length - 1, i)));
  }

  return <div className="vx-chart-area">
    <div className="vx-scanline" aria-hidden="true" />
    <div className="vx-chart-watermark" aria-hidden="true">V<span>∕</span> CHARTS</div>
    {!geometry && <div className="vx-no-source" role="status">
      <div className="vx-no-source-icon"><Activity size={26}/></div>
      <strong>{waiting ? (ru ? "Подключаем биржевые свечи" : "Connecting exchange candles") :
        (ru ? "Недостаточно проверенной истории" : "Insufficient verified history")}</strong>
      <span>{ru ? "Мы не подменяем отсутствующие данные нарисованными котировками." :
        "Missing market data is never replaced with invented prices."}</span>
    </div>}
    {geometry && <svg viewBox="0 0 1120 620" className="vx-chart-svg" role="img"
      aria-label={ru ? "Биржевой свечной график с кликабельными уровнями" : "Exchange candle chart with interactive levels"}
      onPointerMove={pointerMove} onPointerLeave={() => setHover(null)}>
      <defs>
        <linearGradient id="vxChartBG" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0b1628"/><stop offset=".7" stopColor="#09121f"/><stop offset="1" stopColor="#070f1b"/>
        </linearGradient>
        <linearGradient id="vxUnderCurve" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#50ebcf" stopOpacity=".09"/><stop offset="1" stopColor="#50ebcf" stopOpacity="0"/>
        </linearGradient>
        <filter id="vxGlow"><feGaussianBlur stdDeviation="4"/></filter>
        <clipPath id="vxPlotClip"><rect x="44" y="40" width="930" height="446" /></clipPath>
      </defs>
      <rect x="0" y="0" width="1120" height="620" fill="url(#vxChartBG)" />
      {geometry.labels.map((value, i) => <g key={i}>
        <line x1="44" y1={geometry.y(value)} x2="974" y2={geometry.y(value)} stroke="#93bed0" opacity=".10" strokeDasharray="3 8"/>
        <text x="991" y={geometry.y(value) + 4} fill="#79909e" fontSize="12" fontFamily="monospace">{formatPrice(value)}</text>
      </g>)}
      {Array.from({ length: 9 }, (_, i) => {
        const index = Math.min(rows.length - 1, Math.floor(i * (rows.length - 1) / 8));
        const at = geometry.x(index);
        return <g key={i}>
          <line x1={at} x2={at} y1="40" y2="576" stroke="#9bc2d2" opacity=".08" strokeWidth="1"/>
          <text x={at} y="604" fontSize="11" fill="#687f90" textAnchor="middle">
            {new Date(rows[index]!.openTime).toLocaleDateString(ru ? "ru-RU" : "en-US", { month: "short", day: "numeric", timeZone: "UTC" })}
          </text>
        </g>;
      })}
      <g clipPath="url(#vxPlotClip)">
        <path d={geometry.closePath + " L " + geometry.lastX + " 488 L " + geometry.x(0) + " 488 Z"} fill="url(#vxUnderCurve)" />
        <path d={geometry.closePath} fill="none" stroke="#44dfc4" strokeWidth="5" opacity=".12" filter="url(#vxGlow)"/>
        <path d={geometry.closePath} fill="none" stroke="#449fbd" strokeOpacity=".28" strokeWidth="1"/>
        {layers.includes("fibonacci") && result.fibonacci.map((f) => <g key={f.ratio}>
          <line x1="44" x2="974" y1={geometry.y(f.price)} y2={geometry.y(f.price)}
            stroke="#b59af5" opacity=".36" strokeWidth="1" strokeDasharray="6 8"/>
          <text x="51" y={geometry.y(f.price) - 6} fill="#bca6e8" opacity=".85" fontSize="10">FIB {(f.ratio * 100).toFixed(1)}</text>
        </g>)}
        {layers.includes("ema") && <g fill="none">
          <path d={geometry.emaPath(result.ema20)} stroke="#69b5fb" strokeWidth="1.7" opacity=".9" />
          <path d={geometry.emaPath(result.ema50)} stroke="#c09dff" strokeWidth="1.7" opacity=".82"/>
        </g>}
        {layers.includes("pivots") && <g>
          {result.confirmedHighs.slice(-12).map((p) => <circle key={"h"+p.time}
            cx={geometry.x(p.index)} cy={geometry.y(p.price)} r="3.1" fill="#efbb7d" opacity=".72"/>)}
          {result.confirmedLows.slice(-12).map((p) => <circle key={"l"+p.time}
            cx={geometry.x(p.index)} cy={geometry.y(p.price)} r="3.1" fill="#40dfca" opacity=".72"/>)}
        </g>}
        {rows.map((c, i) => {
          const up = c.close >= c.open;
          const color = up ? "#57d8c2" : "#ea8088";
          const highest = geometry.y(Math.max(c.open, c.close));
          const lowest = geometry.y(Math.min(c.open, c.close));
          return <g key={c.openTime}>
            <line x1={geometry.x(i)} x2={geometry.x(i)} y1={geometry.y(c.high)} y2={geometry.y(c.low)}
              stroke={color} strokeWidth="1.08" opacity=".96"/>
            <rect x={geometry.x(i)-geometry.width/2} y={highest} width={geometry.width}
              height={Math.max(1.8, lowest-highest)} rx=".7" fill={color}/>
          </g>;
        })}
        {highlightedPivots.map((p) => <g key={p.time}>
          <circle cx={geometry.x(p.index)} cy={geometry.y(p.price)} r="10" fill="none" stroke="#e6f8ff" opacity=".45"/>
          <circle cx={geometry.x(p.index)} cy={geometry.y(p.price)} r="4" fill="#e6f8ff"/>
        </g>)}
        {layers.includes("levels") && levels.map((level) => {
          const active = selected && levelKey(selected) === levelKey(level);
          return <g key={levelKey(level)} onClick={() => onSelect(active ? null : levelKey(level))}
            className="vx-line-hit" role="button" tabIndex={0}
            aria-label={(level.kind === "support" ? "Support " : "Resistance ") + formatPrice(level.price)}
            onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelect(active ? null : levelKey(level)); } }}>
            <line x1="44" x2="974" y1={geometry.y(level.price)} y2={geometry.y(level.price)}
              stroke="transparent" strokeWidth="18"/>
            <line x1="44" x2="974" y1={geometry.y(level.price)} y2={geometry.y(level.price)}
              stroke={colors[level.kind]} strokeWidth={active ? "2.4" : "1.15"}
              strokeDasharray={level.touches < 2 ? "5 7" : undefined} opacity={active ? "1" : ".6"}/>
            <rect x="839" y={geometry.y(level.price)-14} width="133" height="27" rx="8"
              fill={active ? "#233b46" : "#102735"} stroke={colors[level.kind]} strokeOpacity={active ? ".9" : ".32"}/>
            <text x="849" y={geometry.y(level.price)+4.5} fontSize="11" fill={colors[level.kind]} fontFamily="monospace" fontWeight="600">
              {level.kind === "support" ? "S" : "R"} · {formatPrice(level.price)}
            </text>
          </g>;
        })}
        {hover != null && selectedRow && <g pointerEvents="none">
          <line x1={geometry.x(hover)} x2={geometry.x(hover)} y1="40" y2="486" stroke="#f0f9ff"
            strokeOpacity=".4" strokeDasharray="5 7"/>
          <circle cx={geometry.x(hover)} cy={geometry.y(selectedRow.close)} r="4" fill="#d0ffff"/>
        </g>}
      </g>
      <line x1="44" x2="974" y1="515" y2="515" stroke="#82aec1" opacity=".2"/>
      {rows.map((c, i) => <rect key={"v"+c.openTime} x={geometry.x(i)-geometry.width/2}
        y={geometry.volumeY(c.volume)} width={geometry.width} height={574-geometry.volumeY(c.volume)}
        rx=".6" fill={c.close>=c.open?"#38bba6":"#b36073"} opacity=".45"/>)}
      <text x="49" y="531" fill="#7294a5" fontSize="10" letterSpacing="2">VOLUME</text>
      <line x1="44" x2="974" y1={geometry.lastY} y2={geometry.lastY} stroke="#d9eefa" strokeOpacity=".38" strokeDasharray="2 5"/>
      <circle cx={geometry.lastX} cy={geometry.lastY} r="7" fill="#55e8cc" opacity=".27"/>
      <circle cx={geometry.lastX} cy={geometry.lastY} r="3.3" fill="#b6fff1"/>
      <rect x="976" y={geometry.lastY-16} width="138" height="32" rx="9" fill="#dcf8f3"/>
      <text x="1045" y={geometry.lastY+5} textAnchor="middle" fontSize="14" fontFamily="monospace" fontWeight="bold" fill="#081f29">{formatPrice(result.latestPrice)}</text>
      <text x="50" y="25" fill="#76a7ba" fontSize="11" letterSpacing="2">{sourceReady?"CLOSED-CANDLE RESEARCH":"HISTORICAL / NOT LIVE"} · HYPERLIQUID</text>
    </svg>}
    {selectedRow && <div className="vx-candle-inspector" role="status">
      <span>{formatTime(selectedRow.closeTime, ru)}</span>
      <span>O {formatPrice(selectedRow.open)}</span><span>H {formatPrice(selectedRow.high)}</span>
      <span>L {formatPrice(selectedRow.low)}</span><span>C {formatPrice(selectedRow.close)}</span>
    </div>}
    {!geometry && waiting && <div className="vx-chart-progress" aria-hidden="true" />}
    <div className="vx-chart-foot"><span><i className={sourceReady ? "vx-dot is-live" : "vx-dot"} />
      {sourceReady ? (ru ? "Свечи проверены" : "Closed candles verified") : (ru ? "Нет подтверждённого live-анализа" : "No verified live analysis")}</span>
      <span>{ru ? "Только наблюдение · Без исполнения сделок" : "Observation only · No order execution"}</span>
    </div>
  </div>;
}

export function VetoChartsExperience() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const [symbol, setSymbol] = useState<Market>("BTC");
  const [period, setPeriod] = useState<AutoChartInterval>("1h");
  const [layers, setLayers] = useState<Layer[]>(["levels", "ema"]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusMode, setFocusMode] = useState(false);
  const [market, setMarket] = useState<MarketRequest>(INITIAL);
  const [refreshTick, setRefreshTick] = useState(0);
  const [expandedStory, setExpandedStory] = useState("structure");
  const [copyState, setCopyState] = useState<"idle" | "done" | "error">("idle");
  const key = symbol + ":" + period;

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const candles = await fetchCandles(symbol, period, 240);
        if (!cancelled) setMarket({ key, pending: false, failed: false, candles, fetchedAt: safeNow() });
      } catch {
        if (!cancelled) setMarket({ key, pending: false, failed: true, candles: [], fetchedAt: safeNow() });
      }
    };
    setMarket({ key, pending: true, failed: false, candles: [], fetchedAt: 0 });
    setSelectedId(null);
    void load();
    const ticker = window.setInterval(() => void load(), 60_000);
    return () => { cancelled = true; window.clearInterval(ticker); };
  }, [key, symbol, period, refreshTick]);

  const current = market.key === key ? market : INITIAL;
  const result = useMemo(() => analyzeAutoChart(current.candles, period, current.fetchedAt || safeNow()),
    [current.candles, current.fetchedAt, period]);
  const ready = !current.failed && !current.pending && result.status === "READY";
  const levels = useMemo(() => [...result.supports, ...result.resistances].sort((a, b) =>
    Math.abs(a.price-(result.latestPrice??0))-Math.abs(b.price-(result.latestPrice??0))), [result]);
  const selected = levels.find((item) => levelKey(item) === selectedId) ?? null;
  const closestSupport = result.supports[0] ?? null;
  const closestResistance = result.resistances[0] ?? null;
  const direction = result.direction === "UP" ? (ru ? "Восходящая структура" : "Upward structure")
    : result.direction === "DOWN" ? (ru ? "Нисходящая структура" : "Downward structure")
      : (ru ? "Баланс / неопределённость" : "Balance / uncertainty");
  const movement = result.lastChangePct;
  const statusLabel = current.pending ? (ru ? "Подключение к рынку" : "Connecting to market")
    : current.failed ? (ru ? "Источник недоступен" : "Source unavailable")
      : result.status === "STALE" ? (ru ? "Данные устарели" : "Data is stale")
        : result.status === "INSUFFICIENT" ? (ru ? "Недостаточно истории" : "Insufficient history")
          : (ru ? "Данные подтверждены" : "Data verified");
  const toggleLayer = (layer: Layer) => setLayers((now) =>
    now.includes(layer) ? now.filter((p) => p !== layer) : [...now, layer]);

  const snapshot = () => ({
    kind: "VETO_CHARTS_RESEARCH_SNAPSHOT_V1",
    symbol, period, venue: "Hyperliquid", captured_at: new Date().toISOString(),
    source_fetched_at: current.fetchedAt ? new Date(current.fetchedAt).toISOString() : null,
    last_closed_candle_at: result.lastCloseTime ? new Date(result.lastCloseTime).toISOString() : null,
    status: ready ? "READY" : statusLabel,
    not_a_trade_signal: true,
    market_structure: result.direction,
    indicators: { rsi14: result.rsi14, atr14: result.atr14 },
    supports: result.supports, resistances: result.resistances, fibonacci: result.fibonacci,
    observed_candles: result.rows,
    note: "Local evidence export only; this is not a server-verified immutable prediction or performance record.",
  });

  function downloadEvidence() {
    if (!ready) return;
    const data = new Blob([JSON.stringify(snapshot(), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(data);
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = "veto-charts-" + symbol.toLowerCase() + "-" + period + "-evidence.json";
    document.body.appendChild(anchor); anchor.click(); anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function copyEvidence() {
    if (!ready) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(snapshot(), null, 2));
      setCopyState("done");
    } catch { setCopyState("error"); }
  }

  const narratives = ready ? [
    {
      id: "structure", kind: "STRUCTURE", time: "EMA 20/50",
      title: direction,
      body: result.direction === "UP"
        ? (ru ? "EMA20 выше EMA50 и изменение за 20 свечей положительное. Это наблюдаемое состояние, а не прогноз роста." :
          "EMA20 is above EMA50 with a positive 20-bar move. Observed state, not a price forecast.")
        : result.direction === "DOWN"
          ? (ru ? "EMA20 ниже EMA50, изменение за 20 свечей отрицательное. Это не самостоятельный сигнал на продажу." :
            "EMA20 is below EMA50 with a negative 20-bar move. Not a standalone sell signal.")
          : (ru ? "Краткосрочный импульс и средние не дают согласованного направления." :
            "Short-term price movement and averages do not provide directional agreement."),
      kindClass: "cyan", target: null as string | null,
    },
    ...(closestResistance ? [{
      id: "resistance", kind: "RESISTANCE", time: String(closestResistance.touches) + " pivots",
      title: (ru ? "Сопротивление " : "Resistance ") + formatPrice(closestResistance.price),
      body: (ru ? "Зона собрана из подтверждённых экстремумов. Нажмите, чтобы увидеть первую и последнюю точку." :
        "Clustered from confirmed pivots. Open to inspect the first and last observation."),
      kindClass: "amber", target: levelKey(closestResistance),
    }] : []),
    ...(closestSupport ? [{
      id: "support", kind: "SUPPORT", time: String(closestSupport.touches) + " pivots",
      title: (ru ? "Поддержка " : "Support ") + formatPrice(closestSupport.price),
      body: (ru ? "Ближайшая найденная поддержка, основанная на закрытых свечах. Один экстремум — слабое подтверждение." :
        "Nearest detected support from closed candles. One pivot represents weak evidence."),
      kindClass: "mint", target: levelKey(closestSupport),
    }] : []),
    {
      id: "volatility", kind: "CONTEXT", time: "ATR · RSI",
      title: (ru ? "Волатильность и импульс" : "Volatility & momentum"),
      body: "ATR 14: " + formatPrice(result.atr14) + " · RSI 14: " + formatPrice(result.rsi14) +
        (ru ? ". Это описательные индикаторы, а не вычисленная вероятность успеха." :
          ". Descriptive indicators, not a calibrated probability of success."),
      kindClass: "violet", target: null as string | null,
    },
  ] : [];

  return <div className={"vx-app" + (focusMode ? " vx-focus-mode" : "")}>
    <div className="vx-ambient vx-ambient-one"/><div className="vx-ambient vx-ambient-two"/>
    <header className="vx-topbar">
      <Link to="/veto-charts" className="vx-brand" aria-label="VETO Charts home">
        <span className="vx-brand-mark"><span/><span/><span/></span>
        <span className="vx-brand-name">VETO<span>CHARTS</span></span>
        <span className="vx-brand-divider"/><span className="vx-brand-tag">INTELLIGENCE SYSTEM</span>
      </Link>
      <div className="vx-top-navigation">
        <span className="vx-top-current"><span className="vx-top-pulse"/> WORKSPACE / 01</span>
        <a href="#vx-how" className="vx-nav-link">{ru ? "Технология" : "Technology"}</a>
        <Link to="/pricing" className="vx-nav-link">{ru ? "Тарифы VETO" : "VETO pricing"}</Link>
      </div>
      <Link to="/auth" search={{ next: "/veto-charts" }} className="vx-account"><span>{ru ? "Войти / Регистрация" : "Sign in / Register"}</span><ArrowUpRight size={16}/></Link>
    </header>

    <main className="vx-main">
      {!focusMode && <section className="vx-hero">
        <div className="vx-hero-copy">
          <div className="vx-overline"><span className="vx-overline-rule"/> MARKET INTELLIGENCE, REIMAGINED <span className="vx-version">/ V1 PREVIEW</span></div>
          <h1>{ru ? <>Рынок говорит.<br/><em>VETO объясняет.</em></> :
            <>The market speaks.<br/><em>VETO explains.</em></>}</h1>
          <p>{ru ? "Не очередной терминал. Один график, в котором каждый уровень имеет причину, а каждое наблюдение — источник." :
            "Not another terminal. One chart where every line has a reason and every observation has a source."}</p>
          <div className="vx-hero-tags">
            <span><Crosshair size={13}/>{ru ? "Кликабельная структура" : "Interactive structure"}</span>
            <span><ShieldCheck size={13}/>{ru ? "Проверенные свечи" : "Verified candles"}</span>
            <span><Eye size={13}/>{ru ? "Никаких выдуманных сигналов" : "No fabricated signals"}</span>
          </div>
        </div>
        <div className="vx-hero-visual"><MarketOrb/><div className="vx-orbit-caption"><span>THE MARKET,</span><strong>DECODED.</strong></div></div>
      </section>}

      <section className="vx-workspace" aria-label="VETO Charts analysis workspace">
        <div className="vx-workspace-toolbar">
          <div className="vx-symbol-picker" role="group" aria-label={ru ? "Выбор актива" : "Asset selector"}>
            {MARKETS.map((item) => <button key={item} type="button" aria-pressed={symbol===item}
              className={symbol===item?"active":""} onClick={() => setSymbol(item)}>
              <span className="vx-coin-circle">{item === "BTC" ? "₿" : item === "ETH" ? "◆" : "◎"}</span>
              <span>{item}<small>/ USD</small></span>
            </button>)}
          </div>
          <div className="vx-toolbar-utility">
            <div className="vx-period-picker" role="group" aria-label={ru ? "Таймфрейм" : "Timeframe"}>
              {PERIODS.map((item) => <button type="button" key={item} onClick={() => setPeriod(item)}
                aria-pressed={period===item} className={period===item?"active":""}>{item.toUpperCase()}</button>)}
            </div>
            <button className="vx-tool-button" type="button" onClick={() => setRefreshTick((n)=>n+1)} title={ru ? "Обновить" : "Refresh"} aria-label={ru ? "Обновить" : "Refresh"}><RefreshCw size={17}/></button>
            <button className="vx-tool-button" type="button" onClick={()=>setFocusMode((v)=>!v)}
              aria-label={focusMode ? (ru?"Обычный вид":"Normal view") : (ru?"Режим фокуса":"Focus mode")}>
              {focusMode ? <X size={18}/> : <Maximize2 size={17}/>}</button>
          </div>
        </div>

        <div className="vx-chart-head">
          <div className="vx-chart-identity">
            <div className="vx-chart-market-icon">{symbol === "BTC" ? "₿" : symbol === "ETH" ? "◆" : "◎"}</div>
            <div><span className="vx-overline vx-small">HYPERLIQUID · {symbol}/USD · {period.toUpperCase()}</span>
              <div className="vx-price-line"><strong>{formatPrice(result.latestPrice)}</strong>
                {ready && movement != null && <span className={movement>=0?"vx-positive":"vx-negative"}>
                  {movement>=0?<ArrowUpRight size={15}/>:<ArrowDownRight size={15}/>}
                  {Math.abs(movement).toFixed(2)}% <small>/ 20 {ru?"свечей":"bars"}</small>
                </span>}</div></div>
          </div>
          <div className="vx-chart-microstatus">
            <span className={ready?"vx-status-ready":"vx-status-wait"}><i/>{statusLabel}</span>
            <span className="vx-microtime">{formatTime(result.lastCloseTime,ru)}</span>
          </div>
        </div>

        <div className="vx-analysis-meta">
          <div className="vx-market-sentence"><span className="vx-sentence-star"><Sparkles size={16}/></span>
            <div><small>VETO / MARKET READOUT</small>
              <p>{!ready ? (ru ? "Ожидаем достоверные данные. Анализ пока недоступен." : "Waiting for verified market data. Analysis unavailable.") :
                direction + " · " + (ru ? "проверено " : "observed over ") + result.rows.length + (ru ? " закрытых свечей" : " closed candles")}</p>
            </div></div>
          <div className="vx-layer-pills" role="group" aria-label={ru?"Слои графика":"Chart layers"}>
            {LAYER_IDS.map((layer) => <button key={layer} type="button" aria-pressed={layers.includes(layer)}
              onClick={()=>toggleLayer(layer)} className={layers.includes(layer)?"active":""}>
              {layer==="levels"?<Layers3 size={12}/>:layer==="ema"?<Activity size={12}/>:layer==="fibonacci"?<Orbit size={12}/>:<Crosshair size={12}/>}
              {layer==="levels" ? (ru?"Уровни":"Levels"):layer==="pivots"?(ru?"Экстремумы":"Pivots"):layer==="fibonacci"?"Fibonacci":"EMA"}
            </button>)}
          </div>
        </div>

        <div className="vx-main-grid">
          <section className="vx-chart-panel">
            <ImmersiveChart result={result} ru={ru} layers={layers} selected={selected}
              onSelect={setSelectedId} waiting={current.pending}/>
            <div className="vx-chart-actions">
              <div className="vx-footprint"><span className="vx-footprint-symbol">⌁</span>
                {ready ? (ru ? "Нажмите на цветные уровни или события справа" : "Click a colored level or an event on the right") :
                  (ru ? "Источник: Hyperliquid · без демонстрационных котировок" : "Source: Hyperliquid · no demo quotes")}</div>
              <div className="vx-action-group">
                <button type="button" disabled={!ready} onClick={copyEvidence} title={ru?"Копировать данные":"Copy evidence"}><Copy size={15}/>{copyState==="done"?(ru?"Скопировано":"Copied"):copyState==="error"?(ru?"Ошибка копирования":"Copy failed"):(ru?"Копировать":"Copy")}</button>
                <button type="button" disabled={!ready} onClick={downloadEvidence}><Download size={15}/>{ru?"Снимок JSON":"Export snapshot"}</button>
              </div>
            </div>
          </section>

          {!focusMode && <aside className="vx-intelligence-rail" aria-label="Market narrative">
            <div className="vx-rail-header"><div><span className="vx-overline vx-small">VETO / OBSERVATION FEED</span>
              <h2>{ru?"Рынок, понятным языком":"The market, decoded"}</h2></div><span className="vx-feed-live"><Radio size={15}/> {ru?"АНАЛИЗ":"ANALYSIS"}</span></div>
            <div className="vx-rail-subline"><span className="vx-rail-led"/>{ru?"Без догадок. Только вычисленные наблюдения.":"No guesses. Only computed observations."}</div>
            <div className="vx-feed-scroller">
              {!ready && <div className="vx-feed-empty"><CircleAlert size={22}/>
                <strong>{statusLabel}</strong><p>{ru ? "Не публикуем подтверждённые уровни и выводы при отсутствии свежих полных данных." :
                  "We do not publish verified levels when full, fresh source data is unavailable."}</p></div>}
              {narratives.map((item,i) => {
                const open = expandedStory===item.id || (item.target!=null && selectedId===item.target);
                return <button type="button" key={item.id} className={"vx-story vx-story-"+item.kindClass+(open?" expanded":"")}
                  aria-expanded={open} onClick={()=>{setExpandedStory(open?"":item.id);setSelectedId(item.target);}}>
                  <div className="vx-story-index">{String(i+1).padStart(2,"0")}<span className="vx-story-rail"/></div>
                  <div className="vx-story-content">
                    <div className="vx-story-type"><span>{item.kind}</span><small>{item.time}</small></div>
                    <strong>{item.title}</strong>
                    {open && <p>{item.body}</p>}
                    <div className="vx-story-bottom"><span>{open?(ru?"Свернуть":"Collapse"):(ru?"Открыть объяснение":"Open evidence")}</span><ChevronDown size={13}/></div>
                  </div>
                </button>;
              })}
            </div>
            <div className="vx-rail-footer"><ShieldCheck size={16}/><div><strong>NO BLACK BOX</strong><span>{ru?"Алгоритмический анализ. Вероятности не придуманы.":"Algorithmic analysis. No invented confidence."}</span></div></div>
          </aside>}
        </div>

        <div className="vx-below-stage">
          <section className="vx-evidence-card">
            <div className="vx-bottom-eyebrow"><Crosshair size={14}/> {ru?"ИНСПЕКТОР УРОВНЯ":"LEVEL INSPECTOR"}</div>
            {ready && selected ? <>
              <div className="vx-evidence-head"><div><span>{selected.kind==="support"?(ru?"ПОДДЕРЖКА":"SUPPORT"):(ru?"СОПРОТИВЛЕНИЕ":"RESISTANCE")}</span>
                <strong style={{color:colors[selected.kind]}}>{formatPrice(selected.price)}</strong></div>
                <button type="button" onClick={()=>setSelectedId(null)} aria-label={ru?"Закрыть объяснение":"Close explanation"}><X size={17}/></button></div>
              <p>{ru ? "Уровень построен группировкой подтверждённых локальных экстремумов, а не нарисован AI произвольно." :
                "This level is clustered from confirmed local pivots rather than arbitrarily placed by an AI model."}</p>
              <div className="vx-evidence-metrics">
                <div><small>{ru?"Экстремумов":"Confirmed pivots"}</small><strong>{selected.touches}</strong></div>
                <div><small>{ru?"Первый":"First observation"}</small><strong>{formatTime(selected.firstTime,ru)}</strong></div>
                <div><small>{ru?"Последний":"Latest observation"}</small><strong>{formatTime(selected.lastTime,ru)}</strong></div>
              </div>
              {selected.touches<2 && <span className="vx-low-evidence"><CircleAlert size={13}/>{ru?"Одно касание — ограниченное подтверждение":"Single pivot — limited evidence"}</span>}
            </> : <div className="vx-evidence-placeholder"><span className="vx-evidence-glyph"><Crosshair size={22}/></span>
              <p>{ready ? (ru?"Выберите линию на графике или событие в ленте — здесь появится причина её построения." :
                "Select a chart line or narrative event to inspect its observed evidence.") :
                (ru?"Инспектор откроется после загрузки проверенных свечей.":"The inspector becomes available after verified candles load.")}</p></div>}
          </section>
          <section className="vx-proof-card" id="vx-how">
            <div className="vx-bottom-eyebrow"><Clock3 size={14}/> VETO / PROOF MEMORY</div>
            <div className="vx-proof-heading"><div><span>02 / INTELLIGENCE ROADMAP</span><h3>{ru?"График с памятью. Не только с линиями.":"A chart with memory, not just lines."}</h3></div><BookOpen size={22}/></div>
            <p>{ru ? "Сегодня можно выгрузить вычисленный снимок с исходными закрытыми свечами. Неизменяемый серверный архив прогнозов и независимая проверка исходов — следующий этап." :
              "Export a local evidence snapshot with observed candles now. An immutable server ledger and independent forward evaluation are the next milestone."}</p>
            <div className="vx-roadmap-steps"><span className="is-ready"><Check size={12}/>{ru?"Автоанализ":"Auto analysis"}</span>
              <span className="is-ready"><Check size={12}/>{ru?"Снимок JSON":"Evidence export"}</span>
              <span><LockKeyhole size={12}/>{ru?"Архив сценариев — позже":"Immutable ledger — next"}</span></div>
          </section>
        </div>
        <footer className="vx-bottom-disclaimer">VETO CHARTS / RESEARCH PREVIEW · {ru ?
          "Наблюдения на основе закрытых свечей. Не персональная инвестиционная рекомендация. Подписка Charts и платёжный шлюз ещё не запущены." :
          "Closed-candle research, not personal financial advice. Charts subscriptions and checkout are not yet launched."}</footer>
      </section>
      {!focusMode && <section className="vx-closing">
        <div><span className="vx-overline vx-small">ONE CHART. TOTAL CONTEXT.</span>
          <h2>{ru?"Вместо сотни инструментов — один понятный рынок.":"One market you can understand. Not a hundred tools."}</h2>
          <p>{ru?"Уже сейчас можно исследовать график. Личный архив, автоматические уведомления и Pro-подписка появятся после проверки инфраструктуры." :
            "Explore a chart today. Personal history, alerts and Pro access follow after infrastructure validation."}</p></div>
        <Link to="/auth" search={{next:"/veto-charts"}} className="vx-join-button">{ru?"Создать VETO аккаунт":"Create VETO account"} <ArrowRight size={17}/></Link>
      </section>}
    </main>
  </div>;
}
