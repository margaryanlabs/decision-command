import assert from "node:assert/strict";
import test from "node:test";
import { answerChartQuestion, classifyChartQuestion, nearestConfirmedLevel } from "../src/domain/veto-charts-assistant.ts";

const base = {
  status: "READY", latestPrice: 100, lastCloseTime: 1_780_000_000_000,
  rows: [{ openTime: 1_779_996_400_000, closeTime: 1_780_000_000_000, open: 99, high: 101, low: 97, close: 100, volume: 10 }],
  supports: [{ kind: "support", price: 92, touches: 2, firstTime: 1_779_900_000_000, lastTime: 1_779_990_000_000, source: "confirmed_pivots" }],
  resistances: [{ kind: "resistance", price: 111, touches: 3, firstTime: 1_779_900_000_000, lastTime: 1_779_990_000_000, source: "confirmed_pivots" }],
  direction: "UP", rsi14: 58, atr14: 2.5,
};

test("routes Russian and English questions to grounded intents", () => {
  assert.equal(classifyChartQuestion("Почему поддержка здесь?"), "support");
  assert.equal(classifyChartQuestion("Покажи сопротивление"), "resistance");
  assert.equal(classifyChartQuestion("Что если пробой?"), "scenario");
  assert.equal(classifyChartQuestion("Что отменит сценарий?"), "risk");
  assert.equal(classifyChartQuestion("Что может опровергнуть анализ?"), "risk");
  assert.equal(classifyChartQuestion("Что отменит идею?"), "risk");
  assert.equal(classifyChartQuestion("show fibonacci"), "fibonacci");
  assert.equal(classifyChartQuestion("replay history"), "history");
  assert.equal(classifyChartQuestion("trend EMA"), "structure");
  assert.equal(classifyChartQuestion("Что изменилось?"), "delta");
  assert.equal(classifyChartQuestion("What changed?"), "delta");
  assert.equal(classifyChartQuestion("Следи за уровнем"), "watch");
  assert.equal(classifyChartQuestion("monitor resistance"), "watch");
});
test("support and resistance answer references observed levels and produces action", () => {
  const result = answerChartQuestion("Где ближайшая поддержка?", base, "BTC", "4h", true);
  assert.equal(result.action, "highlight_support");
  assert.match(result.title, /92/);
  assert.equal(result.evidence.symbol, "BTC");
  const other = answerChartQuestion("resistance", base, "BTC", "4h", false);
  assert.equal(other.action, "highlight_resistance");
  assert.match(other.title, /111/);
  assert.ok(other.lines.some(v => v.includes("3")));
});
test("decision delta can be opened from an evidence question", () => {
  const answer=answerChartQuestion("Что изменилось?",base,"BTC","4h",true);
  assert.equal(answer.action,"show_delta");
  assert.equal(answer.intent,"delta");
  assert.equal(answer.evidence.status,"READY");
});

test("watch action opens setup but cannot execute an order or create a watch", () => {
  const answer=answerChartQuestion("Следи за уровнем",base,"BTC","4h",true);
  assert.equal(answer.action,"show_watch");
  assert.ok(answer.lines.some(text=>/нажатия/.test(text)));
});

test("rejects stale snapshot instead of claiming live confidence", () => {
  const stale = answerChartQuestion("Buy now? Show support", { ...base, status: "STALE" }, "ETH", "1h", true);
  assert.equal(stale.action, null);
  assert.equal(stale.evidence.status, "STALE");
  assert.ok(stale.lines.some(v => /устарел|устаревш/i.test(v)));
});
test("never manufactures probability or position sizing", () => {
  for (const q of ["сценарии", "риски", "trend", "прибыль 90%"]) {
    const answer = answerChartQuestion(q, base, "BTC", "4h", true);
    assert.ok(answer.lines.every(line => !/\b(90%|99%|100%)\b/.test(line)), q);
    assert.equal(answer.evidence.closedAt, base.lastCloseTime);
  }
});
test("missing side produces abstention", () => {
  const missing = { ...base, supports: [], resistances: [] };
  assert.equal(nearestConfirmedLevel(missing, "support"), null);
  const answer = answerChartQuestion("поддержка", missing, "SOL", "5m", true);
  assert.equal(answer.action, null);
  assert.match(answer.title, /не подтверждён/);
});
