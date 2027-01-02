const byId = (id) => document.getElementById(id);
const scopeCoin = /^(?:[A-Za-z0-9][A-Za-z0-9_.:-]{0,49}|@[0-9]{1,6}|PURR\/USDC)$/.test(
  routeOptions.get("asset") || "",
)
  ? routeOptions.get("asset")
  : "BTC";
const scopeTf = /^(1m|3m|5m|15m|30m|1h|2h|4h|6h|8h|12h|1d)$/.test(routeOptions.get("interval"))
  ? routeOptions.get("interval")
  : "15m";
const sendFrame = (kind, fields = {}) => parent.postMessage({ channel: "signature", kind, ...fields }, "*");
let commandId = 0;
function requestData(kind, fields = {}) {
  const id = ++commandId;
  return new Promise((resolve) => {
    const finish = (data) => {
      removeEventListener("message", on);
      clearTimeout(timeout);
      resolve(data);
    };
    function on(e) {
      if (e.source === parent && e.data?.channel === "signature-result" && e.data.id === id)
        finish(e.data.data);
    }
    const timeout = setTimeout(() => finish(null), 15000);
    addEventListener("message", on);
    sendFrame(kind, { id, ...fields });
  });
}
function jump(path, coin = scopeCoin, interval = scopeTf) {
  sendFrame("goto", { path, coin, interval });
}
const utc = (t) => new Date(t).toISOString().slice(11, 19) + " UTC";
const pct = (n) => (Number.isFinite(n) ? (n > 0 ? "+" : "") + n.toFixed(2) + "%" : "—");
const usd = (n) =>
  Number.isFinite(n)
    ? "$" + n.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 2 })
    : "—";
const quotePrice = (n) =>
  Number.isFinite(n) ? "$" + n.toLocaleString("en-US", { maximumSignificantDigits: 8 }) : "—";
const fresh = (d) => !!d && Math.abs(Date.now() - d.observedAt) < 45000;
function derived(d) {
  if (!fresh(d)) return null;
  const markets = d.markets
    .filter((x) => x.mark > 0 && x.prev > 0)
    .map((x) => ({
      ...x,
      delta: 100 * (x.mark / x.prev - 1),
      oiUsd: x.oi == null ? null : x.oi * x.mark,
      apr: x.funding == null ? null : x.funding * 876000,
    }))
    .sort((a, b) => b.volume - a.volume);
  if (!markets.length) return null;
  const count = markets.length,
    up = markets.filter((x) => x.delta > 0).length,
    down = markets.filter((x) => x.delta < 0).length;
  const breadth = (100 * up) / count,
    regime = breadth > 65 ? "Risk-On" : breadth < 35 ? "Risk-Off" : "Neutral";
  const funded = markets.filter((x) => x.oiUsd > 0 && x.apr != null).sort((a, b) => a.apr - b.apr);
  const sum = (rows, f) => rows.reduce((v, x) => v + f(x), 0);
  const oi = sum(markets, (x) => x.oiUsd || 0),
    volume = sum(markets, (x) => x.volume);
  const weighted = sum(funded, (x) => x.apr * x.oiUsd) / sum(funded, (x) => x.oiUsd);
  const median =
    (funded[Math.floor(funded.length / 2)]?.apr + funded[Math.floor((funded.length - 1) / 2)]?.apr) / 2;
  return {
    markets,
    up,
    down,
    count,
    breadth,
    regime,
    oi,
    volume,
    weighted,
    median,
    funded,
    at: d.observedAt,
  };
}
function bind(index, value) {
  const node = document.querySelector('[data-feed="' + index + '"]');
  if (node) node.textContent = value ?? "—";
  return node;
}
const escapeText = (s) =>
  String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
function closed(snapshot) {
  return fresh(snapshot)
    ? snapshot.rows
        .filter((x) => x.T < snapshot.observedAt)
        .map((b, idx) => ({
          idx,
          t: b.t,
          T: b.T,
          time: new Date(b.t).toISOString().slice(11, 16),
          o: +b.o,
          h: +b.h,
          l: +b.l,
          c: +b.c,
          vol: +b.v,
        }))
    : [];
}
