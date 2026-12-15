import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateChartStudy,
  readChartStudies,
  studyPath,
} from "../src/domain/chart-studies.ts";
import {
  drawingSegments,
  isSupportedManualDrawingStore,
  mergeDrawingBackup,
  moveManualDrawingAnchor,
  renderableManualDrawings,
  restoreDrawingHistories,
} from "../src/domain/chart-drawings.ts";
import { readChartHelixMarker } from "../src/domain/chart-helix-marker.ts";
import {
  currentBinanceCandle,
  formingCandleCanFollow,
} from "../src/data/market/chart-open-candle.ts";
import {
  tradeRiskBudgetPreview,
  tradeRiskPreview,
} from "../src/domain/veto-trade-risk-preview.ts";

const step = 14_400_000;
const day = 6 * step;
const bar = (index, close, volume = 1) => ({
  openTime: day + index * step,
  closeTime: day + (index + 1) * step - 1,
  open: close,
  high: close,
  low: close,
  close,
  volume,
  trades: 2,
});
const rows = [bar(0, 10, 2), bar(1, 20, 1), bar(2, 40, 3), bar(3, 50, 6)];

// The overflow-safe online mean changes the last rounding bit versus a
// single division. Bound only measured values, never lengths or warm-up gaps.
function assertWeighted(actual,expected) {
  assert.equal(actual.length,expected.length);
  expected.forEach((x,i)=>{
    if(x===null||Number.isInteger(x))return assert.equal(actual[i],x);
    assert.ok(Number.isFinite(actual[i])&&Math.abs(actual[i]-x)<=Math.abs(x)*Number.EPSILON);
  });
}
test("price studies match hand-calculated values and preserve alignment on a prefix", () => {
  const run = (id) => calculateChartStudy(rows, step, { id, period: 2 });
  assert.deepEqual(run("sma")[0], [null, 15, 30, 45]);
  assert.equal(run("ema")[0][0], null);
  for (const [index, expected] of [
    [1, 15],
    [2, 95 / 3],
    [3, 395 / 9],
  ])
    assert.ok(Math.abs(run("ema")[0][index] - expected) < 1e-12);
  assertWeighted(run("wma")[0], [null, 50 / 3, 100 / 3, 140 / 3]);
  assertWeighted(run("vwma")[0], [null, 40 / 3, 35, 140 / 3]);
  assert.deepEqual(run("bollinger"), [
    [null, 15, 30, 45],
    [null, 25, 50, 55],
    [null, 5, 10, 35],
  ]);
  assert.deepEqual(run("donchian"), [
    [null, 15, 30, 45],
    [null, 20, 40, 50],
    [null, 10, 20, 40],
  ]);
  for (const id of ["ema", "sma", "bollinger", "donchian", "vwma", "wma"])
    assert.deepEqual(
      calculateChartStudy(rows.slice(0, 3), step, { id, period: 2 }),
      run(id).map((series) => series.slice(0, 3)),
    );
  assert.equal(
    studyPath(
      run("sma")[0],
      2,
      3,
      (x) => x,
      (y) => y,
    ),
    "M2.00,30.00L3.00,45.00",
  );
});

test("indicator warmup and VWAP resume only at a valid boundary after gaps", () => {
  const gapped = [
    rows[0],
    rows[1],
    bar(3, 50, 6),
    bar(4, 55, 2),
    bar(6, 60, 3),
  ];
  assert.deepEqual(
    calculateChartStudy(gapped, step, { id: "ema", period: 2 })[0],
    [null, 15, null, 52.5, null],
  );
  assertWeighted(
    calculateChartStudy(gapped, step, { id: "vwap", period: 1 })[0],
    [10, 40 / 3, null, null, 60],
  );
  assert.deepEqual(
    calculateChartStudy(
      gapped,
      step,
      { id: "anchored-vwap", period: 1 },
      rows[1].closeTime,
    )[0],
    [null, 20, null, null, null],
  );
  assert.deepEqual(
    calculateChartStudy(rows.slice(1), step, { id: "vwap", period: 1 })[0],
    [null, null, null],
  );
  assert.deepEqual(
    calculateChartStudy([bar(0, 10, 0), bar(1, 20, 0)], step, {
      id: "vwma",
      period: 2,
    })[0],
    [null, null],
  );
  assert.deepEqual(
    readChartStudies([
      { id: "ema", period: 240, color: "#ABCDEF", dashed: false },
      { id: "ema", period: 240, color: "#0A0A0C", dashed: true },
      { id: "ema", period: 241, color: "#ABCDEF", dashed: false },
    ]),
    [{ id: "ema", period: 240, color: "#ABCDEF", dashed: false }],
  );
});

test("saved drawings preserve exact market identity and existing client data", () => {
  const points = [
    { time: rows[0].closeTime, price: 10 },
    { time: rows[1].closeTime, price: 20 },
  ];
  const legacy = {
    id: "same",
    origin: "USER",
    kind: "trendline",
    interval: "4h",
    symbol: "BTC",
    points,
  };
  const spot = { ...legacy, symbol: "BINANCE:SPOT:BTCUSDT", kind: "rectangle" };
  const future = {
    ...legacy,
    symbol: "BINANCE:USDM:BTCUSDT",
    kind: "fibonacci",
  };
  const dip = {
    ...legacy,
    symbol: "xyz:NVDA",
    kind: "horizontal-ray",
    points: points.slice(0, 1),
  };
  const drawings = [legacy, spot, future, dip];
  assert.equal(isSupportedManualDrawingStore(drawings), true);
  assert.equal(Object.keys(restoreDrawingHistories(drawings)).length, 4);
  assert.equal(
    isSupportedManualDrawingStore([{ ...dip, symbol: "::" }]),
    false,
  );
  assert.equal(
    renderableManualDrawings(
      [spot, { ...future, hidden: true }],
      false,
      new Set(points.map((p) => p.time)),
    ).length,
    1,
  );
  assert.equal(
    moveManualDrawingAnchor(
      { ...spot, locked: true },
      0,
      points[1],
      new Set(points.map((p) => p.time)),
    ),
    null,
  );
  assert.deepEqual(mergeDrawingBackup([legacy, spot], [legacy, future]), [
    legacy,
    spot,
    future,
  ]);
  assert.equal(
    mergeDrawingBackup([legacy], [{ ...legacy, locked: true }]),
    null,
  );
  const plot = {
    left: 0,
    right: 100,
    top: 0,
    bottom: 100,
    x: (t) => (t === points[0].time ? 10 : 20),
    y: (p) => 100 - p,
  };
  assert.deepEqual(drawingSegments("vertical", points, plot), []);
  assert.deepEqual(drawingSegments("vertical", [points[0]], plot), [
    { x1: 10, x2: 10, y1: 0, y2: 100 },
  ]);
  assert.equal(drawingSegments("rectangle", points, plot).length, 4);
  assert.equal(drawingSegments("fibonacci", points, plot).length, 7);
  assert.equal(drawingSegments("ray", points, plot)[0].x2, 100);
});

test("Binance forming candles are identity-, event-time- and boundary-bound", () => {
  const now = day + 10_000;
  const k = {
    s: "BTCUSDT",
    i: "4h",
    t: day,
    T: day + step - 1,
    x: false,
    o: "10",
    c: "11",
    h: "12",
    l: "9",
    v: "30",
    n: 10,
  };
  const event = { e: "kline", E: now, s: "BTCUSDT", k };
  const parse = (input) => currentBinanceCandle(input, "BTCUSDT", "4h", now);
  const active = parse(event);
  assert.equal(active.row.close, 11);
  for (const bad of [
    { ...event, E: now - 46_000 },
    { ...event, s: "ETHUSDT" },
    { ...event, k: { ...k, i: "1h" } },
    { ...event, k: { ...k, x: true } },
    { ...event, k: { ...k, l: "11" } },
    { ...event, k: { ...k, T: day + step } },
  ])
    assert.equal(parse(bad), null);
  assert.equal(
    formingCandleCanFollow(active.row, {
      ...active.row,
      trades: 11,
      volume: 31,
      high: 13,
      close: 13,
    }),
    true,
  );
  assert.equal(
    formingCandleCanFollow(active.row, { ...active.row, trades: 9 }),
    false,
  );
  assert.equal(
    formingCandleCanFollow(active.row, { ...active.row, close: 12 }),
    false,
  );
});

test("chart planner uses deterministic linear risk math and never grants admission", () => {
  const shared = {
    side: "SHORT",
    entry: 100,
    stop: 105,
    accountEquityUsd: 10_000,
    estimatedRoundTripCostPct: 1,
  };
  const budget = tradeRiskBudgetPreview({ ...shared, riskBudgetPct: 2 });
  assert.equal(budget.hypotheticalNotionalCeilingUsd, 3333.33);
  const plan = tradeRiskPreview({
    ...shared,
    positionUsd: 1000,
    target: 90,
    maxAccountRiskPct: 2,
  });
  assert.equal(plan.estimatedStopLossUsd, 50);
  assert.equal(plan.estimatedTotalLossUsd, 60);
  assert.equal(plan.netRiskRewardRatio, 1.5);
  const exact = tradeRiskBudgetPreview({
    side: "LONG",
    entry: 100,
    stop: 98.5,
    accountEquityUsd: 1000,
    riskBudgetPct: 1,
  });
  assert.equal(exact.hypotheticalNotionalCeilingUsd, 666.66);
  assert.equal(
    tradeRiskPreview({
      side: "LONG",
      entry: 100,
      stop: 98.5,
      positionUsd: exact.hypotheticalNotionalCeilingUsd,
      accountEquityUsd: 1000,
      maxAccountRiskPct: 1,
    }).assessment,
    "REVIEW_REQUIRED",
  );
  assert.equal(plan.authorizesTrade, false);
  assert.equal(plan.liquidationPrice, null);
});

test("HELIX chart markers require the owner-journal protocol and exact market timestamp receipt", () => {
  const exchangeAt = new Date(1_800_000_000_000).toISOString();
  const capturedAt = new Date(1_800_000_002_000).toISOString();
  const input = {
    id: "run:10",
    symbol: "BTC",
    market: "BINANCE:USDM:BTCUSDT",
    exchangeAt,
    capturedAt,
    event: {
      protocol: "HELIX_PAPER_V1",
      mode: "FORWARD_PAPER_ONLY",
      action: "WAIT",
      rateKind: "PUBLISHED_LAST_FUNDING_RATE_PROXY",
      receipt: {
        depthExchangeTime: Date.parse(exchangeAt),
        capturedAt: Date.parse(capturedAt),
      },
      decision: {
        version: "v1",
        state: "WAIT",
        reason: "Captured evidence absent",
      },
    },
  };
  assert.equal(readChartHelixMarker(input).decision, "WAIT");
  assert.equal(readChartHelixMarker(input).paperNet, null);
  assert.equal(readChartHelixMarker({ ...input, market: "BTC" }), null);
  assert.equal(
    readChartHelixMarker({ ...input, market: "BINANCE:SPOT:BTCUSDT" }),
    null,
  );
  assert.equal(
    readChartHelixMarker({ ...input, exchangeAt: capturedAt }),
    null,
  );
  assert.equal(
    readChartHelixMarker({ ...input, event: { ...input.event, mode: "LIVE" } }),
    null,
  );
});
