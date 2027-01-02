// Public instruments only. Hyperliquid remains on the R19 envelope.
import { published } from "./macro.mjs";
import { normalizeFlow } from "./flow.mjs";
import { marketApi } from "./hyperliquid.mjs";
const hosts = {
  BINANCE: "https://data-api.binance.vision/api/v3/",
  USDM: "https://fapi.binance.com/fapi/v1/",
  BYBIT: "https://api.bybit.com/v5/market/",
  OKX: "https://www.okx.com/api/v5/",
  DERIBIT: "https://www.deribit.com/api/v2/public/",
};
const families = {
  BINANCE: ["SPOT", "USDM"],
  BYBIT: ["SPOT", "LINEAR", "INVERSE", "OPTION"],
  OKX: ["SPOT", "SWAP", "FUTURES", "OPTION"],
  DERIBIT: ["SPOT", "FUTURE", "OPTION"],
};
const codes = /^[A-Z0-9][A-Z0-9_.-]{0,45}$/i;
const times = {
  "1m": 1,
  "3m": 3,
  "5m": 5,
  "15m": 15,
  "30m": 30,
  "1h": 60,
  "2h": 120,
  "4h": 240,
  "6h": 360,
  "8h": 480,
  "12h": 720,
  "1d": 1440,
};
const active = new Map(),
  deadlines = new Map();
export const response = (data, status = 200, ttl = 0) =>
  Response.json(data, {
    status,
    headers: {
      "Cache-Control": ttl ? "public,max-age=" + ttl : "private,no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    },
  });
export async function download(url, config = {}) {
  const host = new URL(url).host;
  if ((deadlines.get(host) || 0) > Date.now()) throw Error("cooldown");
  const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(8500), ...config });
  if ([418, 429].includes(res.status))
    deadlines.set(
      host,
      Date.now() + 1000 * Math.min(3600, Math.max(10, Number(res.headers.get("retry-after")) || 60)),
    );
  if (!res.ok) throw Error("upstream-" + res.status);
  return res.json();
}
function client(venue, type) {
  const key = type === "USDM" ? "USDM" : venue;
  return async (path, params = {}) => {
    const data = await download(hosts[key] + path + "?" + new URLSearchParams(params));
    if (data.error || data.retCode || (data.code && String(data.code) !== "0")) throw Error("provider");
    return data.result ?? data.data ?? data;
  };
}
export async function catalog(venue, type) {
  const get = client(venue, type),
    list = [];
  if (venue === "BINANCE") {
    for (const m of (await get("exchangeInfo")).symbols)
      if (
        m.status === "TRADING" &&
        (type === "SPOT" ? m.isSpotTradingAllowed !== false : m.contractType === "PERPETUAL")
      )
        list.push([m.symbol, m.baseAsset, m.quoteAsset]);
  } else if (venue === "BYBIT") {
    let cursor = "",
      seen = new Set();
    do {
      if (seen.has(cursor) || seen.size >= 24) throw Error("pagination");
      seen.add(cursor);
      const data = await get("instruments-info", {
        category: type.toLowerCase(),
        ...(type === "SPOT" ? {} : { limit: 1000, cursor }),
      });
      for (const m of data.list)
        if (m.status === "Trading") list.push([m.symbol, m.baseCoin, m.quoteCoin || m.settleCoin]);
      cursor = data.nextPageCursor;
    } while (cursor);
  } else if (venue === "OKX") {
    const groups =
      type === "OPTION" ? (await get("public/underlying", { instType: "OPTION" })).flat() : [null];
    for (const uly of groups)
      for (const m of await get("public/instruments", { instType: type, ...(uly ? { uly } : {}) }))
        if (m.state === "live")
          list.push([m.instId, m.baseCcy || m.instId.split("-")[0], m.quoteCcy || m.instId.split("-")[1]]);
  } else {
    for (const m of await get("get_instruments", {
      currency: "any",
      kind: type.toLowerCase(),
      expired: false,
    }))
      if (m.is_active) list.push([m.instrument_name, m.base_currency, m.quote_currency]);
  }
  const out = new Map();
  for (const [symbol, base, quote] of list) {
    if (![symbol, base, quote].every((x) => typeof x === "string" && codes.test(x) && !x.includes("..")))
      continue;
    const coin = [venue, type, symbol].join(":");
    if (coin.length > 50) continue;
    out.set(coin, {
      coin,
      base,
      quote,
      kind:
        type === "SPOT"
          ? "spot"
          : type === "OPTION"
            ? "option"
            : type.includes("FUTURE") && !symbol.endsWith("PERPETUAL")
              ? "future"
              : "perp",
      venue: venue === "BINANCE" ? "Binance" : venue,
      label: venue + " " + symbol,
      assetClass: "crypto",
      ...(venue === "BINANCE" ? { binanceMarket: type.toLowerCase(), binanceSymbol: symbol } : {}),
    });
  }
  if (!out.size) throw Error("empty");
  return [...out.values()];
}
export function normalize(rows, coin, interval, at) {
  const step = times[interval] * 60000,
    edge = Math.floor(at / step) * step;
  const sorted = new Map();
  for (const [ts, o, h, l, c, v, , q, n] of rows) {
    const t = Number(ts);
    if (
      !Number.isSafeInteger(t) ||
      t % step !== 0 ||
      t > edge ||
      ![o, h, l, c, v].every((x) => x !== null && String(x).trim() !== "" && Number.isFinite(+x)) ||
      !(+l > 0 && +o >= +l && +c >= +l && +h >= +o && +h >= +c && +v >= 0)
    )
      throw Error("invalid bar");
    const row = {
      t,
      T: t + step - 1,
      s: coin,
      i: interval,
      o: String(o),
      h: String(h),
      l: String(l),
      c: String(c),
      v: String(v),
      n: Number.isSafeInteger(n) && n >= 0 ? n : null,
    };
    if (sorted.has(t) && JSON.stringify(row) !== JSON.stringify(sorted.get(t))) throw Error("conflict");
    sorted.set(t, row);
  }
  const bars = [...sorted.values()].sort((a, b) => a.t - b.t).slice(-253);
  if (
    bars.length < 2 ||
    bars.at(-1).t < edge - step ||
    bars.some((b, i) => i && b.t !== bars[i - 1].t + step)
  )
    throw Error("stale or incomplete");
  return bars;
}
async function candles(coin, interval, at) {
  const [venue, type, symbol] = coin.split(":"),
    get = client(venue, type),
    m = times[interval];
  let rows;
  if (venue === "BINANCE") rows = await get("klines", { symbol, interval, limit: 253 });
  if (venue === "BYBIT")
    rows = (
      await get("kline", {
        category: type.toLowerCase(),
        symbol,
        interval: m === 1440 ? "D" : m,
        limit: 253,
      })
    ).list;
  if (venue === "OKX")
    rows = await get("market/candles", {
      instId: symbol,
      bar: interval.replace("h", "H").replace("d", "D") + (m >= 360 ? "utc" : ""),
      limit: 253,
    });
  if (venue === "DERIBIT") {
    const x = await get("get_tradingview_chart_data", {
      instrument_name: symbol,
      resolution: m === 1440 ? "1D" : m,
      start_timestamp: at - 253 * m * 60000,
      end_timestamp: at,
    });
    rows = x.ticks.map((t, i) => [t, x.open[i], x.high[i], x.low[i], x.close[i], x.volume[i]]);
  }
  return { venue, coin, interval, rows: normalize(rows, coin, interval, at) };
}
async function flow(coin) {
  const [venue, type, symbol] = coin.split(":"),
    get = client(venue, type);
  let book, trades, metrics;
  const optional = (endpoint, params) => get(endpoint, params).catch(() => null);
  if (venue === "BINANCE") {
    [book, trades, ...metrics] = await Promise.all([
      get("depth", { symbol, limit: 20 }),
      get("trades", { symbol, limit: 50 }),
      ...(type === "SPOT"
        ? []
        : [optional("premiumIndex", { symbol }), optional("openInterest", { symbol })]),
    ]);
  } else if (venue === "BYBIT") {
    const p = { category: type.toLowerCase(), symbol };
    [book, trades, metrics] = await Promise.all([
      get("orderbook", { ...p, limit: 25 }),
      get("recent-trade", { ...p, limit: 50 }),
      optional("tickers", p),
    ]);
  } else if (venue === "OKX") {
    const p = { instId: symbol };
    [book, trades, ...metrics] = await Promise.all([
      get("market/books", { ...p, sz: 20 }),
      get("market/trades", { ...p, limit: 50 }),
      optional("market/ticker", p),
      ...(type === "SPOT" ? [] : [optional("public/open-interest", { ...p, instType: type })]),
      ...(type === "SWAP" ? [optional("public/funding-rate", p)] : []),
    ]);
  } else {
    const p = { instrument_name: symbol };
    [book, trades, metrics] = await Promise.all([
      get("get_order_book", { ...p, depth: 20 }),
      get("get_last_trades_by_instrument", { ...p, count: 50 }),
      optional("ticker", p),
    ]);
  }
  return { ...normalizeFlow(coin, book, trades, Date.now()), metrics };
}
async function macro(env) {
  const bls = async () => {
    const ids = ["CUUR0000SA0", "CES0000000001", "LNS14000000"],
      yr = new Date().getUTCFullYear();
    const endpoint = "https://api.bls.gov/publicAPI/v2/timeseries/data/";
    // Registered clients can batch series. Public single-series GET uses three years.
    const data = env.BLS_API_KEY
      ? await download(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            seriesid: ids,
            startyear: String(yr - 2),
            endyear: String(yr),
            registrationkey: env.BLS_API_KEY,
          }),
        })
      : {
          Results: {
            series: await Promise.all(
              ids.map(async (id) => {
                try {
                  const result = await download(endpoint + id, { signal: AbortSignal.timeout(4200) });
                  return result.Results?.series?.[0] ?? null;
                } catch {
                  return null;
                }
              }),
            ),
          },
        };
    if (!data.Results?.series?.some(Boolean)) throw Error("provider");
    return ids.map((id, i) => {
      const rows = (data.Results.series.find((s) => s?.seriesID === id)?.data || [])
        .filter((x) => /^M(0[1-9]|1[012])$/.test(x.period))
        .sort((a, b) => (b.year + b.period).localeCompare(a.year + a.period));
      if (!rows[i === 0 ? 12 : 1]) return null;
      const a = rows[0],
        b = rows[i === 0 ? 12 : 1],
        distance = (a.year - b.year) * 12 + Number(a.period.slice(1)) - Number(b.period.slice(1));
      if (distance !== (i === 0 ? 12 : 1)) return null;
      const value = i === 0 ? (a.value / b.value - 1) * 100 : i === 1 ? a.value - b.value : +a.value;
      if (!Number.isFinite(value)) throw Error("invalid");
      const period = a.year + "-" + a.period.slice(1);
      const age = Date.now() - Date.parse(period + "-01");
      if (!Number.isFinite(age) || age < 0 || age > 85 * 86400000) return null;
      return { id, value, period, source: "BLS" };
    });
  };
  const ecb = async () => {
    const d = await download(
      "https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A?lastNObservations=1&format=jsondata",
    );
    return {
      period: d.structure.dimensions.observation[0].values[0].id,
      value: Object.values(Object.values(d.dataSets[0].series)[0].observations)[0][0],
    };
  };
  const fred = async () => {
    if (!env.FRED_API_KEY) return published("DGS10");
    return (
      await download(
        "https://api.stlouisfed.org/fred/series/observations?series_id=DGS10&file_type=json&sort_order=desc&limit=10&api_key=" +
          encodeURIComponent(env.FRED_API_KEY),
      )
    ).observations.find((x) => x.value !== ".");
  };
  async function employment() {
    const direct = await bls().catch(() => []);
    const indicators = await Promise.all(
      ["CUUR0000SA0", "CES0000000001", "LNS14000000"].map(
        (id, i) => direct[i] || published(id).catch(() => null),
      ),
    );
    if (!indicators.some(Boolean)) throw Error("provider");
    return indicators;
  }
  const [BLS, ECB, FRED] = await Promise.all(
    [employment(), ecb(), fred()].map((p) => p.catch((err) => ({ unavailable: diagnostic(err) }))),
  );
  return { BLS, ECB, FRED };
}
const limits = new Map();
export function admit(ip, now = Date.now()) {
  const item = limits.get(ip);
  if (!item || now >= item.until) {
    if (limits.size >= 4096) limits.delete(limits.keys().next().value);
    limits.set(ip, { until: now + 60000, n: 1 });
    return true;
  }
  return ++item.n <= 180;
}
export async function api(request, env, ctx) {
  const u = new URL(request.url),
    q = u.searchParams,
    scope = u.pathname.split("/").at(-1);
  if (request.method !== "GET") return response({ error: "READ_ONLY" }, 405);
  if (!admit(request.headers.get("CF-Connecting-IP") || "local")) return response({ error: "BUSY" }, 429);
  if (
    !["catalog", "flow", "macro", "candles"].includes(scope) ||
    (scope === "candles" && !/^[A-Z]+:[A-Z]+:/.test(q.get("coin")))
  )
    return marketApi(request, ctx);
  const coin = q.get("coin") || "",
    interval = q.get("interval");
  const [venue, type, symbol, ...rest] = coin ? coin.split(":") : [q.get("venue"), q.get("type")];
  if (
    u.pathname !== "/api/v1/" + scope ||
    q.size !== { macro: 0, catalog: 2, flow: 1, candles: 2 }[scope] ||
    (scope !== "macro" &&
      (!Object.hasOwn(families, venue) ||
        !families[venue].includes(type) ||
        rest.length ||
        (scope === "catalog" ? !!coin : !symbol || !codes.test(symbol) || symbol.includes("..")))) ||
    (scope === "candles" && !Object.hasOwn(times, interval))
  )
    return response({ error: "INVALID_QUERY" }, 400);
  q.sort();
  const cache = globalThis.caches?.default,
    key = new Request(scope === "macro" ? u.origin + "/api/v1/macro-cache-v5" : u.href);
  const hit = await cache?.match(key);
  if (
    hit &&
    (scope !== "candles" ||
      Math.floor((await hit.clone().json()).observedAt / (times[interval] * 60000)) ===
        Math.floor(Date.now() / (times[interval] * 60000)))
  )
    return hit;
  if (!active.has(u.href))
    active.set(
      u.href,
      (async () => {
        const at = Date.now();
        const data =
          scope === "catalog"
            ? { venue, type, markets: await catalog(venue, type) }
            : scope === "macro"
              ? await macro(env)
              : scope === "flow"
                ? await flow(coin)
                : await candles(coin, interval, at);
        const bytes = JSON.stringify({ ...data, observedAt: at });
        if (cache)
          ctx.waitUntil(
            cache
              .put(
                key,
                new Response(bytes, {
                  headers: {
                    "Content-Type": "application/json",
                    "Cache-Control":
                      "public,max-age=" + { flow: 2, candles: 4, macro: 900, catalog: 300 }[scope],
                  },
                }),
              )
              .catch(() => {}),
          );
        return bytes;
      })().finally(() => active.delete(u.href)),
    );
  try {
    return new Response(await active.get(u.href), {
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  } catch (err) {
    return response({ error: "MARKET_UNAVAILABLE", reason: diagnostic(err) }, 503);
  }
}

function diagnostic(e) {
  return /^(upstream-[0-9]+|cooldown|provider|empty|gap|invalid|invalid bar|conflict|unconfigured|stale or incomplete)$/.test(
    e.message,
  )
    ? e.message
    : e.name;
}
