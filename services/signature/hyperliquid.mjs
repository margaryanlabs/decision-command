// Only public Hyperliquid markets. No downstream credentials or user input forwarded.
const spans = {
  "1m": 1,
  "3m": 3,
  "5m": 5,
  "15m": 15,
  "30m": 30,
  "1h": 60,
  "2h": 120,
  "4h": 240,
  "8h": 480,
  "12h": 720,
  "1d": 1440,
};
const valid = (s) =>
  typeof s === "string" &&
  /^(?:(?:[a-zA-Z][a-zA-Z0-9_-]{0,24}:)?[a-zA-Z0-9][a-zA-Z0-9_.-]{0,39}|@[0-9]{1,6}|PURR\/USDC)$/.test(s) &&
  !s.includes("..") &&
  s.length <= 50 &&
  !s.startsWith("BINANCE:");
const json = (data, status = 200, ttl = 0) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": ttl ? "public, max-age=" + ttl : "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    },
  });
async function info(body) {
  const r = await fetch("https://api.hyperliquid.xyz/info", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    redirect: "manual",
    signal: AbortSignal.timeout(6500),
  });
  if (!r.ok) throw Error("exchange " + r.status);
  return r.json();
}
const num = (s) =>
  typeof s === "string" && /^[+-]?\d+(\.\d+)?$/.test(s) && Number.isFinite(+s) ? +s : null;
export function listings(data) {
  const u = data?.[0]?.universe,
    values = data?.[1];
  if (!Array.isArray(u) || !Array.isArray(values) || values.length !== u.length) throw Error("catalog");
  const markets = [];
  for (let i = 0; i < u.length; i++) {
    const a = u[i],
      v = values[i];
    if (!a || a.isDelisted || !valid(a.name) || !v) continue;
    const mark = num(v.markPx),
      prev = num(v.prevDayPx),
      volume = num(v.dayNtlVlm),
      funding = num(v.funding),
      oi = num(v.openInterest);
    if (!(mark > 0 && prev > 0 && volume !== null && volume >= 0)) continue;
    markets.push({
      name: a.name,
      szDecimals: a.szDecimals,
      mark,
      prev,
      volume,
      funding,
      oi,
    });
  }
  if (!markets.length) throw Error("empty");
  return markets;
}
export function validateBars(rows, coin, interval, at) {
  const step = spans[interval] * 60000,
    edge = Math.floor(at / step) * step;
  if (!Array.isArray(rows) || rows.length < 2 || rows.length > 254) throw Error("bars");
  let last = null;
  for (const r of rows) {
    if (
      !r ||
      r.s !== coin ||
      r.i !== interval ||
      !Number.isSafeInteger(r.t) ||
      r.t % step !== 0 ||
      r.T !== r.t + step - 1 ||
      r.t > edge ||
      r.t < edge - 252 * step ||
      (last !== null && r.t !== last + step)
    )
      throw Error("identity");
    const [o, h, l, c, v] = [r.o, r.h, r.l, r.c, r.v].map(num);
    if (
      !(
        l > 0 &&
        o >= l &&
        c >= l &&
        h >= o &&
        h >= c &&
        v !== null &&
        v >= 0 &&
        Number.isSafeInteger(r.n) &&
        r.n >= 0
      )
    )
      throw Error("range");
    last = r.t;
  }
  if (last < edge - step) throw Error("stale");
  return rows;
}
export function depth(data, coin, now) {
  if (data?.coin !== coin || !Number.isSafeInteger(data.time) || Math.abs(data.time - now) > 30000)
    throw Error("stale book");
  const [bids, asks] = data.levels.map((levels, side) =>
    levels.map((x, i) => {
      const px = num(x.px),
        sz = num(x.sz);
      if (!(px > 0 && sz > 0) || (i && (side === 0 ? px >= +levels[i - 1].px : px <= +levels[i - 1].px)))
        throw Error("invalid level");
      return { px, sz };
    }),
  );
  if (!bids.length || !asks.length || bids[0].px >= asks[0].px) throw Error("crossed");
  return { coin, time: data.time, bids, asks };
}
export function trades(data, coin, now) {
  const rows = new Map();
  for (const x of data) {
    if (
      x.coin !== coin ||
      !["A", "B"].includes(x.side) ||
      !Number.isSafeInteger(x.time) ||
      x.time > now + 10000 ||
      !Number.isSafeInteger(x.tid) ||
      !(num(x.px) > 0 && num(x.sz) > 0)
    )
      throw Error("invalid print");
    rows.set(x.tid, { id: x.tid, px: num(x.px), sz: num(x.sz), time: x.time, side: x.side });
  }
  const prints = [...rows.values()].sort((a, b) => b.time - a.time);
  if (!prints.length || now - prints[0].time > 60000) throw Error("stale prints");
  return { coin, prints };
}
// Independent exchange registries. A lost price feed must not disable chart lookup.
export function registry(raw, kind) {
  const simplify = (x) => {
    if (!Array.isArray(x?.universe)) throw Error("registry");
    return {
      universe: x.universe
        .filter((r) => r && !r.isDelisted && valid(r.name))
        .map(({ name, szDecimals, index, tokens }) => ({
          name,
          szDecimals,
          index,
          tokens,
        })),
    };
  };
  if (kind === "hip3") {
    if (!Array.isArray(raw)) throw Error("registry");
    const groups = raw
      .map(simplify)
      .filter((x) => x.universe.length && x.universe.every((r) => r.name.includes(":")));
    if (!groups.length) throw Error("builders");
    return groups;
  }
  const meta = simplify(raw);
  if (!meta.universe.length) throw Error("registry");
  if (kind === "spot")
    meta.tokens = raw.tokens.map(({ name, index, szDecimals }) => ({
      name,
      index,
      szDecimals,
    }));
  return meta;
}
const sources = { spot: "spotMeta", hip3: "allPerpMetas", perp: "meta" };
const inflight = new Map();
async function snapshot(request, ctx, scope, coin, interval) {
  const cache = globalThis.caches?.default;
  const key = new Request(
    new URL(
      "/api/v1/" + scope + (coin ? "?coin=" + encodeURIComponent(coin) + "&interval=" + interval : ""),
      request.url,
    ),
  );
  const hit = await cache?.match(key);
  let available;
  if (hit) {
    const entry = await hit.json();
    const step = spans[interval] * 60000;
    const now = Date.now(),
      age = now - entry.observedAt;
    const aligned =
      scope !== "candles" ||
      (coin === entry.coin &&
        interval === entry.interval &&
        Math.floor(entry.observedAt / step) === Math.floor(now / step));
    if (age >= 0 && aligned) {
      if (age < (Object.hasOwn(sources, scope) ? 90000 : scope === "markets" ? 12000 : 4000)) return entry;
      if ((scope === "candles" || scope === "markets") && age < 35000) available = entry;
    }
  }
  const id = key.url;
  if (inflight.has(id)) return inflight.get(id);
  const pending = (async () => {
    // Read only the requested instrument. validateBars verifies every echoed symbol.
    const at = Date.now(),
      step = spans[interval] * 60000;
    const payload = Object.hasOwn(sources, scope)
      ? {
          kind: scope,
          registry: registry(await info({ type: sources[scope] }), scope),
        }
      : scope === "depth"
        ? depth(await info({ type: "l2Book", coin }), coin, at)
        : scope === "trades"
          ? trades(await info({ type: "recentTrades", coin }), coin, at)
          : scope === "markets"
            ? { markets: listings(await info({ type: "metaAndAssetCtxs" })) }
            : {
                coin,
                interval,
                rows: validateBars(
                  await info({
                    type: "candleSnapshot",
                    req: {
                      coin,
                      interval,
                      startTime: Math.floor(at / step) * step - 252 * step,
                      endTime: at,
                    },
                  }),
                  coin,
                  interval,
                  at,
                ),
              };
    const out = { venue: "Hyperliquid", observedAt: at, ...payload };
    if (cache)
      ctx.waitUntil(
        cache
          .put(
            key,
            json(
              out,
              200,
              Object.hasOwn(sources, scope) ? 90 : ["markets", "candles"].includes(scope) ? 35 : 4,
            ),
          )
          .catch(() => {}),
      );
    return out;
  })().catch((err) => {
    // Preserve the original exchange observation time. Never roll a bar over an interval boundary.
    if (available && Date.now() - available.observedAt < 35000) {
      if (scope === "candles") validateBars(available.rows, coin, interval, Date.now());
      if (
        scope !== "candles" ||
        Math.floor(available.observedAt / (spans[interval] * 60000)) ===
          Math.floor(Date.now() / (spans[interval] * 60000))
      )
        return { ...available, refreshDelayed: true };
    }
    throw err;
  });
  inflight.set(id, pending);
  try {
    return await pending;
  } finally {
    inflight.delete(id);
  }
}
export async function marketApi(request, ctx) {
  const { pathname, searchParams: q } = new URL(request.url);
  if (request.method !== "GET") return json({ error: "READ_ONLY" }, 405);
  const scope =
    pathname === "/api/v1/universe" && Object.hasOwn(sources, q.get("kind"))
      ? q.get("kind")
      : pathname === "/api/v1/depth"
        ? "depth"
        : pathname === "/api/v1/trades"
          ? "trades"
          : pathname === "/api/v1/markets"
            ? "markets"
            : pathname === "/api/v1/candles"
              ? "candles"
              : null;
  if (!scope) return json({ error: "UNKNOWN_ROUTE" }, 404);
  const coin = q.get("coin"),
    interval = q.get("interval");
  if (
    Object.hasOwn(sources, scope)
      ? q.size !== 1
      : scope === "depth" || scope === "trades"
        ? q.size !== 1 || !valid(coin)
        : scope === "markets"
          ? q.size !== 0
          : q.size !== 2 || !valid(coin) || !Object.hasOwn(spans, interval)
  )
    return json({ error: "INVALID_QUERY" }, 400);
  try {
    return json(await snapshot(request, ctx, scope, coin, interval));
  } catch (err) {
    return json(
      {
        error: err.message === "not listed" ? "NOT_LISTED" : "MARKET_UNAVAILABLE",
      },
      err.message === "not listed" ? 404 : 503,
    );
  }
}
