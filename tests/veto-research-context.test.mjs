import test from "node:test";
import assert from "node:assert/strict";
import { btcReplayArchive } from "../src/domain/veto-btc-history.ts";
import { archiveContext, confirmedObjects } from "../src/domain/veto-chart-evidence.ts";
import { captureStudy, readStudy, studyAnswer } from "../src/domain/veto-research-context.ts";
const rows = btcReplayArchive().rows.slice(0, -2);
const source = "Hyperliquid/candleSnapshot";
const market = {
  venue: "Hyperliquid",
  coin: "BTC",
  kind: "perp",
  quote: "USD",
  base: "BTC",
  label: "BTC",
};
const c = archiveContext(rows);
const range = {
  scope: "private-owner",
  first: rows.at(-30).closeTime,
  last: rows.at(-4).closeTime,
};
const ids = confirmedObjects(c, source, "highlight_support").map((o) => o.id);
const capture = (chart = c, identity = market, at = c.asOf, marks = ids, r = range) =>
  captureStudy(chart, source, identity, at, r, marks, [], { count: 72, endTime: null });
test("immutable prefix across Terminal to AI and return, with no account identifier", () => {
  const snapshot = capture();
  assert.ok(snapshot);
  assert.equal(snapshot.cutoff, rows.at(-1).closeTime + 1);
  assert.notEqual(snapshot.rows[0], rows[0]);
  assert.equal(JSON.stringify(snapshot).includes("private-owner"), false);
  assert.equal(readStudy(snapshot).objects.find((o) => o.id === ids[0]).kind, "support_zone");
  const result = studyAnswer("Проанализируй выбранный диапазон", "research", snapshot, true);
  assert.equal(result.kind, "calculation");
  assert.equal(result.values[0][1], rows.at(-30).open + " → " + rows.at(-4).close);
  assert.equal(result.refs[1], "candle:BTC:4h:" + range.last);
  assert.deepEqual(
    studyAnswer("Show support", "ask", snapshot, false).refs,
    c.objects.find((obj) => obj.id === ids[0]).evidenceRefs,
  );
  for (const broken of [
    { ...snapshot, rows: rows.slice(0, -1) },
    { ...snapshot, rows: rows.map((b, i) => (i ? b : { ...b, volume: b.volume + 1 })) },
    { ...snapshot, market: { ...market, coin: "ETH" } },
    { ...snapshot, cutoff: snapshot.cutoff + 1 },
  ])
    assert.equal(readStudy(broken), null);
  assert.equal(capture(c, { ...market, coin: "ETH" }), null);
  assert.equal(capture(c, market, c.asOf - 1), null);
  assert.equal(capture(c, market, c.asOf, ["unverified"]), null);
  assert.equal(capture(c, market, c.asOf, ids, { ...range, last: c.asOf + 1 }), null);
});
test("local answers have no model or network authority", () => {
  for (const q of ["7% от 2500", "What is 7% of 2500?"])
    assert.match(studyAnswer(q, "ask", null, false).text, /175$/);
  assert.equal(studyAnswer("Buy 1 BTC", "ask", capture(), true).kind, "limitation");
  assert.equal(studyAnswer("Show support", "ask", null, true).kind, "limitation");
  assert.equal(
    studyAnswer("Сравни спот и бессрочный контракт", "ask", null, true).kind,
    "explanation",
  );
});
test("an exact selected candle is never replaced by a later bar", () => {
  const selected = rows[85];
  const take = (point) =>
    captureStudy(c, source, market, c.asOf, range, ids, [], { count: 72, endTime: null }, point);
  const s = take(selected.closeTime);
  assert.equal(
    studyAnswer("Объясни эту свечу", "ask", s, true).refs[0],
    "candle:BTC:4h:" + selected.closeTime,
  );
  assert.equal(take(selected.closeTime + 1), null);
  assert.equal(take(c.asOf + 14400000 - 1), null);
  assert.equal(readStudy({ ...s, point: c.asOf }), null);
});
