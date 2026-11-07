import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { chartScenarioHitBox } from "../src/domain/chart-scenario-rail.ts";
import { layoutChartScenarioOverlayLabels } from "../src/domain/chart-scenario-overlay-layout.ts";

const bounds = { railStart: 310, railRight: 390, top: 0, bottom: 260 };
const marker = (id, y, selected = false) => ({
  id, trigger: 100, direction: "ABOVE", evidenceId: "verified-level",
  idealY: y, y, shifted: false, selected,
});
const priceRect = { x: 280, y: 98, width: 110, height: 23 };
const intersects = (a, b) =>
  a.x < b.x + b.width + 3 && b.x < a.x + a.width + 3 &&
  a.y < b.y + b.height + 3 && b.y < a.y + a.height + 3;

test("V63 displaces only badge baseline, never scenario trigger price", () => {
  const source = marker("condition-up", 110, true);
  const placed = layoutChartScenarioOverlayLabels([source], [priceRect], bounds);
  assert.equal(placed.size, 1);
  const y = placed.get(source.id);
  assert.notEqual(y, source.y);
  const hit = chartScenarioHitBox(bounds.railStart, bounds.railRight,
    y, bounds.top, bounds.bottom);
  assert.ok(hit);
  assert.equal(intersects(hit, priceRect), false);
  assert.equal(source.trigger, 100);
  assert.equal(source.y, 110);
});

test("V63 keeps source evidence untouched and chooses nearest free badge", () => {
  const source = marker("condition-away", 218);
  const placed = layoutChartScenarioOverlayLabels([source], [priceRect], bounds);
  const hit = chartScenarioHitBox(bounds.railStart, bounds.railRight,
    placed.get(source.id), bounds.top, bounds.bottom);
  assert.ok(hit && !intersects(hit, priceRect));
  assert.equal(placed.get(source.id), 218);
});

test("V63 prioritizes selected scenario and keeps multi-scenario tags separate", () => {
  const a = marker("older", 120, false);
  const b = marker("selected", 122, true);
  const result = layoutChartScenarioOverlayLabels([a, b], [], bounds);
  assert.equal(result.get(b.id), 122);
  const first = chartScenarioHitBox(bounds.railStart, bounds.railRight,
    result.get(a.id), bounds.top, bounds.bottom);
  const second = chartScenarioHitBox(bounds.railStart, bounds.railRight,
    result.get(b.id), bounds.top, bounds.bottom);
  assert.ok(first && second && !intersects(first, second));
  const reverse = layoutChartScenarioOverlayLabels([b, a], [], bounds);
  assert.deepEqual([...result], [...reverse]);
});

test("V63 withholds a crowded tag rather than covering level evidence", () => {
  const reserved = [{ x: 305, y: 0, width: 85, height: 260 }];
  const result = layoutChartScenarioOverlayLabels([marker("hidden", 125)],
    reserved, bounds);
  assert.equal(result.size, 0);
});

test("V63 fails closed for missing geometry and honors off-rail obstacles", () => {
  assert.equal(layoutChartScenarioOverlayLabels([marker("a", 100)], [], {
    railStart: 380, railRight: 390, top: 0, bottom: 260,
  }).size, 0);
  const safe = layoutChartScenarioOverlayLabels([marker("safe", 100)],
    [{ x: 0, y: 80, width: 90, height: 70 }], bounds);
  assert.equal(safe.get("safe"), 100);
});

test("V63 canvas renders the original conditional price line independently of the tag", () => {
  const canvas = readFileSync(new URL("../src/components/charts/veto-charts-canvas.tsx",
    import.meta.url), "utf8");
  assert.match(canvas, /layoutChartScenarioOverlayLabels/);
  assert.match(canvas, /data-v63-scenario-badge=\{hitBox \? "visible" : "withheld"\}/);
  assert.match(canvas, /y1=\{lineY\} y2=\{lineY\}/);
  assert.match(canvas, /const badgeY = scenarioBadgePositions.get\(label.id\)/);
  assert.match(canvas, /scenarioBadgePositions\.get/);
  assert.match(canvas, /onScenarioSelect\(label.id\)/);
  assert.match(canvas, /data-v58-visible-candle-close/);
});
