import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { PublicCandleObservation } from "@/domain/observed-closed-candles";
import { heroCameraLayout, heroCandleAtX, heroCandleX, heroTargetCandleCount } from "./veto-hero-camera";

/**
 * Presentation-only Canvas theatre for VERIFIED CLOSED exchange candles.
 * All glyphs are drawn from observed OHLCV. Animation interpolates the
 * viewport, never the underlying prices, fills, signals or returns.
 */
type Props = {
  candles: readonly PublicCandleObservation[];
  shown: number;
  compact: boolean;
  zoom: number;
  active: boolean;
};

type Size = { width: number; height: number; dpr: number };
type Hover = { x: number; y: number } | null;
const INK = "#0A0A0C";
const WHITE = "#F5F5F6";
const BURGUNDY = "#681A2B";
const DOWN = "#AD485C";
const GREY = "#A0A2AA";

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const formatPrice = (value: number) =>
  value.toLocaleString("en-US", { maximumFractionDigits: value < 1 ? 5 : 2, minimumFractionDigits: 2 });

export function VetoHeroCanvasTheatre({ candles, shown, compact, zoom, active }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const contextRef = useRef<CanvasRenderingContext2D | null>(null);
  const frameRef = useRef<number | null>(null);
  const frameTimeRef = useRef(0);
  const playheadRef = useRef(shown);
  const previousShownRef = useRef(shown);
  const seriesRef = useRef<readonly PublicCandleObservation[] | null>(null);
  const scaleRef = useRef<{ min: number; max: number } | null>(null);
  const candleCountRef = useRef<number | null>(null);
  const hoverRef = useRef<Hover>(null);
  const visibleRef = useRef(true);
  const stateRef = useRef({ candles, shown, compact, zoom, active });
  const drawRef = useRef<(time: number) => boolean>(() => false);
  const [size, setSize] = useState<Size>({ width: 0, height: 0, dpr: 1 });
  useEffect(() => {
    stateRef.current = { candles, shown, compact, zoom, active };
  }, [candles, shown, compact, zoom, active]);

  const frame = (time: number) => {
    frameRef.current = null;
    if (!visibleRef.current || document.hidden) return;
    const continuing = drawRef.current(time);
    if (continuing) frameRef.current = requestAnimationFrame(frame);
  };
  const wake = () => {
    if (frameRef.current === null && visibleRef.current && !document.hidden) {
      frameRef.current = requestAnimationFrame(frame);
    }
  };

  // Canvas backing pixels follow the actual measured stage, not a stretched
  // SVG viewBox. DPR is capped to protect thermal/battery budgets on phones.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    contextRef.current = canvas.getContext("2d", { alpha: false });
    const measure = () => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, rect.width < 700 ? 1.5 : 2);
      const width = Math.round(rect.width * dpr);
      const height = Math.round(rect.height * dpr);
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      setSize(previous =>
        previous.width === rect.width && previous.height === rect.height && previous.dpr === dpr
          ? previous : { width: rect.width, height: rect.height, dpr });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    const intersection = new IntersectionObserver(entries => {
      visibleRef.current = entries[0]?.isIntersecting ?? true;
      if (!visibleRef.current && frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
      if (visibleRef.current) wake();
    }, { threshold: 0 });
    intersection.observe(canvas);
    const visibility = () => {
      frameTimeRef.current = 0;
      if (document.hidden && frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
      if (!document.hidden) wake();
    };
    window.addEventListener("resize", measure);
    document.addEventListener("visibilitychange", visibility);
    measure();
    return () => {
      observer.disconnect();
      intersection.disconnect();
      window.removeEventListener("resize", measure);
      document.removeEventListener("visibilitychange", visibility);
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
      contextRef.current = null;
    };
    // The mount-only lifecycle owns observers; render data travels via refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    drawRef.current = (time: number) => {
    const context = contextRef.current;
    const { candles: history, shown: target, compact: narrow, zoom: magnification, active: holding } = stateRef.current;
    const { width: w, height: h, dpr } = size;
    if (!context || w < 1 || h < 1) return false;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // First verified history, a restart or a new series should appear immediately.
    // Never fly the camera through not-yet-visible candles after a reset.
    if (seriesRef.current !== history || target < previousShownRef.current) {
      playheadRef.current = target;
      scaleRef.current = null;
      frameTimeRef.current = 0;
    }
    seriesRef.current = history;
    previousShownRef.current = target;
    const dt = frameTimeRef.current ? clamp(time - frameTimeRef.current, 0, 60) : 16;
    frameTimeRef.current = time;
    const step = reduced ? 1 : 1 - Math.exp(-dt / 165);
    playheadRef.current += (target - playheadRef.current) * step;
    if (Math.abs(playheadRef.current - target) < 0.003) playheadRef.current = target;

    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, w, h);
    context.fillStyle = INK;
    context.fillRect(0, 0, w, h);

    const targetCount = heroTargetCandleCount(narrow, magnification);
    if (candleCountRef.current === null || reduced) candleCountRef.current = targetCount;
    candleCountRef.current += (targetCount - candleCountRef.current) * step;
    if (Math.abs(candleCountRef.current - targetCount) < .003) candleCountRef.current = targetCount;
    const geometry = heroCameraLayout(w, h, narrow, candleCountRef.current);
    const { left, right, top, bottom, width, height, windowCount, pitch } = geometry;
    const end = playheadRef.current;
    const startIndex = Math.max(0, Math.floor(end) - windowCount - 2);
    const lastIndex = Math.min(target, history.length) - 1;
    const samples = history.slice(Math.max(0, lastIndex - windowCount - 2), lastIndex + 1);
    if (samples.length === 0) return false;

    const rawLow = Math.min(...samples.map(point => point.low));
    const rawHigh = Math.max(...samples.map(point => point.high));
    const rawSpan = Math.max(rawHigh - rawLow, rawHigh * 0.001);
    const minGoal = rawLow - rawSpan * 0.18;
    const maxGoal = rawHigh + rawSpan * 0.18;
    if (!scaleRef.current || reduced) scaleRef.current = { min: minGoal, max: maxGoal };
    const scale = scaleRef.current;
    scale.min += (minGoal - scale.min) * step;
    scale.max += (maxGoal - scale.max) * step;
    const span = Math.max(1e-12, scale.max - scale.min);
    const y = (price: number) => top + (scale.max - price) / span * height;
    const x = (index: number) => heroCandleX(geometry, index, end);

    // Quiet institutional depth: fixed grid, subtle horizon and burgundy light.
    const atmosphere = context.createRadialGradient(w * .53, h * .66, 0, w * .53, h * .66, w * .72);
    atmosphere.addColorStop(0, "rgba(104,26,43,0.16)");
    atmosphere.addColorStop(.58, "rgba(104,26,43,0.035)");
    atmosphere.addColorStop(1, "rgba(10,10,12,0)");
    context.fillStyle = atmosphere;
    context.fillRect(0, 0, w, h);
    context.lineWidth = 1;
    context.setLineDash([2, 7]);
    context.strokeStyle = "rgba(245,245,246,0.07)";
    context.font = (narrow ? "10px" : "11px") + " ui-monospace, SFMono-Regular, monospace";
    for (let row = 0; row <= 4; row++) {
      const gy = top + row * height / 4;
      context.beginPath();
      context.moveTo(left, gy);
      context.lineTo(right, gy);
      context.stroke();
      context.fillStyle = "rgba(191,193,200,0.68)";
      context.fillText(formatPrice(scale.max - row / 4 * span), right + 10, gy + 4);
    }
    for (let col = 1; col < 9; col++) {
      const gx = left + col * width / 9;
      context.beginPath();
      context.moveTo(gx, top);
      context.lineTo(gx, bottom + 42);
      context.stroke();
    }
    context.setLineDash([]);

    context.save();
    context.beginPath();
    context.rect(left, top - 8, width, height + 64);
    context.clip();

    let maxVolume = 1;
    for (const sample of samples) maxVolume = Math.max(maxVolume, sample.volume);
    const MA_PERIOD = 20;
    const averages: Array<{ x: number; y: number }> = [];
    for (let i = startIndex; i <= lastIndex; i++) {
      const candle = history[i];
      if (!candle) continue;
      const cx = x(i);
      if (cx < left - pitch || cx > right + pitch) continue;
      const rising = candle.close >= candle.open;
      const tone = rising ? WHITE : DOWN;
      const opacity = clamp((right - cx) / Math.max(pitch * .75, 1), .16, 1);
      context.globalAlpha = opacity;
      const wickTop = y(candle.high);
      const wickBottom = y(candle.low);
      const bodyTop = y(Math.max(candle.open, candle.close));
      const bodyBottom = y(Math.min(candle.open, candle.close));
      const bodyWidth = clamp(pitch * .57, 2, 15);
      context.strokeStyle = tone;
      context.lineWidth = narrow ? 1 : 1.3;
      context.beginPath();
      context.moveTo(cx, wickTop);
      context.lineTo(cx, wickBottom);
      context.stroke();
      context.fillStyle = tone;
      context.fillRect(cx - bodyWidth / 2, bodyTop, bodyWidth, Math.max(1.5, bodyBottom - bodyTop));
      context.globalAlpha = rising ? .14 : .2;
      const volumeHeight = candle.volume / maxVolume * 42;
      context.fillRect(cx - bodyWidth / 2, h - 62 - volumeHeight, bodyWidth, volumeHeight);
      context.globalAlpha = 1;

      if (i >= MA_PERIOD - 1) {
        let sum = 0;
        for (let n = i - MA_PERIOD + 1; n <= i; n++) sum += history[n]!.close;
        averages.push({ x: cx, y: y(sum / MA_PERIOD) });
      }
    }
    if (averages.length > 1) {
      context.beginPath();
      averages.forEach((point, index) => {
        if (index === 0) context.moveTo(point.x, point.y);
        else context.lineTo(point.x, point.y);
      });
      context.strokeStyle = "rgba(226,227,231,0.58)";
      context.lineWidth = 1.7;
      context.shadowColor = "rgba(245,245,246,0.24)";
      context.shadowBlur = reduced ? 0 : 8;
      context.stroke();
      context.shadowBlur = 0;
    }

    const last = history[lastIndex];
    const cx = x(lastIndex);
    if (last && cx >= left && cx <= right + pitch) {
      const cy = y(last.close);
      const pulse = holding && !reduced ? .5 + .5 * Math.sin(time / 240) : .5;
      const halo = context.createRadialGradient(cx, cy, 0, cx, cy, 42 + pulse * 18);
      halo.addColorStop(0, "rgba(245,245,246,0.16)");
      halo.addColorStop(.24, "rgba(104,26,43,0.16)");
      halo.addColorStop(1, "rgba(104,26,43,0)");
      context.fillStyle = halo;
      context.fillRect(cx - 65, cy - 65, 130, 130);
      context.strokeStyle = "rgba(245,245,246,.27)";
      context.setLineDash([5, 8]);
      context.beginPath();
      context.moveTo(left, cy);
      context.lineTo(right, cy);
      context.stroke();
      context.setLineDash([]);
      context.fillStyle = WHITE;
      context.beginPath();
      context.arc(cx, cy, 3.8, 0, Math.PI * 2);
      context.fill();
    }

    const hover = hoverRef.current;
    if (hover && hover.x > left && hover.x < right && hover.y > top && hover.y < bottom) {
      const index = heroCandleAtX(geometry, hover.x, end, lastIndex);
      const point = history[index];
      if (point) {
        const hx = x(index);
        const hy = y(point.close);
        context.strokeStyle = "rgba(245,245,246,0.32)";
        context.setLineDash([3, 5]);
        context.beginPath();
        context.moveTo(hx, top);
        context.lineTo(hx, bottom);
        context.moveTo(left, hy);
        context.lineTo(right, hy);
        context.stroke();
        context.setLineDash([]);
        context.fillStyle = WHITE;
        context.beginPath();
        context.arc(hx, hy, 3, 0, Math.PI * 2);
        context.fill();
        context.font = "11px ui-monospace, monospace";
        const date = new Date(point.completedAt).toISOString().slice(0, 16).replace("T", " ") + " UTC";
        const text = date + "  ·  " + formatPrice(point.close);
        const tx = clamp(hx + 12, left, Math.max(left, right - context.measureText(text).width - 12));
        context.fillStyle = "rgba(15,15,18,.94)";
        context.fillRect(tx - 5, top + 6, context.measureText(text).width + 10, 22);
        context.fillStyle = WHITE;
        context.fillText(text, tx, top + 21);
      }
    }
    context.restore();

    // Timeline labels are anchored to the real candle completion timestamps.
    // The editorial camera may glide, but no timestamp is manufactured.
    context.font = (narrow ? "9px" : "10px") + " ui-monospace, monospace";
    context.fillStyle = "rgba(166,168,177,0.70)";
    const tickCount = narrow ? 3 : 5;
    let previousTick = -1;
    for (let tick = 0; tick < tickCount; tick++) {
      const fraction = tickCount === 1 ? 0 : tick / (tickCount - 1);
      const index = clamp(Math.floor(end - windowCount + fraction * (windowCount - 1)), 0, lastIndex);
      if (index === previousTick) continue;
      previousTick = index;
      const observation = history[index];
      if (!observation) continue;
      const timestamp = new Date(observation.completedAt);
      if (!Number.isFinite(timestamp.getTime())) continue;
      const label = String(timestamp.getUTCDate()).padStart(2, "0")
        + "/" + String(timestamp.getUTCMonth() + 1).padStart(2, "0")
        + " " + String(timestamp.getUTCHours()).padStart(2, "0")
        + ":" + String(timestamp.getUTCMinutes()).padStart(2, "0");
      const xPosition = clamp(x(index), left, right - context.measureText(label).width);
      context.fillText(label, xPosition, h - 44);
    }

    // Scale label lives outside the chart's clipping rectangle.
    if (last) {
      const markerY = clamp(y(last.close), top + 9, bottom - 9);
      context.fillStyle = BURGUNDY;
      context.fillRect(right + 2, markerY - 10, w - right - 6, 20);
      context.fillStyle = WHITE;
      context.font = "bold " + (narrow ? "10px" : "11px") + " ui-monospace, monospace";
      context.fillText(formatPrice(last.close), right + 8, markerY + 4);
    }
    context.font = "10px ui-monospace, monospace";
    context.fillStyle = GREY;
    context.globalAlpha = .62;
    context.fillText(narrow ? "VETO / VERIFIED HISTORY" : "VETO    /    OBSERVED MARKET HISTORY", left, h - 22);
    context.textAlign = "right";
    context.fillText("15M  ·  UTC", right, h - 22);
    context.textAlign = "left";
    context.globalAlpha = 1;

    const moving = Math.abs(playheadRef.current - target) > .003
      || Math.abs(scale.min - minGoal) > rawSpan * .0003
      || Math.abs(scale.max - maxGoal) > rawSpan * .0003
      || Math.abs(windowCount - targetCount) > .003;
    return !reduced && (moving || holding);
    };
    wake();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candles, shown, active, compact, zoom, size]);

  const pointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.pointerType !== "mouse") return;
    const rect = event.currentTarget.getBoundingClientRect();
    hoverRef.current = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    wake();
  };
  const pointerLeave = () => { hoverRef.current = null; wake(); };

  return <canvas
    ref={canvasRef}
    className="veto-hero-experience__chart"
    aria-hidden="true"
    onPointerMove={pointerMove}
    onPointerLeave={pointerLeave}
  />;
}
