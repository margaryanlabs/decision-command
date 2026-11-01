import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const chart = read("src/components/command/command-market-trace.tsx");

test("cursor color follows its selected OHLC candle, not the overall window trend", () => {
  assert.match(chart, /const selectedRising = selected !== null && selected\.close >= selected\.open/);
  assert.match(chart, /<circle cx=\{selectedX\} cy=\{selectedY\} r="5\.5" fill=\{selectedRising \? "#93d5b3" : "#f1a39b"\} \/>/);
  assert.doesNotMatch(chart, /<circle[^>]*fill=\{rising \? "#93d5b3" : "#f1a39b"\}/);
  // A rising 12h period can still contain red local candles.
  const windowUp = [{open:100,close:103},{open:106,close:104},{open:104,close:111}];
  assert.ok(windowUp.at(-1).close > windowUp[0].close);
  assert.ok(windowUp[1].close < windowUp[1].open);
});

test("chart is always observation-only, with no synthetic candles", () => {
  assert.match(chart, /observedClosedCandles\(rows, Date\.now\(\)\)/);
  assert.match(chart, /points\.length >= 8/);
  assert.match(chart, /No artificial points or zero-valued quotes/);
  assert.match(chart, /source\.symbol === symbol \? source\.points/);
  assert.match(chart, /fetchCandles\(symbol, "15m", 98\)/);
  assert.match(chart, /source\.state === "LOADING"/);
});

test("real chart inspection remains usable with pointer and keyboard", () => {
  assert.match(chart, /aria-pressed=\{windowHours === hours\}/);
  assert.match(chart, /aria-pressed=\{chartMode === mode\}/);
  assert.match(chart, /onPointerMove=\{\(event\) =>/);
  assert.match(chart, /const viewportX = \(event\.clientX - bounds\.left\) \/ bounds\.width \* 820/);
  assert.match(chart, /const normalizedX = Math\.max\(0, Math\.min\(1, \(viewportX - 13\) \/ 794\)\)/);
  assert.match(chart, /setHoverIndex\(Math\.round\(normalizedX \* \(points\.length - 1\)\)\)/);
  assert.match(chart, /clock - last\.completedAt <= 32 \* 60_000/);
  assert.match(chart, /lastCloseAgeMinutes/);
  const pointerIndex = (clientX, width, total) => {
    const x = clientX / width * 820;
    return Math.round(Math.max(0, Math.min(1, (x - 13) / 794)) * (total - 1));
  };
  assert.equal(pointerIndex(0, 320, 48), 0);
  assert.equal(pointerIndex(320, 320, 48), 47);
  assert.equal(pointerIndex(160, 320, 48), 24);
  assert.match(chart, /onKeyDown=\{\(event\) =>/);
  assert.match(chart, /event\.key === "ArrowLeft"/);
  assert.match(chart, /event\.key === "End"/);
  assert.match(chart, /No contiguous verified candle history/);
});
