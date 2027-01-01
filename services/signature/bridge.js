// Privileged fetches stay outside the opaque, sandboxed Signature documents.
(() => {
  const valid = /^(?:[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,49}|@\d{1,6}|PURR\/USDC)$/;
  const frame = () => document.querySelector("iframe.sig-panel");

  const ownMarket = (s) => typeof s === "string" && valid.test(s) && !s.includes("..") && !s.includes("::");
  const tf = /^(1m|3m|5m|15m|30m|1h|2h|4h|8h|12h|1d)$/;
  const inflight = new Map(),
    cache = new Map();
  async function read(path, ttl = 3000) {
    let hit = cache.get(path);
    if (hit && Date.now() - hit.observedAt < ttl) return hit;
    if (!inflight.has(path))
      inflight.set(
        path,
        (async () => {
          const res = await fetch("/api/v1/" + path, {
            cache: "no-store",
            credentials: "omit",
            signal: AbortSignal.timeout(12500),
          });
          if (!res.ok) throw Error("unavailable");
          const data = await res.json(),
            age = Date.now() - data.observedAt;
          if (!Number.isFinite(age) || age < -15000 || age > Math.max(45000, ttl * 2)) throw Error("stale");
          if (cache.size > 48) cache.delete(cache.keys().next().value);
          cache.set(path, data);
          return data;
        })().finally(() => inflight.delete(path)),
      );
    return inflight.get(path);
  }
  const bars = async (coin, interval) => {
    if (!ownMarket(coin) || !tf.test(interval)) throw Error("identity");
    const path = "candles?" + new URLSearchParams({ coin, interval });
    const data = await (extra(coin) ? read(path) : window.signature.hyperliquid(path));
    if (
      coin !== data.coin ||
      interval !== data.interval ||
      data.rows.some((r) => r.s !== coin || r.i !== interval)
    )
      throw Error("identity");
    return data;
  };
  const extra = (s) => /^(?:BINANCE|BYBIT|OKX|DERIBIT):[A-Z]+:/.test(s);
  window.signature = {
    extra,
    async candles(coin, interval, count, signal) {
      const data = await bars(coin, interval);
      signal?.throwIfAborted();
      return data.rows
        .slice(-count - 1)
        .map((r) => ({
          openTime: r.t,
          closeTime: r.T,
          open: +r.o,
          high: +r.h,
          low: +r.l,
          close: +r.c,
          volume: +r.v,
          trades: r.n,
        }));
    },
    async catalog(base, signal, progress) {
      const sources = { ...base.sources },
        markets = [...base.markets];
      const groups = [
        "OKX:SPOT",
        "OKX:SWAP",
        "BINANCE:SPOT",
        "BINANCE:USDM",
        "BYBIT:SPOT",
        "BYBIT:LINEAR",
        "BYBIT:INVERSE",
        "DERIBIT:FUTURE",
        "DERIBIT:SPOT",
        "OKX:FUTURES",
        "OKX:OPTION",
        "DERIBIT:OPTION",
        "BYBIT:OPTION",
      ];
      function result() {
        return {
          ...base,
          markets: [...markets],
          sources: { ...sources },
          binanceSpotOk: sources.binanceSpot === "ready",
          binanceUsdmOk: sources.binanceUsdm === "ready",
          coverageComplete: base.coverageComplete && groups.every((x) => sources[x] === "ready"),
        };
      }
      await Promise.all(
        groups.map(async (pair) => {
          const [venue, type] = pair.split(":");
          try {
            const d = await read("catalog?" + new URLSearchParams({ venue, type }), 300000);
            if (!d.markets?.length || d.venue !== venue || d.type !== type) throw Error();
            markets.push(...d.markets);
            sources[pair] = "ready";
          } catch {
            sources[pair] = "unavailable";
          }
          if (venue === "BINANCE") sources[type === "SPOT" ? "binanceSpot" : "binanceUsdm"] = sources[pair];
          if (!signal?.aborted && sources[pair] === "ready") progress?.(result());
        }),
      );
      return result();
    },
  };
  window.addEventListener("message", async (ev) => {
    const el = frame(),
      m = ev.data;
    if (!el || el.contentWindow !== ev.source || m?.channel !== "signature" || ev.origin !== "null") return;
    const src = el.src,
      name = new URL(src).pathname.split("/").at(-1);
    if (!["oracle.html", "today.html", "sentinel.html", "portfolio.html"].includes(name)) return;
    const reply = (data) => {
      if (frame() === el && el.src === src)
        ev.source.postMessage({ channel: "signature-result", id: m.id, data }, "*");
    };
    try {
      if (m.kind === "account" && ["portfolio.html", "today.html", "sentinel.html"].includes(name)) {
        const res = await fetch("/api/private/binance", {
          cache: "no-store",
          credentials: "same-origin",
          redirect: "error",
          signal: AbortSignal.timeout(12000),
        });
        if (!res.ok) return reply(null);
        const a = await res.json();
        if (!a) return reply(null);
        return reply(
          name === "portfolio.html"
            ? a
            : { equity: a.equity, positions: a.positions, observedAt: a.observedAt },
        );
      }
      if (m.kind === "watch") {
        if (Array.isArray(m.items))
          localStorage.setItem("signature.watch", JSON.stringify(m.items.filter(ownMarket).slice(0, 150)));
        return reply(JSON.parse(localStorage.getItem("signature.watch") || "[]").filter(ownMarket));
      }
      if (
        m.kind === "goto" &&
        ownMarket(m.coin) &&
        tf.test(m.interval) &&
        ["oracle", "veto-charts", "sentinel", "veto-ai", "portfolio"].includes(m.path)
      ) {
        sessionStorage.setItem("veto.context", JSON.stringify({ symbol: m.coin, interval: m.interval }));
        location.assign("/" + m.path + "?" + new URLSearchParams({ market: m.coin, interval: m.interval }));
        return;
      }
      if (m.kind === "bars") return reply(await bars(m.coin, m.interval));
      if (m.kind === "markets") return reply(await window.signature.hyperliquid("markets"));
      if (m.kind === "macro") return reply(await read("macro", 900000));
      if (m.kind === "depth" && ownMarket(m.coin) && !extra(m.coin))
        return reply(await read("depth?" + new URLSearchParams({ coin: m.coin }), 5000));
      if (m.kind === "status")
        window.dispatchEvent(
          new CustomEvent("veto-market-status", { detail: { state: m.ok ? "observed" : "unavailable" } }),
        );
    } catch {
      reply(null);
    }
  });
})();
