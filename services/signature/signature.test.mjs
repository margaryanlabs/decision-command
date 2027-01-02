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

test("Private gateway authenticates identity and rejects expired, mismatched and stale input", async (t) => {
  const keys = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  );
  const jwk = { ...(await crypto.subtle.exportKey("jwk", keys.publicKey)), kid: "test" };
  const env = {
    ACCESS_TEAM: "test.cloudflareaccess.com",
    ACCESS_AUD: "test-aud",
    FOUNDER_HOST: "founder.example.org",
    FOUNDER_EMAIL: "owner@example.org",
    ACCOUNT_ORIGIN: "https://account.example.org",
    VETO_ACCOUNT_TOKEN: "x".repeat(36),
  };
  const issuer = "https://" + env.ACCESS_TEAM;
  let privateReads = 0,
    offset = 0;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url === issuer + "/cdn-cgi/access/certs") return Response.json({ keys: [jwk] });
    assert.equal(url, env.ACCOUNT_ORIGIN + "/founder/binance");
    assert.equal(init.redirect, "manual");
    assert.equal(init.headers.Authorization, "Bearer " + env.VETO_ACCOUNT_TOKEN);
    privateReads++;
    return Response.json({ observedAt: Date.now() + offset, execution_authorized: false });
  });
  const enc = (x) => Buffer.from(JSON.stringify(x)).toString("base64url");
  async function check(override = {}, tamper = false) {
    const header = enc({ alg: "RS256", kid: jwk.kid });
    const claims = {
      iss: issuer,
      aud: [env.ACCESS_AUD],
      email: env.FOUNDER_EMAIL,
      exp: Math.floor(Date.now() / 1000) + 300,
      ...override,
    };
    const signed = header + "." + enc(claims);
    const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", keys.privateKey, Buffer.from(signed));
    const part = tamper ? header + "." + enc({ ...claims, exp: claims.exp + 500 }) : signed;
    const req = new Request("https://" + env.FOUNDER_HOST + "/api/private/binance", {
      headers: {
        "Sec-Fetch-Site": "same-origin",
        "Cf-Access-Jwt-Assertion": part + "." + Buffer.from(sig).toString("base64url"),
      },
    });
    const result = await founder(req, env);
    assert.match(result.headers.get("cache-control"), /no-store/);
    return result.status;
  }
  for (const bad of [
    { exp: 1 },
    { aud: ["other"] },
    { email: "stranger@example.org" },
    { iss: "https://other.example.org" },
  ])
    assert.equal(await check(bad), 403);
  assert.equal(await check({}, true), 403);
  assert.equal(privateReads, 0);
  assert.equal(await check(), 200);
  assert.equal(privateReads, 1);
  offset = -60000;
  assert.equal(await check(), 403);
});

import { normalizeFlow } from "./flow.mjs";
import { marketApi } from "./hyperliquid.mjs";
test("External venue prints keep the aggressor side and book origin", () => {
  const bids = [["99", "4"]],
    asks = [["101", "2"]],
    sz = "2",
    px = "101",
    symbol = "BTCUSDT";
  const buy = { id: 1, time: stamp, price: px, qty: sz, isBuyerMaker: false };
  const bn = normalizeFlow("BINANCE:SPOT:" + symbol, { bids, asks }, [buy, buy], stamp);
  assert.equal(bn.prints.length, 1);
  assert.equal(bn.prints[0].side, "B");
  assert.equal(bn.receivedOnly, true);
  assert.throws(() => normalizeFlow("BINANCE:USDM:" + symbol, { bids, asks }, [buy], stamp));
  const bybit = normalizeFlow(
    "BYBIT:LINEAR:" + symbol,
    { s: symbol, b: bids, a: asks, ts: stamp },
    { list: [{ symbol, execId: "1", time: stamp, price: px, size: sz, side: "Sell" }] },
    stamp,
  );
  assert.equal(bybit.prints[0].side, "A");
  const okx = normalizeFlow(
    "OKX:SWAP:BTC-USDT-SWAP",
    [{ bids, asks, ts: String(stamp) }],
    [{ instId: "BTC-USDT-SWAP", tradeId: "3", ts: String(stamp), px, sz, side: "buy" }],
    stamp,
  );
  assert.equal(okx.asks[0].px, 101);
  const deribit = normalizeFlow(
    "DERIBIT:FUTURE:BTC-PERPETUAL",
    { bids, asks, instrument_name: "BTC-PERPETUAL", timestamp: stamp },
    {
      trades: [
        {
          instrument_name: "BTC-PERPETUAL",
          trade_id: "4",
          timestamp: stamp,
          price: 101,
          amount: 2,
          direction: "sell",
        },
      ],
    },
    stamp,
  );
  assert.equal(deribit.prints[0].side, "A");
  assert.throws(() =>
    normalizeFlow(
      "OKX:SPOT:ETH-USDT",
      [{ bids, asks, ts: stamp }],
      [{ instId: "BTC-USDT", tradeId: "3", ts: stamp, px, sz, side: "buy" }],
      stamp,
    ),
  );
  assert.throws(() =>
    normalizeFlow("BINANCE:SPOT:" + symbol, { bids, asks }, [buy, { ...buy, qty: "3" }], stamp),
  );
  assert.throws(() => normalizeFlow("BINANCE:SPOT:" + symbol, { bids: asks, asks: bids }, [buy], stamp));
});
test("Bounded fallback keeps real observedAt and never spans a new candle", async (t) => {
  const actual = globalThis.caches;
  let now = stamp + 18000;
  t.mock.method(Date, "now", () => now);
  t.mock.method(globalThis, "fetch", async () => new Response("", { status: 503 }));
  const entry = {
    venue: "Hyperliquid",
    observedAt: stamp + 1000,
    coin: "BTC",
    interval: "1m",
    rows: normalize(rows, "BTC", "1m", stamp).map((x) => ({ ...x, n: 1 })),
  };
  globalThis.caches = { default: { match: async () => Response.json(entry) } };
  try {
    const read = () =>
      marketApi(new Request("https://example.org/api/v1/candles?coin=BTC&interval=1m"), {});
    const d = await (await read()).json();
    assert.equal(d.observedAt, stamp + 1000);
    assert.equal(d.refreshDelayed, true);
    now = stamp + 39000;
    assert.equal((await read()).status, 503);
    entry.observedAt = stamp + 54000;
    now = stamp + 61000;
    assert.equal((await read()).status, 503);
  } finally {
    if (actual) globalThis.caches = actual;
    else delete globalThis.caches;
  }
});

import { readFred } from "./macro.mjs";
test("Public series retain input periods and do not fill missing months", () => {
  const now = Date.parse("2026-03-24");
  const fixture = (id, data) => readFred("observation_date," + id + "\n" + data, id, now);
  const cpi = fixture("CPIAUCNS", "2025-02-01,300\n2025-12-01,\n2026-02-01,312");
  assert.ok(Math.abs(cpi.value - 4) < 1e-8);
  assert.equal(cpi.inputs[0][0], "2025-02-01");
  assert.equal(fixture("PAYEMS", "2026-01-01,100\n2026-02-01,98").value, -2);
  assert.equal(fixture("DGS10", "2026-03-23,4.4\n2026-03-24,.").date, "2026-03-23");
  assert.throws(() => fixture("DGS10", "2025-10-01,4.0"));
  assert.throws(() => fixture("CPIAUCNS", "2025-01-01,310\n2026-02-01,320"));
  assert.throws(() => fixture("UNRATE", "2026-04-01,4"));
  assert.throws(() => fixture("UNRATE", "2026-02-01,4\n2026-02-01,5"));
});
