import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { api, normalize, admit } from "./markets.mjs";
import { validateBars, listings } from "./hyperliquid.mjs";
import { founder } from "./access.mjs";

const stamp = 120000;
const rows = [
  [0, 1, 3, 1, 2, 5],
  [60000, 2, 4, 1, 2, 10],
];
test("Venue, interval, close time and duplicate rules", () => {
  const bars = normalize([...rows].reverse().concat([rows[1]]), "OKX:SPOT:TEST", "1m", stamp);
  assert.equal(bars.length, 2);
  assert.equal(bars[1].T, 119999);
  assert.equal(bars[0].n, null);
  for (const bad of [
    [0, 2, 3, 1, 1, 1],
    [120000, 1, 0, 3, 2, 0],
    [120000, 1, 3, 1, 2, -1],
    [121000, 1, 3, 1, 2, 0],
  ])
    assert.throws(() => normalize(rows.concat([bad]), "X", "1m", stamp));
  assert.throws(() => normalize(rows, "X", "1m", stamp + 60000));
  assert.throws(() => normalize([rows[0], [120000, 2, 4, 1, 2, 3]], "X", "1m", stamp));
});
test("Hyperliquid rejects mismatched identities, stale rows and empty feeds", () => {
  const data = normalize(rows, "BTC", "1m", stamp).map((x) => ({ ...x, n: 1 }));
  assert.equal(validateBars(data, "BTC", "1m", stamp).length, 2);
  assert.throws(() => validateBars(data, "ETH", "1m", stamp));
  assert.throws(() => validateBars(data, "BTC", "1m", stamp + 60000));
  assert.throws(() => listings([{ universe: [] }, []]));
});
test("Unauthenticated preview never reaches private upstream", async () => {
  const res = await founder(new Request("https://preview.workers.dev/api/private/binance"), {
    ACCOUNT_ORIGIN: "https://example.org",
  });
  assert.equal(await res.json(), null);
  assert.match(res.headers.get("Cache-Control"), /no-store/);
  const reject = await founder(new Request("https://founder.example.org/api/private/binance"), {
    ACCOUNT_ORIGIN: "https://example.org",
  });
  assert.equal(reject.status, 403);
});
test("No mutation verbs or arbitrary upstream hosts", async () => {
  for (const route of [
    "catalog?venue=OTHER&type=SPOT",
    "candles?coin=BINANCE:SPOT:..&interval=1m",
    "flow?coin=OKX:SWAP:X:Z",
    "candles?coin=BTC&interval=unknown",
    "macro?url=https://example.org",
  ]) {
    assert.equal((await api(new Request("https://example.org/api/v1/" + route), {}, {})).status, 400);
  }
  assert.equal(
    (await api(new Request("https://example.org/api/v1/markets", { method: "POST" }), {}, {})).status,
    405,
  );
  for (let i = 0; i < 180; i++) assert.equal(admit("fixture", 1), true);
  assert.equal(admit("fixture", 60001), true);
});
test("ORACLE uses only prior range and excludes the unclosed bar", () => {
  const source = readFileSync(new URL("oracle.js", import.meta.url), "utf8");
  const common = readFileSync(new URL("common.js", import.meta.url), "utf8");
  const { study, closed } = runInNewContext(
    common + source.slice(0, source.indexOf("function buildBars")) + ";({study,closed})",
    { routeOptions: new URLSearchParams() },
  );
  const history = Array.from({ length: 24 }, (_, i) => ({
    t: i * 60000,
    T: (i + 1) * 60000 - 1,
    o: 2,
    c: i === 22 ? 4 : 2,
    h: i === 22 ? 5 : 3,
    l: 1,
    v: 4,
  }));
  const now = Date.now();
  const snapshot = {
    observedAt: now,
    rows: history.map((b) => ({ ...b, t: b.t - 23 * 60000 + now, T: b.T - 23 * 60000 + now })),
  };
  const bars = closed(snapshot),
    r = study(bars);
  assert.equal(bars.length, 23);
  assert.equal(r.high, 3);
  assert.equal(r.status, "ABOVE");
  assert.equal(closed({ ...snapshot, observedAt: Date.now() - 60000 }).length, 0);
});

import { depth, trades } from "./hyperliquid.mjs";
test("Books and prints enforce age, identity, order and deduplication", () => {
  const bid = { px: "99", sz: "4" },
    ask = { px: "100", sz: "1" };
  const book = { coin: "BTC", time: stamp, levels: [[bid], [ask]] };
  assert.equal(depth(book, "BTC", stamp).bids[0].px, 99);
  assert.throws(() => depth(book, "ETH", stamp));
  assert.throws(() => depth({ ...book, levels: [[ask], [bid]] }, "BTC", stamp));
  assert.throws(() => depth(book, "BTC", stamp + 31000));
  const print = { ...bid, coin: "BTC", tid: 1, side: "A", time: stamp };
  assert.equal(trades([print, print], "BTC", stamp).prints.length, 1);
  assert.throws(() => trades([print], "BTC", stamp + 61000));
});
const { exposure, correlation } = runInNewContext(
  readFileSync(new URL("risk.js", import.meta.url), "utf8") + ";({exposure,correlation})",
);
test("No assumed book size, peak or leverage. Aggregate same-symbol exposures", () => {
  const rows = [
    { symbol: "A", notional: 100 },
    { symbol: "B", notional: 100 },
    { symbol: "A", notional: 300 },
  ];
  assert.equal(exposure(rows, 0, 0).leverage, null);
  assert.equal(exposure(rows, 10, 9).drawdown, null);
  const view = exposure(rows, 250, 500);
  assert.equal(view.leverage, 2);
  assert.equal(view.drawdown, 50);
  assert.equal(view.concentration, 80);
});
test("Correlation cannot bridge missing candles or count unpaired hourly returns", () => {
  const a = Array.from({ length: 25 }, (_, i) => ({ t: i * 3600000, c: 10 + i }));
  assert.equal(correlation(a, a).count, 24);
  assert.ok(
    Math.abs(
      correlation(
        a,
        a.map((x) => ({ ...x, c: 1 / x.c })),
      ).value + 1,
    ) < 1e-10,
  );
  assert.equal(
    correlation(
      a,
      a.filter((_, i) => i !== 12),
    ),
    null,
  );
  assert.equal(
    correlation(
      a,
      a.map((x) => ({ ...x, c: 1 })),
    ),
    null,
  );
});
