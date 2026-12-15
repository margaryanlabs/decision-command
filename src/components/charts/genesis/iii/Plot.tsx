import {CaseMarks,type CaseLayer} from "./ChartDialogue";
import { useState, useRef, useMemo, useEffect } from "react";
import {
  Minus,
  Plus,
  ChevronLeft,
  ChevronRight,
  Scan,
  Layers,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { analyzeAutoChart } from "@/domain/auto-chart-analysis";
import { analyzeChartStructure } from "@/domain/veto-charts-structure";
import { projectLandingSnapshot } from "@/domain/veto-landing-market";
import { archive, days, initial, lowLevel, highLevel, type Range } from "./archive";
import { Choices, Action } from "./shared";
import { useG, price, clock, historical } from "./context";

type Options = {
  marks?:CaseLayer;
  cut?: number;
  mode?: "terminal" | "copilot" | "decision" | "device" | "daily";
  scenario?: number;
  range?: Range;
  setRange?: (r: Range) => void;
  inspect?: number;
  onAsk?: () => void;
};
const clamp = (i: number, max: number) => Math.max(0, Math.min(max, i));
const up = "#51c3a1",
  down = "#e06d75";

export default function Plot({
  marks: commandMarks,
  cut = initial,
  mode = "terminal",
  range,
  setRange,
  scenario,
  inspect,
  onAsk,
}: Options) {
  const { t } = useG();
  const terminal = mode === "terminal",
    decision = mode === "decision",
    compact = mode === "device" || mode === "daily";
  const [frame, timeframe] = useState(mode === "daily" ? 1 : 0);
  const [lens, setLens] = useState(terminal ? 1 : 0);
  const [layers, showLayers] = useState(false);
  const [volume, setVolume] = useState(true),
    [levels, setLevels] = useState(true),
    [swings, setSwings] = useState(true);
  const [width, size] = useState(960);
  const [offset, shift] = useState(0);
  const [count, zoom] = useState(commandMarks && (commandMarks.average || commandMarks.objects.length) ? cut+1 : 0);
  const [pin, select] = useState<number | null>(null);
  const [hover, point] = useState<number | null>(null);
  const [selecting, start] = useState(false);
  const [anchor, setAnchor] = useState<number | null>(null);
  const [expanded, expand] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; offset: number; index: number } | null>(null);
  const daily = frame === 1;
  const all = useMemo(() => {
    const bars = archive.slice(0, cut + 1);
    return daily ? days(bars) : bars;
  }, [cut, daily]);
  const end =
    all.length -
    Math.min(offset, Math.max(0, all.length - (count || (width < 510 ? 25 : terminal ? 64 : 46))));
  const length = Math.min(
    all.length,
    count || (width < 510 ? 25 : compact ? 40 : terminal ? 64 : 46),
  );
  const begin = Math.max(0, end - length);
  const rows = useMemo(() => all.slice(begin, end), [all, begin, end]);
  const last = rows.at(-1)!;
  const analysis = useMemo(
    () => analyzeAutoChart(all, daily ? "1d" : "4h", all.at(-1)!.closeTime + 1),
    [all, daily],
  );
  const structure = useMemo(() => analyzeChartStructure(analysis), [analysis]);
  const plot = useMemo(
    () =>
      projectLandingSnapshot({
        market: "BTC",
        kind: "archive",
        frame: daily ? "1D" : "4H",
        rows,
        observedAt: last.closeTime + 1,
        analysis,
      }),
    [rows, daily, last, analysis],
  );
  // A shared selection takes precedence over a local hover/pin in a different scene.
  const target = inspect ?? (daily ? pin : (range?.[1] ?? pin));
  const chosen = range?.[1];
  useEffect(() => {
    if (mode !== "copilot" || chosen === undefined) return;
    shift((n) =>
      chosen < all.length - n - length || chosen >= all.length - n
        ? clamp(all.length - chosen - 1 - Math.floor(length / 3), all.length - length)
        : n,
    );
  }, [chosen, length, mode, all.length]);
  const selected = target != null && target >= begin && target < end ? target : end - 1;
  const active = hover ?? selected;
  const bar = all[active] ?? last;
  const label = clock(bar.closeTime);
  const at = all[selected] ?? last;
  const hasLevels = !daily && (decision || (lens > 0 && levels));
  const horizontal = width - 64;
  const dx = horizontal / rows.length;
  const x = (i: number) => (i - begin + 0.5) * dx;
  const surface = useRef<SVGSVGElement>(null);
  const [height, setHeight] = useState(400);
  const axis = height - 26;
  const h = axis - (volume ? 78 : 20);
  const y = (p: number) => 10 + (1 - plot.toPlot(p) / 100) * h;
  const localIndex = (e: React.PointerEvent<SVGSVGElement>) =>
    begin +
    clamp(
      Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left) / dx),
      rows.length - 1,
    );

  useEffect(() => {
    const host = ref.current!;
    const observer = new ResizeObserver(() => {
      size(host.clientWidth);
      if (surface.current) setHeight(Math.max(250, surface.current.clientHeight));
    });
    observer.observe(surface.current!);
    observer.observe(host);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!expanded) return;
    const host = ref.current!,
      previous = document.body.style.overflow;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") expand(false);
    };
    const siblings: Element[] = [];
    for (let el: Element | null = host; el && el !== document.body; el = el.parentElement)
      for (const other of el.parentElement?.children ?? [])
        if (el !== other && !other.hasAttribute("inert")) {
          other.setAttribute("inert", "");
          siblings.push(other);
        }
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", key);
      siblings.forEach((n) => n.removeAttribute("inert"));
    };
  }, [expanded]);
  function pan(n: number) {
    shift(clamp(n, all.length - length));
    point(null);
    select(null);
  }
  function reset() {
    pan(0);
    zoom(0);
    start(false);
    setAnchor(null);
  }
  function pick(i: number) {
    if (selecting && setRange) {
      if (anchor === null) {
        setAnchor(i);
        setRange([i, i]);
      } else {
        setRange([Math.min(anchor, i), Math.max(anchor, i)]);
        start(false);
        setAnchor(null);
      }
    } else {
      select(i);
      if (!daily) setRange?.([i, i]);
    }
  }
  const tools = [
    [t("Earlier", "Раньше"), ChevronLeft, () => pan(offset + 5), offset >= all.length - length],
    [t("Later", "Позже"), ChevronRight, () => pan(offset - 5), offset === 0],
    [
      t("Zoom in", "Приблизить"),
      Plus,
      () => {
        zoom(Math.max(10, length - 10));
        select(null);
      },
      length <= 10,
    ],
    [
      t("Zoom out", "Отдалить"),
      Minus,
      () => {
        zoom(Math.min(all.length, length + 10));
        shift(clamp(offset, all.length - length - 10));
        select(null);
      },
      length === all.length,
    ],
    [
      t("Fit range", "Весь период"),
      Scan,
      () => {
        reset();
        zoom(all.length);
      },
      false,
    ],
  ] as const;
  const support = lowLevel ?? 0;
  const marks = structure.swings.filter(
    (s) => s.index >= begin && s.index < end && s.label[0] !== "E",
  );
  const closeY = y(last.close);
  const r = range && range[1] >= begin && range[0] < end && !daily ? range : null;
  return (
    <div
      className={"g-chart" + (expanded ? " g-expanded" : "")}
      ref={ref}
      data-frame={daily ? "1D" : "4H"}
    >
      <div className="g-tools">
        <b>
          BTC <span>/ USD</span>
        </b>
        {terminal ? (
          <>
            <Choices
              name={t("Timeframe", "Интервал")}
              items={["4H", "1D"]}
              value={frame}
              select={(i) => {
                timeframe(i);
                reset();
                setLens(i ? 0 : 1);
                showLayers(false);
              }}
            />
            {!daily && (
              <Choices
                name={t("Chart mode", "Режим графика")}
                items={[t("Price", "Цена"), t("Structure", "Структура"), t("Research", "Анализ")]}
                value={lens}
                select={setLens}
              />
            )}
            <button
              aria-label={t("Layers", "Слои")}
              title={t("Layers", "Слои")}
              aria-expanded={layers}
              onClick={() => showLayers(!layers)}
            >
              <Layers size={18} />
            </button>
            <button
              aria-label={
                expanded ? t("Exit expanded view", "Свернуть") : t("Expand chart", "Развернуть")
              }
              onClick={() => expand(!expanded)}
            >
              {expanded ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
            </button>
          </>
        ) : (
          <span>Hyperliquid · {daily ? "1D" : "4H"}</span>
        )}
      </div>
      {layers && (
        <div className="g-tools g-layers">
          <label>
            <input type="checkbox" checked={volume} onChange={() => setVolume(!volume)} />
            {t("Volume", "Объём")}
          </label>
          {lens > 0 && (
            <>
              <label>
                <input type="checkbox" checked={levels} onChange={() => setLevels(!levels)} />
                {t("Levels", "Уровни")}
              </label>
              <label>
                <input type="checkbox" checked={swings} onChange={() => setSwings(!swings)} />
                {t("Swings & breaks", "Экстремумы и пробои")}
              </label>
            </>
          )}
        </div>
      )}
      <div className="g-quotes" aria-live="polite">
        <span>{label}</span>
        {hasLevels && (
          <span>
            {t("Support", "Поддержка")} {price(support)} · {t("Resistance", "Сопротивление")}{" "}
            {price(highLevel!)}
          </span>
        )}
        <span>
          O {price(bar.open)} · H {price(bar.high)} · L {price(bar.low)} · C {price(bar.close)}
        </span>
      </div>
      <svg
        ref={surface}
        className="g-plot"
        role="slider"
        aria-label={t(
          "Candle inspector. Arrows to move, Enter to select",
          "Инспектор свечей. Стрелки для перемещения, Enter для выбора",
        )}
        aria-valuemin={begin + 1}
        aria-valuemax={end}
        aria-valuenow={clamp(active - begin, end - begin - 1) + begin + 1}
        aria-valuetext={label + " · " + price(bar.close)}
        tabIndex={0}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            pick(active);
            return;
          }
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
          e.preventDefault();
          const index =
            e.key === "Home"
              ? begin
              : e.key === "End"
                ? end - 1
                : begin + clamp(active - begin + (e.key === "ArrowLeft" ? -1 : 1), length - 1);
          point(index);
          select(index);
          if (!selecting && !daily) setRange?.([index, index]);
        }}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          drag.current = { x: e.clientX, offset, index: localIndex(e) };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const i = localIndex(e);
          const d = drag.current;
          if (d && !selecting && !compact && !decision && Math.abs(e.clientX - d.x) > 5) {
            pan(d.offset - Math.round((e.clientX - d.x) / dx));
            return;
          }
          point(i);
          if (d && selecting && setRange) setRange([Math.min(i, d.index), Math.max(i, d.index)]);
        }}
        onPointerUp={(e) => {
          if (!e.isPrimary) return;
          const d = drag.current;
          drag.current = null;
          if (!d) return;
          const i = localIndex(e);
          if (selecting && setRange && i !== d.index) {
            setRange([Math.min(i, d.index), Math.max(i, d.index)]);
            start(false);
            setAnchor(null);
            select(null);
          } else if (Math.abs(e.clientX - d.x) < 6) pick(i);
          point(null);
        }}
        onPointerCancel={() => {
          drag.current = null;
          point(null);
        }}
        onPointerLeave={() => point(null)}
      >
        {Array.from({ length: 6 }, (_, i) => {
          const py = 10 + (h * i) / 5;
          return (
            <g key={i}>
              <path d={`M0 ${py}H${horizontal}`} stroke="#24252a" />
              <text x={horizontal + 7} y={py + 4}>
                {price(Math.round(plot.toPrice(100 - i * 20)))}
              </text>
            </g>
          );
        })}
        {rows.map(
          (c, i) =>
            i % Math.ceil(rows.length / (width < 500 ? 3 : 7)) === 0 && (
              <g key={c.openTime}>
                <path d={`M${x(begin + i)} 0V${axis}`} stroke="#1c1d21" />
                <text x={Math.max(3, x(begin + i) - 12)} y={height - 6}>
                  {clock(c.closeTime).slice(5, 10)}
                  {length <= 24 && !daily ? " " + clock(c.closeTime).slice(11, 13) + "h" : ""}
                </text>
              </g>
            ),
        )}
        {hasLevels &&
          [support, highLevel].map((p, i) => {
            if (!p || p < plot.floor || p > plot.ceiling) return null;
            const py = y(p);
            return (
              <g key={p}>
                <rect y={py - 6} width={horizontal} height="12" fill="#b6c0ce" opacity=".08" />
                <path d={`M0 ${py}H${horizontal}`} stroke="#9aa1ab" strokeDasharray="4 5" />
              </g>
            );
          })}
        {commandMarks && <CaseMarks value={commandMarks} x={x} y={y} begin={begin} end={end} width={horizontal}/>}
        {scenario !== undefined && (
          <rect
            x={horizontal * 0.68}
            y={scenario === 2 ? 10 : scenario === 1 ? y(support) - 11 : y(support)}
            width={horizontal * 0.32}
            height={scenario === 1 ? 22 : scenario === 2 ? y(support) - 10 : 10 + h - y(support)}
            fill={["#c1c9db", "#9497a3", "#a02d46"][scenario]}
            opacity=".19"
          />
        )}
        {r && (
          <rect
            x={Math.max(0, x(r[0]) - dx / 2)}
            y="0"
            width={dx * (Math.min(end - 1, r[1]) - Math.max(begin, r[0]) + 1)}
            height={axis}
            fill="#9ba7be"
            opacity=".18"
          />
        )}
        {rows.map((c, i) => {
          const cx = x(i + begin),
            color = c.close >= c.open ? up : down;
          const v = plot.candles[i]!.volume;
          return (
            <g key={c.closeTime} fill={color}>
              <line
                x1={cx}
                x2={cx}
                y1={y(c.high)}
                y2={y(c.low)}
                stroke={color}
                strokeWidth="1.25"
              />
              <rect
                x={cx - dx * 0.31}
                y={y(Math.max(c.open, c.close))}
                width={dx * 0.62}
                height={Math.max(1.6, Math.abs(y(c.open) - y(c.close)))}
              />
              {volume && (
                <rect x={cx - dx * 0.35} y={axis - v} width={dx * 0.7} height={v} opacity=".46" />
              )}
            </g>
          );
        })}
        {hasLevels && swings && !decision && (
          <g>
            {marks.map((s) => (
              <text
                className="g-swing"
                key={s.index + s.kind}
                textAnchor="middle"
                x={x(s.index)}
                y={y(s.price) + (s.kind === "high" ? -12 : 18)}
              >
                {s.label}
              </text>
            ))}
            {structure.events
              .filter((e) => e.kind.startsWith("BOS") && e.index >= begin && e.index < end)
              .map((e) => (
                <g key={e.index} stroke="#bbb">
                  <path
                    d={`M${Math.max(0, x(e.brokenPivot.index))} ${y(e.brokenPivot.price)}H${x(e.index)}`}
                    strokeDasharray="3 3"
                  />
                  <text x={x(e.index)} y={y(e.close) + 36} className="g-swing">
                    BOS
                  </text>
                </g>
              ))}
          </g>
        )}
        <path
          d={`M0 ${closeY}H${horizontal}`}
          stroke={last.close >= last.open ? up : down}
          strokeDasharray="2 4"
        />
        <rect
          x={horizontal}
          y={closeY - 12}
          width={64}
          height={24}
          fill={last.close >= last.open ? up : down}
        />
        <text x={horizontal + 6} y={closeY + 4} style={{ fill: "#0a0a0c" }}>
          {price(last.close)}
        </text>
        {active >= begin && active < end && (
          <g>
            <path
              stroke="#e0e0e5"
              strokeDasharray="4 4"
              opacity=".7"
              d={`M${x(active)} 0V${axis}M0 ${y(bar.close)}H${horizontal}`}
            />
            <circle cx={x(active)} cy={y(bar.close)} r="4" fill="#fff" />
          </g>
        )}
      </svg>
      {lens === 2 && (
        <div className="g-research-note">
          {t("Evidence pin", "Метка данных")} · {clock(at.closeTime)} · {price(at.close)} USD.{" "}
          {t("A break requires two closes below", "Пробой требует двух закрытий ниже")}{" "}
          {price(support)}.{" "}
          <a href="#decisions" onClick={() => expand(false)}>
            {t("Test the rule", "Проверить условие")} →
          </a>
        </div>
      )}
      {!compact && !decision && (
        <div className="g-tools g-zoom">
          {tools.map(([label, Icon, click, disabled]) => (
            <button
              key={label}
              aria-label={label}
              title={label}
              disabled={disabled}
              onClick={click}
            >
              <Icon size={16} />
            </button>
          ))}
          {setRange && !daily && (
            <button
              aria-pressed={selecting}
              onClick={() => {
                select(null);
                start(!selecting);
                setAnchor(null);
                if (!selecting) setRange([Math.max(begin, end - 7), end - 1]);
              }}
            >
              {selecting
                ? t("Cancel selection", "Отменить выделение")
                : t("Select Range", "Выбрать участок")}
            </button>
          )}
          {onAsk && range && (
            <button className="g-ask" onClick={onAsk}>
              {t("Ask VETO", "Спросить VETO")} ↗
            </button>
          )}
        </div>
      )}
      {selecting && (
        <p role="status">
          {t(
            "Drag or select two candles to set the range.",
            "Проведите по графику или выберите две свечи.",
          )}
        </p>
      )}
      {terminal && (
        <div className="g-source">
          <span>
            Hyperliquid · BTC-PERP · {t("Archive", "Архив")} ·{" "}
            {clock(rows[0]!.openTime - 1).slice(0, 10)} — {clock(last.closeTime).slice(0, 10)}
            {daily ? t(" · Complete UTC days only", " · Только полные сутки UTC") : ""}
          </span>
          <Action plain href={historical(at.closeTime, daily)}>
            {t("Try Terminal", "Открыть терминал")}
          </Action>
        </div>
      )}
    </div>
  );
}
