import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { formatVetoPrice } from "../src/domain/veto-price-format.ts";

test("very small genuine crypto quotes never display as zero", () => {
  for (const price of [0.0000091, 0.00000011, 0.00000000015, 0.000000000000000015]) {
    const shown = formatVetoPrice(price);
    assert.notEqual(shown, "0");
    assert.notEqual(shown, "0.0000");
    assert.ok(shown.includes("e-") || Number(shown.replaceAll(",", "")) > 0, shown);
  }
});

test("BTC-size, small-cap, zero and unavailable values remain readable", () => {
  assert.equal(formatVetoPrice(100000), "100,000");
  assert.equal(formatVetoPrice(102.25), "102.25");
  assert.equal(formatVetoPrice(3.2), "3.2");
  assert.equal(formatVetoPrice(0), "0");
  assert.equal(formatVetoPrice(NaN), "—");
  assert.equal(formatVetoPrice(Infinity), "—");
  assert.equal(formatVetoPrice(null), "—");
});

test("market and Watch both use the same precision, without changing research numbers", () => {
  for (const path of [
    "../src/components/charts/veto-terminal-v18.tsx",
    "../src/components/charts/veto-charts-experience.tsx",
    "../src/components/charts/veto-charts-scenario-watch.tsx",
  ]) {
    const source = readFileSync(new URL(path, import.meta.url), "utf8");
    assert.match(source, /formatVetoPrice/);
  }
  const domain = readFileSync(new URL("../src/domain/veto-charts-scenario-watch.ts", import.meta.url), "utf8");
  assert.doesNotMatch(domain, /toFixed\(/);
  assert.doesNotMatch(domain, /formatVetoPrice/);
});
