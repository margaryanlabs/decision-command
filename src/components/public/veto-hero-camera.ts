/**
 * Pure geometry shared by Canvas drawing, hover inspection and repeatable tests.
 * Coordinate mapping is visual only; price and candle timestamps are never interpolated.
 */
export type HeroCameraLayout = {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
  windowCount: number;
  pitch: number;
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function heroTargetCandleCount(compact: boolean, zoom: number): number {
  return clamp((compact ? 30 : 62) / clamp(zoom, .75, 2), 14, 96);
}

export function heroCameraLayout(
  canvasWidth: number,
  canvasHeight: number,
  compact: boolean,
  windowCount: number,
): HeroCameraLayout {
  const left = compact ? 16 : 42;
  const right = Math.max(left + 30, canvasWidth - (compact ? 76 : 116));
  const top = compact ? 94 : 108;
  const bottom = Math.max(top + 40, canvasHeight - (compact ? 75 : 83));
  const width = right - left;
  const height = bottom - top;
  const count = clamp(windowCount, 14, 96);
  return { left, right, top, bottom, width, height, windowCount: count, pitch: width / count };
}

/** A 3/4-bar gap reserves space for the latest visible body's right edge. */
export function heroCandleX(layout: HeroCameraLayout, index: number, playhead: number): number {
  return layout.left + (index + .25 - playhead + layout.windowCount) * layout.pitch;
}

export function heroCandleAtX(
  layout: HeroCameraLayout,
  x: number,
  playhead: number,
  lastIndex: number,
): number {
  return clamp(Math.round((x - layout.left) / layout.pitch + playhead - layout.windowCount - .25), 0, lastIndex);
}
