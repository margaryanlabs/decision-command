import assert from "node:assert/strict";
import test from "node:test";
import { ASSET_CATALOG, ASSET_CLASSES } from "../src/domain/asset-catalog.ts";

const bySymbol = Object.fromEntries(ASSET_CATALOG.map((asset) => [asset.symbol, asset]));

test("published FRED macro context is discoverable in the market catalog", () => {
  assert.ok(ASSET_CLASSES.some((assetClass) => assetClass.id === "macro"));
  for (const symbol of ["FEDFUNDS", "DFII10", "USD_BROAD"]) {
    assert.equal(bySymbol[symbol]?.assetClass, "macro");
    assert.equal(bySymbol[symbol]?.coverage, "CONTEXT_ONLY");
  }
});

test("already-published FRED FX and rates are not mislabeled as research-only", () => {
  assert.equal(bySymbol.GBPUSD?.coverage, "CONTEXT_ONLY");
  assert.equal(bySymbol.US30Y?.coverage, "CONTEXT_ONLY");
});
