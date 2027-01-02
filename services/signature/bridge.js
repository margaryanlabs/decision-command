// Privileged fetches stay outside the opaque, sandboxed Signature documents.
(() => {
  const valid = /^(?:[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,49}|@\d{1,6}|PURR\/USDC)$/;
  const frame = () => document.querySelector("iframe.sig-panel");

  const ownMarket = (s) => typeof s === "string" && valid.test(s) && !s.includes("..") && !s.includes("::");
  const tf = /^(1m|3m|5m|15m|30m|1h|2h|4h|6h|8h|12h|1d)$/;
  const inflight = new Map(),
    cache = new Map();
  const duration = (tf) => parseInt(tf) * { m: 60000, h: 3600000, d: 86400000 }[tf.at(-1)];
  async function read(path, ttl = 3000) {
    let hit = cache.get(path);
    const step = path.startsWith("candles?")
      ? duration(new URLSearchParams(path.split("?")[1]).get("interval"))
      : 0;
    if (
      hit &&
      Date.now() - hit.observedAt < ttl &&
      (!step || Math.floor(Date.now() / step) === Math.floor(hit.observedAt / step))
    )
      return hit;
    if (!inflight.has(path))
      inflight.set(
        path,
        (async () => {
          const res = await fetch("/api/v1/" + path, {
            cache: "no-store",
            credentials: "same-origin",
            redirect: "error",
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
  const bars = async (coin, interval, preferQuant = false) => {
    if (!ownMarket(coin) || !tf.test(interval)) throw Error("identity");
    const path = "candles?" + new URLSearchParams({ coin, interval });
    const quantSupported = ["BTC", "ETH"].includes(coin) && ["5m", "1h", "4h"].includes(interval);
    const data = await (extra(coin) ? read(path) : preferQuant && quantSupported
      ? read(path).catch(()=>window.signature.hyperliquid(path)) : window.signature.hyperliquid(path));
    if (Math.floor(data.observedAt / duration(interval)) !== Math.floor(Date.now() / duration(interval)))
      throw Error("boundary");
    if (
      coin !== data.coin ||
      interval !== data.interval ||
      data.rows.some((r) => r.s !== coin || r.i !== interval)
    )
      throw Error("identity");
    return data;
  };
  const extra = (s) => /^(?:BINANCE|BYBIT|OKX|DERIBIT):[A-Z]+:/.test(s);
  const watchKey = "veto-chart-market-favorites-v1";
  function readWatch() {
    try {
      const list = JSON.parse(localStorage.getItem(watchKey) || "[]");
      return Array.isArray(list) ? [...new Set(list.filter(ownMarket))].slice(0, 150) : [];
    } catch {
      return [];
    }
  }
  function saveWatch(items) {
    const clean = [...new Set(items.filter(ownMarket))].slice(0, 150);
    localStorage.setItem(watchKey, JSON.stringify(clean));
    // The native event is sent only to other documents. Sync both pickers in this tab.
    queueMicrotask(() => window.dispatchEvent(new StorageEvent("storage", { key: watchKey })));
    return clean;
  }
  try {
    const old = JSON.parse(localStorage.getItem("signature.watch") || "[]");
    if (Array.isArray(old) && old.length) {
      saveWatch([...readWatch(), ...old]);
      localStorage.removeItem("signature.watch");
    }
  } catch {}
  async function getFlow(coin) {
    if (!ownMarket(coin)) throw Error("identity");
    const key = new URLSearchParams({ coin });
    if (extra(coin)) return read("flow?" + key, 3000);
    const [book, trades] = await Promise.all(
      ["depth", "trades"].map((x) => read(x + "?" + key, 3000).catch(() => null)),
    );
    return {
      coin,
      ...(book?.coin === coin ? book : {}),
      prints: trades?.coin === coin ? trades.prints : [],
    };
  }
  function useFlow(React, coin, replay) {
    const [value, set] = React.useState(null);
    React.useEffect(() => {
      if (replay) return;
      let active = true,
        busy = false;
      async function update() {
        if (!active || busy || document.hidden) return;
        busy = true;
        try {
          const d = await getFlow(coin);
          if (active) set(d?.coin === coin ? d : null);
        } catch {
          if (active) set(null);
        } finally {
          busy = false;
        }
      }
      update();
      const timer = setInterval(update, 7000);
      document.addEventListener("visibilitychange", update);
      return () => {
        active = false;
        clearInterval(timer);
        document.removeEventListener("visibilitychange", update);
      };
    }, [coin, replay]);
    if (replay || value?.coin !== coin) return [];
    const now = Date.now(),
      price = (n) => n.toLocaleString("en-US", { maximumSignificantDigits: 7 });
    const utc = (t) => new Date(t).toISOString().slice(11, 19) + " UTC";
    const time = value.time;
    const result = [];
    const prints = (value.prints || []).filter((x) => Math.abs(now - x.time) < 60000);
    if (prints.length) {
      const delta = prints.reduce((a, x) => a + (x.side === "B" ? x.sz : -x.sz), 0);
      result[0] = price(delta) + " · " + prints.length + " · " + utc(prints[0].time);
    }
    if (Math.abs(now - time) < 30000 && value.bids?.length && value.asks?.length) {
      const n = Math.min(10, value.bids.length, value.asks.length);
      const total = (side) => side.slice(0, n).reduce((a, x) => a + x.sz, 0);
      const b = total(value.bids),
        a = total(value.asks);
      result[1] =
        price(value.bids[0].px) +
        " / " +
        price(value.asks[0].px) +
        " · Δ" +
        n +
        " " +
        ((100 * (b - a)) / (b + a)).toFixed(1) +
        "% · " +
        (value.receivedOnly ? "HTTP " : "") +
        utc(time);
    }
    return result;
  }

  window.signature = {
    readWatch,
    saveWatch,
    useFlow,
    extra,
    async candles(coin, interval, count, signal) {
      const data = await bars(coin, interval);
      signal?.throwIfAborted();
      return data.rows.slice(-count - 1).map((r) => ({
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
        if (ownMarket(m.toggle)) {
          const other = readWatch().filter((x) => x !== m.toggle);
          return reply(saveWatch(m.enabled ? [m.toggle, ...other] : other));
        }
        return reply(readWatch());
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
      if (m.kind === "bars") return reply(await bars(m.coin, m.interval, ["oracle.html", "today.html"].includes(name)));
      if (m.kind === "markets") return reply(await window.signature.hyperliquid("markets"));
      if (m.kind === "macro") return reply(await read("macro", 900000));
      if (m.kind === "quant-macro" && name === "today.html") return reply(await read("quant/macro", 30000));
      if (m.kind === "depth" && extra(m.coin) && ownMarket(m.coin)) return reply(await getFlow(m.coin));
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
