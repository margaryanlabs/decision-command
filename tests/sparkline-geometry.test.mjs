import assert from "node:assert/strict";
import test from "node:test";
import { sparklinePoints } from "../src/domain/sparkline-geometry.ts";

test("sparkline never invents samples for empty or invalid market histories", () => {
  assert.equal(sparklinePoints([]), null);
  assert.equal(sparklinePoints([NaN, 1]), null);
  assert.equal(sparklinePoints([1, Infinity]), null);
  assert.equal(sparklinePoints([-Infinity, 1]), null);
  assert.equal(sparklinePoints([-Number.MAX_VALUE, Number.MAX_VALUE]), null);
});

test("one observed value is a point, never a fictitious trend", () => {
  assert.equal(sparklinePoints([42]), "50,50");
});

test("unchanged values produce a centered flat series", () => {
  assert.equal(sparklinePoints([10, 10, 10]), "0,50 50,50 100,50");
});

test("rise and fall preserve observed temporal order with stroke-safe insets", () => {
  assert.equal(sparklinePoints([0, 5, 10]), "0,90 50,50 100,10");
  assert.equal(sparklinePoints([10, 5, 0]), "0,10 50,50 100,90");
  assert.equal(sparklinePoints([-4, 4]), "0,90 100,10");
});
