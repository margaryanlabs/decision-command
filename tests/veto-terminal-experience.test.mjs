import test from "node:test";
import assert from "node:assert/strict";
import { btcReplayArchive } from "../src/domain/veto-btc-history.ts";
import { closedDay } from "../src/domain/chart-session-summary.ts";
import { readChartWorkspace, workspaceTechnicalSummary } from "../src/domain/chart-workspace.ts";

const archive = btcReplayArchive().rows;
const rows = archive.slice(0, -2);
const lastCloseTime = rows.at(-1).closeTime;
const result = { rows, lastCloseTime, status: "READY" };
test("24h high, low and base volume end exactly on the observed BTC 4H close", () => {
  const six = rows.slice(-6);
  assert.deepEqual(closedDay(result, "4h"), {
    high: Math.max(...six.map((row) => row.high)),
    low: Math.min(...six.map((row) => row.low)),
    volume: six.reduce((v, row) => v + row.volume, 0),
  });
  assert.equal(closedDay({ ...result, rows: archive }, "4h"), null);
  assert.equal(closedDay({ ...result, status: "STALE" }, "4h"), null);
  assert.equal(closedDay(result, "1h"), null);
  assert.equal(closedDay({ ...result, rows: rows.slice(-5) }, "4h"), null);
});
test("partial, misaligned, inconsistent and duplicate bars withhold metrics", () => {
  for (const patch of [
    { openTime: rows.at(-3).openTime },
    { closeTime: rows.at(-2).closeTime - 1 },
    { high: 1 },
    { open: undefined },
    { close: NaN },
    { volume: Infinity },
    { volume: -1 },
  ]) {
    const changed = structuredClone(result);
    Object.assign(changed.rows.at(-2), patch);
    assert.equal(closedDay(changed, "4h"), null);
  }
  assert.equal(
    closedDay({ ...result, rows: rows.filter((_, i) => i !== rows.length - 4) }, "4h"),
    null,
  );
  const shifted = rows.map((row) => ({
    ...row,
    openTime: row.openTime + 1,
    closeTime: row.closeTime + 1,
  }));
  assert.equal(
    closedDay({ ...result, rows: shifted, lastCloseTime: lastCloseTime + 1 }, "4h"),
    null,
  );
});
test("comparison metrics use the admitted historical prefix only", () => {
  const btc = { kind: "perp", coin: "BTC", venue: "Hyperliquid", base: "BTC", quote: "USD" };
  const replay = (bars) =>
    workspaceTechnicalSummary(bars, btc, "4h", "current", true, lastCloseTime + 1);
  const observed = replay(rows);
  assert.equal(observed?.result.lastCloseTime, lastCloseTime);
  assert.ok(
    observed.objects.length > 0 &&
      observed.objects.every((o) => o.confirmedAt <= lastCloseTime && o.symbol === "BTC"),
  );
  assert.equal(replay(archive), null);
  assert.equal(workspaceTechnicalSummary(rows, btc, "4h", "stale", true, lastCloseTime + 1), null);
});
test("only an explicit stacked layout is restored, independently of the two chart configs", () => {
  const two = readChartWorkspace({ size: 2, linked: false });
  assert.deepEqual(readChartWorkspace({ ...two, stacked: "true" }), two);
  const stacked = readChartWorkspace({ ...two, stacked: true });
  assert.deepEqual(stacked, { ...two, stacked: true });
  assert.deepEqual(readChartWorkspace({ ...stacked, stacked: false }), two);
});
