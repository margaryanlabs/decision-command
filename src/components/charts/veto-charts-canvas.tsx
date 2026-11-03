import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import type { AutoChartResult } from "@/domain/auto-chart-analysis";
import type {
  ChartIntelligenceObject,
  ChartScenario,
  ChartPoint,
  ManualChartObject,
} from "@/domain/veto-charts-workspace";

export type ChartViewport = { bars: number; endTime: number | null };
export type ChartDrawingTool = "cursor" | "horizontal" | "line";
const fmt = (v: number) =>
  new Intl.NumberFormat("en-US", { maximumFractionDigits: v < 10 ? 4 : 2 }).format(v);
const time = (v: number, ru: boolean) =>
  new Date(v).toLocaleString(ru ? "ru-RU" : "en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
export function VetoChartsCanvas({
  result,
  objects,
  scenario,
  selectedId,
  onSelect,
  viewport,
  onViewport,
  ema,
  drawings,
  tool,
  onDraw,
  onSelectDrawing,
  selectedDrawingId,
  ru,
  status,
}: {
  result: AutoChartResult;
  objects: ChartIntelligenceObject[];
  scenario: ChartScenario | null;
  selectedId: string | null;
  onSelect: (object: ChartIntelligenceObject) => void;
  viewport: ChartViewport;
  onViewport: (view: ChartViewport) => void;
  ema: boolean;
  drawings: ManualChartObject[];
  tool: ChartDrawingTool;
  onDraw: (anchors: ChartPoint[]) => void;
  onSelectDrawing: (id: string) => void;
  selectedDrawingId: string | null;
  ru: boolean;
  status: string;
}) {
  const host = useRef<HTMLDivElement>(null),
    svg = useRef<SVGSVGElement>(null);
  const [width, setWidth] = useState(1000);
  const [crosshair, setCrosshair] = useState<{ index: number; price: number } | null>(null);
  const [draft, setDraft] = useState<ChartPoint | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef<{
    x: number;
    end: number;
    bars: number;
    distance: number;
    moved: boolean;
    objectId: string | null;
    manualId: string | null;
  } | null>(null);
  const clip = useId().replaceAll(":", "");
  const rows = result.rows;
  const mobile = width < 600,
    height = mobile ? 450 : Math.min(720, Math.max(500, Math.round(width * 0.52)));
  useEffect(() => {
    const node = host.current;
    if (!node) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) setWidth(Math.max(280, Math.floor(entry.contentRect.width)));
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const firstOpenTime = rows[0]?.openTime;
  useEffect(() => {
    setDraft(null);
    setCrosshair(null);
    pointers.current.clear();
    drag.current = null;
  }, [firstOpenTime, tool]);
  const g = useMemo(() => {
    if (rows.length < 2) return null;
    const left = 12,
      right = width - (mobile ? 72 : 88),
      top = 18,
      bottom = height - 108,
      volumeTop = height - 85,
      volumeBottom = height - 30;
    const requestedEnd =
      viewport.endTime == null
        ? rows.length - 1
        : rows.reduce((last, c, i) => (c.closeTime <= viewport.endTime! ? i : last), -1);
    const end = Math.max(1, Math.min(rows.length - 1, requestedEnd < 0 ? 1 : requestedEnd));
    const count = Math.max(2, Math.min(viewport.bars, end + 1));
    const start = end - count + 1,
      visible = rows.slice(start, end + 1);
    const prices = visible.flatMap((c) => [c.low, c.high]);
    const min = Math.min(...prices),
      max = Math.max(...prices),
      span = Math.max(max - min, max * 0.002);
    const low = min - span * 0.12,
      high = max + span * 0.12;
    const dx = (right - left) / count;
    const x = (index: number) => left + (index - start + 0.5) * dx;
    const indexAt = (xx: number) =>
      Math.max(start, Math.min(end, start + Math.floor((xx - left) / dx)));
    const y = (price: number) => top + ((high - price) / (high - low)) * (bottom - top);
    const priceAt = (yy: number) => high - ((yy - top) / (bottom - top)) * (high - low);
    const spanMs = rows[1]!.closeTime - rows[0]!.closeTime;
    const xt = (t: number) => x((t - rows[0]!.closeTime) / spanMs);
    return {
      left,
      right,
      top,
      bottom,
      volumeTop,
      volumeBottom,
      start,
      end,
      count,
      visible,
      low,
      high,
      x,
      y,
      xt,
      indexAt,
      priceAt,
      dx,
    };
  }, [rows, viewport, width, mobile, height]);
  const stateRef = useRef({ g, viewport, onViewport, rows });
  stateRef.current = { g, viewport, onViewport, rows };
  const hasGeometry = Boolean(g);
  useEffect(() => {
    const node = svg.current;
    if (!node) return;
    const wheel = (e: WheelEvent) => {
      const { g: current, viewport: view, onViewport: update, rows: candles } = stateRef.current;
      if (!current) return;
      e.preventDefault();
      const ratio = Math.max(
        0,
        Math.min(
          1,
          (e.clientX - node.getBoundingClientRect().left - current.left) /
            (current.right - current.left),
        ),
      );
      const count = Math.max(
        12,
        Math.min(240, Math.round(view.bars * (e.deltaY > 0 ? 1.15 : 0.87))),
      );
      const end = Math.max(
        1,
        Math.min(
          candles.length - 1,
          Math.round(current.end + (count - current.count) * (1 - ratio)),
        ),
      );
      update({ bars: count, endTime: end === candles.length - 1 ? null : candles[end]!.closeTime });
    };
    node.addEventListener("wheel", wheel, { passive: false });
    return () => node.removeEventListener("wheel", wheel);
  }, [hasGeometry]);
  function coordinates(event: ReactPointerEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) * width) / rect.width,
      y: ((event.clientY - rect.top) * height) / rect.height,
    };
  }
  function down(event: ReactPointerEvent<SVGSVGElement>) {
    if (!g || event.button !== 0) return;
    const position = coordinates(event);
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, position);
    const pair = [...pointers.current.values()];
    drag.current = {
      x: position.x,
      end: g.end,
      bars: viewport.bars,
      distance:
        pair.length === 2 ? Math.hypot(pair[0]!.x - pair[1]!.x, pair[0]!.y - pair[1]!.y) : 0,
      moved: false,
      objectId:
        (event.target as Element).closest("[data-object-id]")?.getAttribute("data-object-id") ??
        null,
      manualId:
        (event.target as Element).closest("[data-manual-id]")?.getAttribute("data-manual-id") ??
        null,
    };
  }
  function move(event: ReactPointerEvent<SVGSVGElement>) {
    if (!g) return;
    const p = coordinates(event),
      index = g.indexAt(p.x);
    setCrosshair({ index, price: g.priceAt(Math.max(g.top, Math.min(g.bottom, p.y))) });
    if (!pointers.current.has(event.pointerId) || !drag.current) return;
    pointers.current.set(event.pointerId, p);
    const pair = [...pointers.current.values()],
      initial = drag.current;
    if (pair.length === 2 && initial.distance > 0) {
      const distance = Math.hypot(pair[0]!.x - pair[1]!.x, pair[0]!.y - pair[1]!.y);
      const bars = Math.max(
        12,
        Math.min(240, Math.round((initial.bars * initial.distance) / Math.max(8, distance))),
      );
      onViewport({ bars, endTime: rows[initial.end]!.closeTime });
      initial.moved = true;
    } else if (tool === "cursor" && Math.abs(p.x - initial.x) > 4) {
      const end = Math.max(
        1,
        Math.min(rows.length - 1, initial.end - Math.round((p.x - initial.x) / g.dx)),
      );
      onViewport({
        bars: initial.bars,
        endTime: end === rows.length - 1 ? null : rows[end]!.closeTime,
      });
      initial.moved = true;
    }
  }
  function up(event: ReactPointerEvent<SVGSVGElement>) {
    if (!g) return;
    const p = coordinates(event),
      active = drag.current;
    if (active && !active.moved && pointers.current.size === 1 && tool === "cursor") {
      const object = objects.find((o) => o.id === active.objectId);
      if (object) onSelect(object);
      else if (active.manualId) onSelectDrawing(active.manualId);
    }
    if (
      active &&
      !active.moved &&
      pointers.current.size === 1 &&
      tool !== "cursor" &&
      p.y < g.bottom &&
      p.y > g.top &&
      p.x < g.right
    ) {
      const anchor = { time: rows[g.indexAt(p.x)]!.closeTime, price: g.priceAt(p.y) };
      if (tool === "horizontal") onDraw([anchor]);
      else if (draft) {
        if (anchor.time !== draft.time) {
          onDraw([draft, anchor]);
          setDraft(null);
        }
      } else setDraft(anchor);
    }
    pointers.current.delete(event.pointerId);
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    drag.current = null;
  }
  const maxVolume = g ? Math.max(...g.visible.map((v) => v.volume), 1) : 1;
  const hovered = (crosshair && rows[crosshair.index]) || rows.at(-1);
  return (
    <div
      ref={host}
      className="v10-canvas"
      data-bars={viewport.bars}
      data-end={viewport.endTime ?? "latest"}
    >
      <div className="v10-ohlcv" aria-live="off">
        <span>{hovered ? time(hovered.closeTime, ru) + " UTC" : "OHLCV"}</span>
        {hovered && (
          <>
            <span>
              O <b>{fmt(hovered.open)}</b>
            </span>
            <span>
              H <b>{fmt(hovered.high)}</b>
            </span>
            <span>
              L <b>{fmt(hovered.low)}</b>
            </span>
            <span>
              C <b>{fmt(hovered.close)}</b>
            </span>
            <span>
              V <b>{fmt(hovered.volume)}</b>
            </span>
          </>
        )}
      </div>
      {!g ? (
        <div className="v10-data-empty" role="status">
          <span className="v10-empty-mark">∅</span>
          <strong>{status}</strong>
          <p>
            {ru
              ? "Ожидаем проверенные закрытые свечи Hyperliquid."
              : "Waiting for verified Hyperliquid closed candles."}
          </p>
          <small>
            {ru
              ? "История не подставляется при ошибке источника."
              : "Missing source history is never substituted."}
          </small>
        </div>
      ) : (
        <svg
          ref={svg}
          viewBox={`0 0 ${width} ${height}`}
          width={width}
          height={height}
          className={`v10-chart-svg v10-tool-${tool}`}
          role="group"
          tabIndex={0}
          aria-label={
            ru
              ? "Свечной график. Стрелки — свечи; плюс и минус — масштаб; Home — последняя свеча."
              : "Candlestick chart. Arrows: candles; plus/minus: zoom; Home: latest."
          }
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={(event) => {
            pointers.current.delete(event.pointerId);
            drag.current = null;
          }}
          onPointerLeave={() => {
            if (!pointers.current.size) setCrosshair(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
              event.preventDefault();
              const index = Math.max(
                g.start,
                Math.min(g.end, (crosshair?.index ?? g.end) + (event.key === "ArrowLeft" ? -1 : 1)),
              );
              setCrosshair({ index, price: rows[index]!.close });
            } else if (["+", "=", "-"].includes(event.key)) {
              event.preventDefault();
              onViewport({
                ...viewport,
                bars: Math.max(
                  12,
                  Math.min(240, Math.round(viewport.bars * (event.key === "-" ? 1.2 : 0.8))),
                ),
              });
            } else if (event.key === "Home") {
              event.preventDefault();
              onViewport({ ...viewport, endTime: null });
            } else if (event.key === "Escape") setDraft(null);
          }}
        >
          <defs>
            <clipPath id={clip}>
              <rect x={g.left} y={g.top} width={g.right - g.left} height={g.bottom - g.top} />
            </clipPath>
            <clipPath id={`${clip}vol`}>
              <rect
                x={g.left}
                y={g.volumeTop}
                width={g.right - g.left}
                height={g.volumeBottom - g.volumeTop}
              />
            </clipPath>
          </defs>
          {Array.from({ length: 5 }, (_, i) => {
            const price = g.high - ((g.high - g.low) * i) / 4;
            return (
              <g key={i}>
                <line
                  x1={g.left}
                  x2={g.right}
                  y1={g.y(price)}
                  y2={g.y(price)}
                  className="v10-grid"
                />
                <text x={g.right + 8} y={g.y(price) + 4} className="v10-axis">
                  {fmt(price)}
                </text>
              </g>
            );
          })}
          {Array.from({ length: mobile ? 3 : 6 }, (_, i) => {
            const index = g.start + Math.round((i * (g.count - 1)) / (mobile ? 2 : 5));
            return (
              <g key={i}>
                <line
                  x1={g.x(index)}
                  x2={g.x(index)}
                  y1={g.top}
                  y2={g.volumeBottom}
                  className="v10-grid"
                />
                <text x={g.x(index)} y={height - 8} textAnchor="middle" className="v10-axis">
                  {new Date(rows[index]!.closeTime).toLocaleDateString(ru ? "ru-RU" : "en-US", {
                    timeZone: "UTC",
                    month: "short",
                    day: "numeric",
                  })}
                </text>
              </g>
            );
          })}
          <g clipPath={`url(#${clip})`}>
            {g.visible.map((c, j) => {
              const i = g.start + j,
                color = c.close >= c.open ? "#33B89D" : "#bd777c",
                barWidth = Math.max(1, Math.min(12, g.dx * 0.62));
              return (
                <g key={c.openTime} data-candle={c.closeTime}>
                  <line x1={g.x(i)} x2={g.x(i)} y1={g.y(c.high)} y2={g.y(c.low)} stroke={color} />
                  <rect
                    x={g.x(i) - barWidth / 2}
                    y={g.y(Math.max(c.open, c.close))}
                    width={barWidth}
                    height={Math.max(1, Math.abs(g.y(c.open) - g.y(c.close)))}
                    fill={color}
                  />
                </g>
              );
            })}
            {ema &&
              [result.ema20, result.ema50].map((values, i) => (
                <path
                  key={i}
                  d={values
                    .slice(g.start, g.end + 1)
                    .map((p, j) =>
                      p == null
                        ? ""
                        : `${j === 0 || values[g.start + j - 1] == null ? "M" : "L"}${g.x(g.start + j)} ${g.y(p)}`,
                    )
                    .join(" ")}
                  stroke={i ? "#E1AA59" : "#a5b4c7"}
                  fill="none"
                  strokeWidth="1.3"
                  opacity=".8"
                />
              ))}
            {objects.map((object) => {
              const geo = object.geometry,
                active = selectedId === object.id;
              const color =
                geo.kind === "zone" || geo.kind === "line"
                  ? geo.side === "support"
                    ? "#7cac9f"
                    : "#c9a195"
                  : geo.kind === "fibonacci"
                    ? "#E1AA59"
                    : "#b0bdcf";
              const hit = { stroke: "transparent", strokeWidth: 22 };
              return (
                <g
                  key={object.id}
                  data-object-id={object.id}
                  data-object-type={object.type}
                  className={`v10-object${active ? " selected" : ""}`}
                  opacity={selectedId && !active ? 0.23 : 1}
                  role="button"
                  tabIndex={0}
                  aria-label={`${object.type} ${object.id}`}
                  aria-pressed={active}
                  onClick={(event) => {
                    event.stopPropagation();
                    onSelect(object);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      event.stopPropagation();
                      onSelect(object);
                    }
                  }}
                >
                  {geo.kind === "zone" && (
                    <>
                      <rect
                        x={g.left}
                        width={g.right - g.left}
                        y={g.y(geo.upper)}
                        height={Math.max(2, g.y(geo.lower) - g.y(geo.upper))}
                        fill={color}
                        opacity={active ? 0.13 : 0.05}
                      />
                      <line
                        x1={g.left}
                        x2={g.right}
                        y1={g.y(geo.price)}
                        y2={g.y(geo.price)}
                        {...hit}
                      />
                      <line
                        x1={g.left}
                        x2={g.right}
                        y1={g.y(geo.price)}
                        y2={g.y(geo.price)}
                        stroke={color}
                        strokeWidth={active ? 2 : 1}
                        strokeDasharray="4 5"
                      />
                      <text
                        x={g.left + 4}
                        y={g.y(geo.price) - 5}
                        fill={color}
                        className="v10-annotation"
                      >
                        {geo.side === "support" ? "S" : "R"} · {fmt(geo.price)}
                      </text>
                    </>
                  )}
                  {(geo.kind === "line" || geo.kind === "break") && (
                    <>
                      <line
                        x1={g.xt(geo.from.time)}
                        x2={g.xt(geo.to.time)}
                        y1={g.y(geo.from.price)}
                        y2={g.y(geo.kind === "break" ? geo.from.price : geo.to.price)}
                        {...hit}
                      />
                      <line
                        x1={g.xt(geo.from.time)}
                        x2={g.xt(geo.to.time)}
                        y1={g.y(geo.from.price)}
                        y2={g.y(geo.kind === "break" ? geo.from.price : geo.to.price)}
                        stroke={color}
                        strokeWidth={active ? 2 : 1.3}
                        strokeDasharray={
                          object.state === "BROKEN" || geo.kind === "break" ? "5 4" : undefined
                        }
                      />
                      {geo.kind === "break" && (
                        <>
                          <circle
                            cx={g.xt(geo.to.time)}
                            cy={g.y(geo.to.price)}
                            r="5"
                            fill="#080A0D"
                            stroke={color}
                          />
                          <text
                            x={
                              g.xt(geo.to.time) > g.right - 60
                                ? g.xt(geo.to.time) - 7
                                : g.xt(geo.to.time) + 6
                            }
                            textAnchor={g.xt(geo.to.time) > g.right - 60 ? "end" : "start"}
                            y={g.y(geo.to.price) - 10}
                            fill={color}
                            className="v10-annotation"
                          >
                            {geo.label}
                          </text>
                        </>
                      )}
                    </>
                  )}
                  {geo.kind === "point" && (
                    <>
                      <circle
                        cx={g.xt(geo.point.time)}
                        cy={g.y(geo.point.price)}
                        r="13"
                        fill="transparent"
                      />
                      <circle
                        cx={g.xt(geo.point.time)}
                        cy={g.y(geo.point.price)}
                        r="3"
                        fill={color}
                      />
                      <text
                        x={g.xt(geo.point.time)}
                        y={g.y(geo.point.price) - 10}
                        textAnchor="middle"
                        fill={color}
                        className="v10-annotation"
                      >
                        {geo.label}
                      </text>
                    </>
                  )}
                  {geo.kind === "fibonacci" &&
                    geo.levels.map((f) => (
                      <g key={f.ratio}>
                        <line
                          x1={g.xt(geo.from.time)}
                          x2={g.right}
                          y1={g.y(f.price)}
                          y2={g.y(f.price)}
                          {...hit}
                        />
                        <line
                          x1={g.xt(geo.from.time)}
                          x2={g.right}
                          y1={g.y(f.price)}
                          y2={g.y(f.price)}
                          stroke={color}
                          opacity=".6"
                          strokeDasharray="2 7"
                        />
                        <text
                          x={g.right - 3}
                          y={g.y(f.price) - 4}
                          textAnchor="end"
                          fill={color}
                          className="v10-annotation"
                        >
                          FIB {(f.ratio * 100).toFixed(1)}
                        </text>
                      </g>
                    ))}
                  {(active || geo.kind === "line") &&
                    object.anchors.map((p, i) => (
                      <circle
                        key={i}
                        cx={g.xt(p.time)}
                        cy={g.y(p.price)}
                        r={active ? 5 : 3}
                        fill="#080A0D"
                        stroke={color}
                        strokeWidth="2"
                      />
                    ))}
                  {active &&
                    object.evidence
                      .filter((e) => e.role !== "PIVOT")
                      .map((p, i) => (
                        <rect
                          key={i}
                          x={g.xt(p.time) - 3}
                          y={g.y(p.price) - 3}
                          width="6"
                          height="6"
                          fill="#FF6048"
                        />
                      ))}
                </g>
              );
            })}
            {scenario && scenario.threshold != null && (
              <g data-conditional-scenario={scenario.id} pointerEvents="none">
                <line
                  x1={g.left}
                  x2={g.right}
                  y1={g.y(scenario.threshold)}
                  y2={g.y(scenario.threshold)}
                  stroke="#E1AA59"
                  strokeWidth="1.5"
                  strokeDasharray="1 7"
                />
                <text
                  x={g.left + 8}
                  y={g.y(scenario.threshold) + 14}
                  fill="#E1AA59"
                  className="v10-annotation"
                >
                  IF {scenario.direction === "UP" ? ">" : "<"} {fmt(scenario.threshold)} · 2{" "}
                  {ru ? "закрытия" : "closes"}
                </text>
              </g>
            )}
            {drawings.map((d) => {
              const a = d.anchors[0]!,
                b = d.anchors[1];
              return (
                <g
                  key={d.id}
                  data-manual-id={d.id}
                  role="button"
                  tabIndex={0}
                  aria-label={ru ? "Мой рисунок" : "My drawing"}
                  onClick={() => onSelectDrawing(d.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") onSelectDrawing(d.id);
                  }}
                >
                  <line
                    x1={d.type === "horizontal" ? g.left : g.xt(a.time)}
                    x2={d.type === "horizontal" ? g.right : g.xt(b!.time)}
                    y1={g.y(a.price)}
                    y2={g.y(b?.price ?? a.price)}
                    stroke="transparent"
                    strokeWidth="22"
                  />
                  <line
                    x1={d.type === "horizontal" ? g.left : g.xt(a.time)}
                    x2={d.type === "horizontal" ? g.right : g.xt(b!.time)}
                    y1={g.y(a.price)}
                    y2={g.y(b?.price ?? a.price)}
                    stroke="#a3b6e5"
                    strokeWidth={selectedDrawingId === d.id ? 2.5 : 1.5}
                    strokeDasharray="8 4"
                  />
                  <text
                    x={d.type === "horizontal" ? g.left + 5 : g.xt(a.time)}
                    y={g.y(a.price) - 8}
                    fill="#a3b6e5"
                    className="v10-annotation"
                  >
                    {ru ? "МОЁ" : "MINE"}
                  </text>
                </g>
              );
            })}
            {draft && <circle cx={g.xt(draft.time)} cy={g.y(draft.price)} r="6" fill="#a3b6e5" />}
            {crosshair && (
              <g pointerEvents="none">
                <line
                  x1={g.x(crosshair.index)}
                  x2={g.x(crosshair.index)}
                  y1={g.top}
                  y2={g.volumeBottom}
                  stroke="#7c8799"
                  strokeDasharray="3 4"
                />
                <line
                  x1={g.left}
                  x2={g.right}
                  y1={g.y(crosshair.price)}
                  y2={g.y(crosshair.price)}
                  stroke="#7c8799"
                  strokeDasharray="3 4"
                />
              </g>
            )}
          </g>
          <g clipPath={`url(#${clip}vol)`}>
            {g.visible.map((c, j) => {
              const max = maxVolume,
                h = (c.volume / max) * (g.volumeBottom - g.volumeTop);
              return (
                <rect
                  key={c.openTime}
                  x={g.x(g.start + j) - Math.max(1, g.dx * 0.3)}
                  width={Math.max(1, g.dx * 0.6)}
                  y={g.volumeBottom - h}
                  height={h}
                  fill={c.close >= c.open ? "#33B89D" : "#bd777c"}
                  opacity=".35"
                />
              );
            })}
          </g>
          <text x={g.left + 3} y={g.volumeTop - 5} className="v10-axis">
            {ru ? "ОБЪЁМ" : "VOLUME"}
          </text>
          {rows.at(-1) &&
            (() => {
              const yy = g.y(rows.at(-1)!.close);
              return yy < g.top || yy > g.bottom ? null : (
                <g pointerEvents="none">
                  <line
                    x1={g.left}
                    x2={g.right}
                    y1={yy}
                    y2={yy}
                    stroke="#c4ccd6"
                    opacity=".4"
                    strokeDasharray="2 5"
                  />
                  <rect
                    x={g.right}
                    y={yy - 12}
                    width={width - g.right - 2}
                    height="24"
                    fill="#ced5dc"
                    rx="2"
                  />
                  <text x={g.right + 7} y={yy + 4} fill="#080A0D" className="v10-annotation">
                    {fmt(rows.at(-1)!.close)}
                  </text>
                </g>
              );
            })()}
          {crosshair && (
            <text
              x={g.right + 5}
              y={Math.max(12, g.y(crosshair.price) - 16)}
              fill="#d9e0e8"
              className="v10-annotation"
            >
              {fmt(crosshair.price)}
            </text>
          )}
        </svg>
      )}
      <div className="v10-canvas-hint">
        <span>
          {draft
            ? ru
              ? "Выберите вторую опору · Esc отменить"
              : "Choose second anchor · Esc cancel"
            : ru
              ? "Колесо / pinch — масштаб · перетаскивание — история"
              : "Wheel / pinch to zoom · drag to pan"}
        </span>
        <span>
          {objects.length} {ru ? "объекта" : "objects"}
        </span>
      </div>
    </div>
  );
}
