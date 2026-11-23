import test from "node:test";
import assert from "node:assert/strict";
import {
  heroCameraLayout,
  heroCandleAtX,
  heroCandleX,
  heroTargetCandleCount,
} from "../src/components/public/veto-hero-camera.ts";

test("verified-candle camera never hides the latest bar behind the scale", () => {
  for (const width of [320, 360, 375, 390, 430, 600, 820, 1024, 1440]) {
    const compact = width <= 700;
    const h = compact ? 390 : 640;
    for (const zoom of [.75, 1, 1.5, 2]) {
      const layout = heroCameraLayout(width, h, compact, heroTargetCandleCount(compact, zoom));
      const last = 63, playhead = 64;
      const x = heroCandleX(layout, last, playhead);
      assert.ok(x < layout.right, `last candle outside scale on ${width}px at ${zoom}x`);
      assert.ok(x > layout.left, `last candle outside plot on ${width}px at ${zoom}x`);
      assert.equal(heroCandleAtX(layout, x, playhead, last), last, "hover maps back to observed candle");
      assert.ok(layout.pitch > 0 && layout.height > 0);
    }
  }
});

test("zoom is bounded and continuous for a smooth camera transition", () => {
  assert.equal(heroTargetCandleCount(false, 1), 62);
  assert.equal(heroTargetCandleCount(true, 1), 30);
  for (const compact of [true, false]) {
    let previous = heroTargetCandleCount(compact, .75);
    for (let zoom = .8; zoom <= 2; zoom += .05) {
      const count = heroTargetCandleCount(compact, zoom);
      assert.ok(count <= previous + 1e-9);
      assert.ok(count >= 14 && count <= 96);
      previous = count;
    }
  }
});

test("crosshair never selects a candle beyond the verified replay endpoint", () => {
  const layout = heroCameraLayout(390, 390, true, 30);
  assert.equal(heroCandleAtX(layout, layout.right + 10000, 64, 63), 63);
  assert.equal(heroCandleAtX(layout, -10000, 64, 63), 0);
  const observedIndex = 48;
  const x = heroCandleX(layout, observedIndex, 64);
  assert.equal(heroCandleAtX(layout, x, 64, 63), observedIndex);
});
