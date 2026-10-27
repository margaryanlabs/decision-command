import { useEffect, useMemo, useState, type PointerEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity, ArrowUpRight, BarChart3, ChevronLeft, ChevronRight,
  CircleHelp, Crosshair, Layers3, RefreshCw, ShieldAlert, Waves,
} from "lucide-react";
import { fetchCandles, type Candle } from "@/data/market/market-intelligence";
import {
  analyzeAutoChart, AUTO_CHART_INTERVALS,
  type AutoChartInterval, type AutoChartLevel, type AutoChartResult,
} from "@/domain/auto-chart-analysis";
import { useI18n } from "@/lib/i18n";
import { useActiveAsset } from "@/lib/active-asset-context";

export const Route = createFileRoute("/_shell/charts")({
  head: () => ({ meta: [
    { title: "VETO AutoCharts — Explainable Technical Analysis" },
    { name: "description", content: "Observed-candle technical charts, algorithmic levels and explainable scenarios. Read-only research." },
  ] }),
  component: AutoChartsPage,
});

const COINS = ["BTC", "ETH", "SOL"] as const;
const PERIODS = Object.keys(AUTO_CHART_INTERVALS) as AutoChartInterval[];
type Snapshot = { key: string; rows: Candle[]; pending: boolean; failed: boolean; loadedAt: number };
type Layer = "levels" | "fibonacci" | "ema" | "pivots";
const fmt = (v: number | null | undefined) => v == null || !Number.isFinite(v)
  ? "—" : new Intl.NumberFormat("en-US", { maximumFractionDigits: v < 10 ? 4 : v < 100 ? 3 : 2 }).format(v);
const timeLabel = (v: number | null, ru: boolean) => v == null ? "—" :
  new Date(v).toLocaleString(ru ? "ru-RU" : "en-US", { timeZone: "UTC", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) + " UTC";
const marketColor = { support: "#55b9c4", resistance: "#e5a68b" };

function AutoChartCanvas({ result, layers, highlighted, ru }: {
  result: AutoChartResult; layers: Layer[]; highlighted: AutoChartLevel | null; ru: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const rows = result.rows;
  const points = useMemo(() => {
    const all = rows.flatMap((c) => [c.high, c.low]);
    if (layers.includes("levels")) all.push(...result.supports.map((v) => v.price), ...result.resistances.map((v) => v.price));
    if (layers.includes("fibonacci")) all.push(...result.fibonacci.map((v) => v.price));
    const minObserved = Math.min(...all), maxObserved = Math.max(...all);
    if (!Number.isFinite(minObserved) || !Number.isFinite(maxObserved)) return null;
    const spread = Math.max(maxObserved - minObserved, maxObserved * .002);
    const min = minObserved - spread * .12, max = maxObserved + spread * .12;
    const left = 24, right = 1000, top = 32, bottom = 427;
    const x = (index: number) => left + (index + .5) * (right - left) / Math.max(1, rows.length);
    const y = (price: number) => top + (max - price) * (bottom - top) / (max - min);
    const path = (values: Array<number | null>) => values.map((price, i) =>
      price == null ? "" : (i === 0 || values[i - 1] == null ? "M" : "L") + x(i).toFixed(2) + " " + y(price).toFixed(2)
    ).join(" ");
    return { min, max, x, y, path, width: Math.max(2.2, Math.min(12, 976 / rows.length * .6)) };
  }, [rows, result, layers]);
  if (!points || rows.length < 2) return (
    <div className="grid min-h-[380px] place-items-center text-sm text-slate-400">
      {ru ? "Ожидаем проверенные закрытые свечи" : "Waiting for verified closed candles"}
    </div>
  );
  const { x, y, path, width, min, max } = points;
  const selected = hover == null ? null : rows[hover] ?? null;
  const visible = layers.includes("levels");
  const plotted = [...result.supports, ...result.resistances];
  function move(event: PointerEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const at = (event.clientX - rect.left) / rect.width * 1120;
    setHover(Math.max(0, Math.min(rows.length - 1, Math.floor((at - 24) / 976 * rows.length))));
  }
  return (
    <div className="overflow-x-auto rounded-2xl border border-white/[.07] bg-[#090e1b]" aria-label={ru ? "График проверенных свечей" : "Verified candle chart"}>
      <svg viewBox="0 0 1120 500" className="block w-full min-w-[660px]" role="img"
        aria-label={ru ? "Свечной график с вычисленными зонами и индикаторами" : "Candles with computed levels and indicators"}
        onPointerMove={move} onPointerLeave={() => setHover(null)}>
        <defs>
          <linearGradient id="vetoAutoChartBg" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#121b2c" /><stop offset="1" stopColor="#090e1b" />
          </linearGradient>
        </defs>
        <rect width="1120" height="500" fill="url(#vetoAutoChartBg)" />
        {Array.from({ length: 6 }, (_, i) => {
          const val = min + (max - min) * (5 - i) / 5;
          const yy = y(val);
          return <g key={i}>
            <line x1="24" x2="1000" y1={yy} y2={yy} stroke="#334155" strokeWidth=".7" strokeDasharray="3 8" opacity=".6"/>
            <text x="1012" y={yy + 4} fontSize="12" fill="#94a3b8" fontFamily="monospace">{fmt(val)}</text>
          </g>;
        })}
        {rows.map((c, i) => {
          if (i % Math.max(1, Math.floor(rows.length / 7)) !== 0) return null;
          return <g key={c.openTime}>
            <line x1={x(i)} x2={x(i)} y1="32" y2="430" stroke="#243044" strokeWidth=".7" />
            <text x={x(i)} y="457" textAnchor="middle" fontSize="11" fill="#64748b">
              {new Date(c.openTime).toLocaleDateString(ru ? "ru-RU" : "en-US", { month: "short", day: "numeric", timeZone: "UTC" })}
            </text>
          </g>;
        })}
        {layers.includes("fibonacci") && result.fibonacci.map((f) => (
          <g key={f.ratio}>
            <line x1="24" x2="1000" y1={y(f.price)} y2={y(f.price)} stroke="#b6a3ff" strokeWidth="1"
              strokeDasharray="7 7" opacity=".55" />
            <text x="29" y={y(f.price) - 5} fill="#b6a3ff" fontSize="10">FIB {(f.ratio * 100).toFixed(1)}%</text>
          </g>
        ))}
        {visible && plotted.map((level) => (
          <g key={level.kind + String(level.price)}>
            <line x1="24" x2="1000" y1={y(level.price)} y2={y(level.price)}
              stroke={marketColor[level.kind]} strokeWidth={highlighted?.price === level.price ? 2.8 : 1.25}
              strokeDasharray={level.touches < 2 ? "4 7" : undefined} opacity={level.touches >= 2 ? ".93" : ".62"} />
            <text x="986" y={y(level.price) - 5} fill={marketColor[level.kind]} textAnchor="end" fontSize="10">
              {level.kind === "support" ? "S" : "R"} · {fmt(level.price)} · {level.touches}x
            </text>
          </g>
        ))}
        {layers.includes("ema") && result.ema20.length > 0 && <g fill="none">
          <path d={path(result.ema20)} stroke="#56cff0" strokeWidth="2" />
          <path d={path(result.ema50)} stroke="#ffd08a" strokeWidth="2" />
        </g>}
        {layers.includes("pivots") && <g fill="none" strokeWidth="1.5" strokeDasharray="5 5" opacity=".85">
          {([result.confirmedLows, result.confirmedHighs] as const).map((set, j) => {
            const recent = set.slice(-3);
            return recent.length > 1 ? <polyline key={j}
              points={recent.map((point) => String(x(point.index)) + "," + String(y(point.price))).join(" ")}
              stroke={j ? "#f19e90" : "#66d4e3"}/> : null;
          })}
        </g>}
        {rows.map((c, i) => {
          const up = c.close >= c.open, color = up ? "#65d1b3" : "#ff8e91";
          const top = y(Math.max(c.open, c.close)), bottom = y(Math.min(c.open, c.close));
          return <g key={c.openTime}>
            <line x1={x(i)} x2={x(i)} y1={y(c.high)} y2={y(c.low)} stroke={color} strokeWidth="1.3"/>
            <rect x={x(i) - width / 2} y={top} width={width} height={Math.max(1.5, bottom - top)} rx=".6" fill={color}/>
          </g>;
        })}
        {result.latestPrice != null && <g>
          <line x1="24" x2="1000" y1={y(result.latestPrice)} y2={y(result.latestPrice)} stroke="#e2e8f0" strokeDasharray="2 4" opacity=".5"/>
          <rect x="1000" y={y(result.latestPrice) - 12} width="116" height="24" rx="6" fill="#e2e8f0" />
          <text x="1058" y={y(result.latestPrice) + 4} textAnchor="middle" fill="#07111d" fontSize="13" fontWeight="bold">{fmt(result.latestPrice)}</text>
        </g>}
        {selected && hover !== null && <g>
          <line x1={x(hover)} x2={x(hover)} y1="32" y2="430" stroke="#fff" strokeDasharray="4 5" opacity=".35"/>
          <rect x="27" y="6" width="520" height="22" rx="5" fill="#192538" />
          <text x="39" y="21" fontSize="12" fontFamily="monospace" fill="#e2e8f0">
            {"O " + fmt(selected.open) + "   H " + fmt(selected.high) + "   L " + fmt(selected.low) + "   C " + fmt(selected.close)}
          </text>
        </g>}
        <text x="26" y="486" fontSize="10" fill="#64748b">HYPERLIQUID / CLOSED CANDLES / VETO TECHNICAL RESEARCH</text>
      </svg>
    </div>
  );
}

function AutoChartsPage() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const active = useActiveAsset();
  const symbol = COINS.find((coin) => coin === active.symbol) ?? "BTC";
  const [interval, setInterval] = useState<AutoChartInterval>("1h");
  const [layers, setLayers] = useState<Layer[]>(["levels", "fibonacci", "ema"]);
  const [selectedLevel, setSelectedLevel] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [snapshot, setSnapshot] = useState<Snapshot>({ key: "", rows: [], pending: true, failed: false, loadedAt: 0 });
  const key = symbol + ":" + interval;
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const rows = await fetchCandles(symbol, interval, 240);
        if (!cancelled) setSnapshot({ key, rows, pending: false, failed: false, loadedAt: Date.now() });
      } catch {
        if (!cancelled) setSnapshot({ key, rows: [], pending: false, failed: true, loadedAt: Date.now() });
      }
    };
    setSnapshot({ key, rows: [], pending: true, failed: false, loadedAt: 0 });
    setSelectedLevel(null);
    void load();
    const timer = window.setInterval(() => void load(), 60_000);
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [symbol, interval, refresh, key]);
  const state = snapshot.key === key ? snapshot : { key, rows: [], pending: true, failed: false, loadedAt: 0 };
  const result = useMemo(() => analyzeAutoChart(state.rows, interval, state.loadedAt || Date.now()), [state.rows, state.loadedAt, interval]);
  const ready = !state.pending && !state.failed && result.status === "READY";
  const levels = [...result.supports, ...result.resistances];
  const highlighted = levels.find((v) => v.kind + ":" + v.price === selectedLevel) ?? null;
  const direction = result.direction === "UP" ? (ru ? "Восходящий уклон" : "Upward bias") :
    result.direction === "DOWN" ? (ru ? "Нисходящий уклон" : "Downward bias") :
    ru ? "Диапазон / неопределённость" : "Range / uncertainty";
  const readiness = state.pending ? (ru ? "Загрузка источника" : "Loading source") :
    state.failed ? (ru ? "Источник недоступен" : "Source unavailable") :
    result.status === "STALE" ? (ru ? "Устаревшие свечи" : "Stale candles") :
    result.status === "INSUFFICIENT" ? (ru ? "Недостаточно непрерывной истории" : "Not enough contiguous history") :
    ru ? "Свечи подтверждены" : "Closed candles verified";
  const layerOptions: Array<{ id: Layer; ru: string; en: string }> = [
    { id: "levels", ru: "Уровни S/R", en: "Support / resistance" },
    { id: "fibonacci", ru: "Auto Fibonacci", en: "Auto Fibonacci" },
    { id: "ema", ru: "EMA 20 / 50", en: "EMA 20 / 50" },
    { id: "pivots", ru: "Линии экстремумов", en: "Pivot lines" },
  ];
  return <main className="min-w-0 space-y-5 pb-10 text-slate-100">
    <section className="relative overflow-hidden rounded-[28px] border border-white/10 bg-[#101726] p-5 shadow-[0_16px_80px_rgba(0,0,0,.2)] sm:p-7">
      <div className="pointer-events-none absolute -right-20 -top-36 size-80 rounded-full bg-indigo-400/10 blur-3xl"/>
      <div className="relative flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[.22em] text-[#b9b3fa]"><Crosshair size={14}/> VETO / AUTOCHARTS / RESEARCH</p>
          <h1 className="text-[clamp(1.6rem,3.2vw,2.75rem)] font-semibold tracking-[-.055em]">
            {ru ? "Графики, которые объясняют рынок" : "Charts that explain the market"}
          </h1>
          <p className="mt-2 max-w-2xl text-xs leading-6 text-slate-400 sm:text-sm">
            {ru ? "Автоматические уровни, Fibonacci, средние и измеримый контекст на основе фактических закрытых свечей. Не торговый сигнал." :
              "Automated levels, Fibonacci, moving averages and measurable context from observed closed candles. Not a trading signal."}
          </p>
        </div>
        <Link to="/terminal/$symbol" params={{ symbol }} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 bg-white/[.04] px-4 text-xs font-semibold text-slate-100 hover:bg-white/10">
          {ru ? "Проверка сделки" : "Review a trade"} <ArrowUpRight size={15}/>
        </Link>
      </div>
    </section>
    <div className="rounded-[24px] border border-white/10 bg-[#0d1522] p-3 sm:p-5">
      <header className="flex flex-wrap items-center justify-between gap-4 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap gap-1 rounded-xl bg-white/[.05] p-1" role="group" aria-label={ru ? "Инструмент" : "Asset"}>
            {COINS.map((coin) => <button key={coin} type="button" onClick={() => active.setSymbol(coin)} aria-pressed={symbol === coin}
              className={"min-h-10 rounded-lg px-3 font-mono text-xs font-bold transition " + (symbol === coin ? "bg-indigo-400/20 text-[#d0caff] ring-1 ring-indigo-400/30" : "text-slate-400 hover:bg-white/[.04]")}>{coin}</button>)}
          </div>
          <div className="inline-flex flex-wrap gap-1 rounded-xl bg-white/[.05] p-1" role="group" aria-label={ru ? "Таймфрейм" : "Timeframe"}>
            {PERIODS.map((period) => <button key={period} type="button" onClick={() => setInterval(period)} aria-pressed={interval === period}
              className={"min-h-10 rounded-lg px-2.5 text-xs transition " + (interval === period ? "bg-slate-200 text-slate-950" : "text-slate-400 hover:bg-white/[.06]")}>{period}</button>)}
          </div>
        </div>
        <button type="button" onClick={() => setRefresh((v) => v + 1)} aria-label={ru ? "Обновить данные" : "Refresh data"} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/10 px-3 text-xs text-slate-300 hover:bg-white/[.06]"><RefreshCw size={15}/> {ru ? "Обновить" : "Refresh"}</button>
      </header>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
        <p className="flex items-center gap-2 text-[11px] text-slate-400"><Activity size={13} className={ready ? "text-cyan-300" : "text-amber-300"}/>{readiness} · {timeLabel(result.lastCloseTime, ru)}</p>
        <p className="font-mono text-sm font-semibold">{symbol} / USD <span className="ml-2 text-slate-400">{fmt(result.latestPrice)}</span></p>
      </div>
      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label={ru ? "Слои графика" : "Chart overlays"}>
        {layerOptions.map((layer) => <button key={layer.id} type="button" aria-pressed={layers.includes(layer.id)}
          onClick={() => setLayers((current) => current.includes(layer.id) ? current.filter((v) => v !== layer.id) : [...current, layer.id])}
          className={"inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 text-[11px] font-semibold transition " + (layers.includes(layer.id) ? "border-indigo-400/30 bg-indigo-400/15 text-[#d3ccff]" : "border-white/10 bg-transparent text-slate-400 hover:bg-white/[.05]")}>
          <Layers3 size={12}/>{ru ? layer.ru : layer.en}</button>)}
      </div>
      {state.failed || state.pending ? <div className="grid min-h-[370px] place-items-center rounded-xl border border-white/[.05] bg-[#0b101c] text-sm text-slate-400" role="status">{readiness}</div>
        : <AutoChartCanvas result={result} layers={layers} highlighted={highlighted} ru={ru}/>}
      <p className="mt-3 flex items-center gap-1.5 text-[10px] leading-5 text-slate-500"><ShieldAlert size={13}/>
        {ru ? "Только закрытые свечи Hyperliquid. Пробелы в данных не дорисовываются. Анализ не разрешает исполнение сделки." :
          "Hyperliquid closed bars only. Missing market history is never invented. Analysis does not authorize execution."}</p>
    </div>

    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(300px,1fr)]">
      <section className="rounded-[24px] border border-white/10 bg-[#101726] p-5 sm:p-6">
        <div className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-[.16em] text-[#c2bafb]"><BarChart3 size={16}/> {ru ? "Автоматическая структура" : "Automatic structure"}</div>
        {!ready ? <p className="rounded-xl border border-amber-300/10 bg-amber-300/[.03] p-4 text-sm leading-6 text-slate-400" role="status">
          {ru ? "До получения достаточной свежей непрерывной истории VETO не публикует текущий сценарий и уровни как подтверждённые." :
            "Until sufficient fresh contiguous history is available, VETO does not publish a current scenario or verified levels."}
        </p> : <>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { label: ru ? "Уклон EMA + цена" : "EMA + price bias", value: direction },
              { label: "RSI 14", value: fmt(result.rsi14) },
              { label: "ATR 14", value: fmt(result.atr14) },
            ].map((item) => <div key={item.label} className="rounded-xl border border-white/[.07] bg-white/[.025] p-3">
              <p className="text-[10px] uppercase tracking-widest text-slate-500">{item.label}</p>
              <p className="mt-2 text-sm font-semibold text-slate-100">{item.value}</p>
            </div>)}
          </div>
          <p className="mt-4 text-xs leading-6 text-slate-400">{result.direction === "UP" ?
            (ru ? "EMA20 выше EMA50, движение за 20 свечей положительное. Это описание структуры, не прогноз роста." : "EMA20 exceeds EMA50 with a positive 20-bar move. This describes structure, not a price forecast.") :
            result.direction === "DOWN" ?
            (ru ? "EMA20 ниже EMA50, движение за 20 свечей отрицательное. Это описание структуры, не прогноз падения." : "EMA20 trails EMA50 with a negative 20-bar move. This describes structure, not a price forecast.") :
            (ru ? "Средние и ценовое движение не дают направленного подтверждения." : "Averages and price movement do not agree on a direction.")}</p>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[.07] pt-4">
            <h2 className="text-sm font-semibold">{ru ? "Ближайшие подтверждённые экстремумы" : "Nearby confirmed pivots"}</h2>
            <span className="text-[10px] text-slate-500">{ru ? "Нажмите на уровень" : "Select a level"}</span>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {levels.length ? levels.map((level) => {
              const id = level.kind + ":" + level.price;
              return <button key={id} type="button" onClick={() => setSelectedLevel((v) => v === id ? null : id)}
                aria-pressed={selectedLevel === id}
                className={"flex min-h-14 items-center justify-between rounded-xl border p-3 text-left transition " +
                  (selectedLevel === id ? "border-indigo-400/35 bg-indigo-400/10" : "border-white/[.07] bg-white/[.025] hover:bg-white/[.06]")}>
                <span><span className="block text-[10px] text-slate-400">{level.kind === "support" ? (ru ? "Поддержка" : "Support") : (ru ? "Сопротивление" : "Resistance")}</span>
                <strong className="font-mono text-sm" style={{ color: marketColor[level.kind] }}>{fmt(level.price)}</strong></span>
                <span className="text-right text-[10px] text-slate-400">{level.touches} {ru ? "экстрем." : "pivots"}<CircleHelp size={12} className="ml-auto mt-1"/></span>
              </button>;
            }) : <p className="col-span-2 text-xs text-slate-400">{ru ? "Нет подтверждённых локальных экстремумов на нужной стороне цены." : "No confirmed local pivots on the required side of price."}</p>}
          </div>
          {highlighted && <div className="mt-3 rounded-xl border border-indigo-400/20 bg-indigo-400/[.06] p-4 text-xs leading-6 text-slate-300">
            <strong className="block pb-1 text-slate-100">{ru ? "Почему здесь уровень?" : "Why is this level here?"}</strong>
            {ru ? "Группировка " : "Cluster of "}{highlighted.touches}{ru ? " подтверждённых локальных экстремумов из биржевых свечей. Первый: " : " confirmed local pivots from exchange candles. First: "}
            {timeLabel(highlighted.firstTime, ru)}. {ru ? "Последний: " : "Latest: "}{timeLabel(highlighted.lastTime, ru)}.
            {highlighted.touches < 2 ? (ru ? " Одно касание — слабое подтверждение." : " Single pivot — weak evidence.") : ""}
          </div>}
        </>}
      </section>
      <aside className="space-y-4">
        <section className="rounded-[24px] border border-white/10 bg-[#101726] p-5 sm:p-6">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[.16em] text-[#c2bafb]"><Waves size={16}/> Auto Fibonacci</div>
          {ready && result.swing ? <>
            <p className="text-xs leading-6 text-slate-400">{ru ? "Последний наблюдаемый диапазон 90 свечей: от " : "Observed 90-bar range from "}
              {fmt(result.swing.startPrice)} {ru ? "до" : "to"} {fmt(result.swing.endPrice)}.
            </p>
            <div className="mt-3 divide-y divide-white/[.06]">
              {result.fibonacci.map((fib) => <div key={fib.ratio} className="flex justify-between py-2.5 text-xs">
                <span className="text-slate-400">{(fib.ratio * 100).toFixed(1)}%</span><span className="font-mono text-slate-100">{fmt(fib.price)}</span>
              </div>)}
            </div>
          </> : <p className="text-xs leading-6 text-slate-400">{ru ? "Нужны проверенные свежие свечи." : "Verified fresh candles are required."}</p>}
        </section>
        <section className="rounded-[24px] border border-white/10 bg-[#101726] p-5 sm:p-6">
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[.16em] text-[#c2bafb]"><ShieldAlert size={16}/> VETO / SAFETY</div>
          <p className="text-xs leading-6 text-slate-400">{ru ?
            "Графический анализ отделён от Decision Engine. Уровни, RSI, EMA и Fibonacci сами по себе не создают ENTER, EXIT, вероятности успеха или разрешение на реальную торговлю." :
            "Chart research is separate from the Decision Engine. Levels, RSI, EMA and Fibonacci do not generate ENTER, EXIT, a win probability or live trading permission."}</p>
          <Link to="/markets" className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-[#ccc5ff]">{ru ? "Открыть рыночное evidence" : "Open market evidence"} <ArrowUpRight size={14}/></Link>
        </section>
      </aside>
    </div>
  </main>;
}
