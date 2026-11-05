import test from "node:test";
import assert from "node:assert/strict";
import {
  canonicalReceiptJSON,
  shaRecordSource,
  shaIssuedReceipt,
  verifyRecordedReceipt,
} from "../src/lib/chart-receipt-integrity.ts";

const ownerId = "d639b298-d16a-49df-9360-f44483371b2a";
const bars = Array.from({ length: 65 }, (_, index) => ({
  openTime: 1800000000000 + 300000 * index,
  closeTime: 1800000299999 + 300000 * index,
  open: 100, high: 102, low: 99, close: 101, volume: index + 2,
}));
const snapshot = {
  symbol: "BTC", interval: "5m",
  source: "Hyperliquid/candleSnapshot",
  method: "veto-market-memory/1.0",
  issuedAtMs: bars.at(-1).closeTime + 1000,
  observedCloseMs: bars.at(-1).closeTime,
  observedPrice: 101,
  horizonBars: 12,
  sourceBars: bars,
  hypotheses: [{
    direction: "bullish", trigger: 105, invalidation: 95,
    lower: 95, upper: 105, evidenceIds: ["BTC:5m:resistance:1800000000000"],
    horizonBars: 12, method: "veto-scenario-research/11.0",
  }],
};
const receipts = (value = snapshot, owner = ownerId) => ({
  ownerId: owner, snapshot: value,
  sourceSha: shaRecordSource(value.sourceBars),
  receiptSha: shaIssuedReceipt(owner, value, shaRecordSource(value.sourceBars)),
});

test("identical records with different JSONB key order verify", () => {
  const reorder = (value) => Array.isArray(value)
    ? value.map(reorder)
    : value && typeof value === "object"
      ? Object.fromEntries(Object.entries(value).reverse().map(([k, v]) => [k, reorder(v)]))
      : value;
  assert.equal(canonicalReceiptJSON(snapshot), canonicalReceiptJSON(reorder(snapshot)));
  const proof = receipts();
  assert.equal(verifyRecordedReceipt({...proof, snapshot: reorder(snapshot)}), true);
});
test("receipt belongs to its exact owner", () => {
  const proof = receipts();
  assert.equal(verifyRecordedReceipt(proof), true);
  assert.equal(verifyRecordedReceipt({...proof, ownerId:"another-owner"}), false);
});
test("replaced market evidence is detected", () => {
  const proof = receipts();
  const changed = structuredClone(snapshot);
  changed.sourceBars[50].close = 100.8;
  assert.equal(verifyRecordedReceipt({...proof, snapshot: changed}), false);
});
test("revised hypothesis is detected despite unchanged candle hash", () => {
  const proof = receipts();
  const changed = structuredClone(snapshot);
  changed.hypotheses[0].trigger = 120;
  assert.equal(verifyRecordedReceipt({...proof, snapshot: changed}), false);
});
test("issued timestamp mutation is detected", () => {
  const proof = receipts();
  const changed = {...snapshot, issuedAtMs: snapshot.issuedAtMs + 2000};
  assert.equal(verifyRecordedReceipt({...proof, snapshot: changed}), false);
});
test("invalid hashes fail closed", () => {
  const proof = receipts();
  assert.equal(verifyRecordedReceipt({...proof, receiptSha:"wrong"}), false);
  assert.equal(verifyRecordedReceipt({...proof, sourceSha:"x".repeat(64)}), false);
  assert.equal(verifyRecordedReceipt({...proof, ownerId:""}), false);
});
