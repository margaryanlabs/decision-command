let report = null,
  refreshing = false,
  portfolio = null;
const replaceRows = (a, b) => a.splice(0, a.length, ...b);
function renderSystemState() {
  const live = report && Date.now() - report.at < 45000;
  byId("hdrFeedText").textContent = live
    ? "Snapshot · " + utc(report.at)
    : refreshing
      ? "Connecting…"
      : "Refresh needed";
  byId("systemStateBanner").classList.toggle("hidden", !!live || refreshing);
  byId("systemStateText").textContent = "Market data unavailable. Waiting for a fresh snapshot.";
  sendFrame("status", { ok: !!live });
}
function clocks() {
  const date = new Date();
  function local(zone) {
    return date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: zone });
  }
  const sessions = [];
  for (const [zone, label, i, j, open, close] of [
    ["America/New_York", "New York", 913, 915, 570, 960],
    ["Europe/London", "London", 929, 931, 480, 990],
    ["Asia/Tokyo", "Tokyo", 936, 938, 540, 930],
  ]) {
    const hh = local(zone),
      mins = Number(hh.slice(0, 2)) * 60 + Number(hh.slice(3));
    const weekday = !["Sat", "Sun"].includes(
      date.toLocaleDateString("en-US", { timeZone: zone, weekday: "short" }),
    );
    const on = weekday && mins >= open && mins < close;
    bind(i, on ? "Core hours" : "Off hours");
    bind(j, hh);
    if (on) sessions.push(label);
  }
  bind(484, date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }));
  bind(486, sessions.join(" · ") || "Crypto · 24/7");
  bind(549, sessions.join(" · ") || "Crypto · 24/7");
  bind(487, local("America/New_York") + " NY");
  bind(905, utc(+date));
  bind(923, local("UTC"));
  bind(916, "Local hours · holidays excluded from model");
}
function drawReport(r) {
  const { markets, up, down, count, breadth, regime, oi, volume, weighted, median, funded, at } = r;
  const rank = [...markets].sort((a, b) => b.delta - a.delta);
  const edges = [...rank.slice(0, 4), ...rank.slice(-4)];
  const stress = down / count,
    negative = down > up;
  const counts = bind(568, (negative ? down : up) + " of " + count);
  counts.nextSibling.textContent = negative ? " markets are down." : " markets are up.";
  const summary =
    rank[0].name +
    " " +
    pct(rank[0].delta) +
    " · " +
    rank.at(-1).name +
    " " +
    pct(rank.at(-1).delta) +
    " over 24h. " +
    pct(weighted) +
    " OI-weighted annualized funding.";
  const stats = {
    552: "Hyperliquid · " + count + " Markets",
    571: summary,
    581: regime,
    593: "Declining share " + stress.toFixed(2),
    602: Math.round(breadth) + "%",
    609: up + " Advancing",
    610: down + " Declining",
    617: usd(volume),
    618: count + " active perps",
    624: usd(oi),
    625: "Mark × open interest",
    631: pct(weighted),
    656: summary + " Gross OI " + usd(oi) + ".",
    662: "Watch changes in participation and funding. Open interest does not identify the direction of positions.",
    668: "Regime uses advancing share. Below 35% is risk-off, above 65% is risk-on. Otherwise neutral.",
    680: "Resume " + scopeCoin + " " + scopeTf.toUpperCase() + " Chart",
    685:
      "Hyperliquid · " +
      utc(at) +
      " · mark vs previous day · funding × 8760 · " +
      funded.length +
      " rates with OI.",
    686: "Macro observations use published periods, not live ticks.",
    727: "4 observations",
    767: pct(funded[0]?.apr) + " to " + pct(funded.at(-1)?.apr),
    792: "Median " + pct(median),
    833: regime,
    845: stress.toFixed(2),
    850: "Declining share",
    854: funded.filter((x) => Math.abs(x.apr) > 100).length + " above ±100% APR",
    858: "Not measured",
    992: "BACKTEST",
    994: "Research",
    1001: "Unverified",
    1006: "Not authorized",
  };
  for (const [i, v] of Object.entries(stats)) bind(i, v);
  for (const i of [581, 602, 631, 833]) {
    const e = bind(i, stats[i]);
    e.style.color = (i === 631 ? weighted >= 0 : breadth > 65)
      ? "var(--positive)"
      : i === 631 || breadth < 35
        ? "var(--negative)"
        : "var(--text-primary)";
  }
  byId("advance").style.width = breadth + "%";
  byId("riskArc").setAttribute("stroke-dashoffset", 125.6 * (1 - stress));
  const steps = [...byId("spectrum").children];
  steps.forEach((el, i) => {
    el.style.background =
      i === Math.min(4, Math.floor(breadth / 20))
        ? breadth < 35
          ? "var(--negative)"
          : breadth > 65
            ? "var(--positive)"
            : "var(--text-primary)"
        : "var(--border-strong)";
    el.style.opacity = 1;
  });
  [774, 778, 782, 786].forEach((id, i) => {
    const m = funded[Math.round(((funded.length - 1) * i) / 3)];
    const el = bind(id, m ? m.name + " " + Math.round(m.apr) + "%" : "—");
    el.parentElement.style.left = i < 3 ? [2, 33, 66][i] + "%" : "auto";
    el.style.color = m?.apr >= 0 ? "var(--positive)" : "var(--negative)";
  });
  replaceRows(
    MARKETS,
    markets.map((m) => ({
      sym: m.name,
      name: "Hyperliquid",
      price: quotePrice(m.mark),
      vol: usd(m.volume),
      oi: usd(m.oiUsd),
      fund: pct(m.apr),
      deltas: { "24H": m.delta },
      spark: [],
    })),
  );
  replaceRows(
    HEATMAP_TILES,
    edges.map((x) => ({ sym: x.name, val: x.delta, chg: pct(x.delta), note: usd(x.volume) + " vol" })),
  );
  replaceRows(
    ORACLE_OPPS,
    [rank[0], rank[1], rank.at(-2), rank.at(-1)].filter(Boolean).map((m) => ({
      id: m.name,
      sym: m.name,
      title: m.delta > 0 ? "Relative strength" : "Relative weakness",
      status: "Loading bars",
      statusKey: "pending",
      horizon: "24H",
      metric1Label: "24h move",
      metric1Val: pct(m.delta),
      metric1Tone: m.delta >= 0 ? "text-pos" : "text-neg",
      metric2Label: "Funding APR",
      metric2Val: pct(m.apr),
      metric2Tone: "text-sec",
      spark: [],
      positiveSpark: m.delta > 0,
      summary: "Rank " + (rank.indexOf(m) + 1) + " / " + count + " · " + usd(m.volume) + " volume",
      evidence: quotePrice(m.prev) + " → " + quotePrice(m.mark) + " · " + utc(at),
      risks: "Price rank alone does not establish persistence.",
      confirmation: "Recheck closed bars in ORACLE.",
      invalidation: "Outside the top or bottom two by 24h return.",
    })),
  );
}
async function pulses() {
  const current = report;
  if (!current) return;
  await Promise.all(
    [...new Set([...state.pulseAssets, ...ORACLE_OPPS.map((o) => o.sym)])].map(async (coin) => {
      const m = MARKETS.find((x) => x.sym === coin);
      if (!m) return;
      const bars = closed(await requestData("bars", { coin, interval: "15m" }));
      if (report !== current || bars.length < 21 || !MARKETS.includes(m)) return;
      m.spark = bars.slice(-24).map((b) => b.c);
      for (const [tf, back] of [
        ["15M", 1],
        ["1H", 4],
        ["4H", 16],
      ])
        m.deltas[tf] = 100 * (bars.at(-1).c / bars.at(-back - 1).c - 1);
      if (state.pulseAssets.includes(coin)) renderMarketPulse();
      const opp = ORACLE_OPPS.find((x) => x.sym === coin);
      if (opp) {
        opp.spark = m.spark;
        const range = bars.slice(-21, -1);
        const last = bars.at(-1),
          high = Math.max(...range.map((b) => b.h)),
          low = Math.min(...range.map((b) => b.l));
        const confirmation = last.c > high || last.c < low;
        opp.status = confirmation ? "Monitoring" : "Awaiting Confirmation";
        opp.statusKey = confirmation ? "monitor" : "confirm";
        opp.confirmation =
          "15m close " +
          quotePrice(last.c) +
          " · prior range " +
          quotePrice(low) +
          " – " +
          quotePrice(high) +
          " · " +
          utc(last.T);
      }
      if (coin === scopeCoin || coin === state.pulseAssets[0]) {
        const range = 100 * (Math.max(...m.spark) / Math.min(...m.spark) - 1);
        bind(802, pct(range));
        bind(807, coin + " · 24 × 15m close range");
        byId("volbar").style.width = Math.min(100, range * 10) + "%";
      }
    }),
  );
  if (report !== current) return;
  for (const o of ORACLE_OPPS) if (o.statusKey === "pending") o.status = "Bars unavailable";
  renderMarketPulse();
  renderOracleRadar();
  lucide.createIcons();
}
async function refresh() {
  if (refreshing || document.hidden) return;
  refreshing = true;
  renderSystemState();
  const d = await requestData("markets");
  report = derived(d);
  refreshing = false;
  state.systemState = report ? "live" : "disconnected";
  if (report) {
    drawReport(report);
    if (!state.pulseAssets.includes(scopeCoin) && MARKETS.some((m) => m.sym === scopeCoin))
      state.pulseAssets = [scopeCoin, ...state.pulseAssets.slice(0, 4)];
  } else {
    for (const a of [MARKETS, HEATMAP_TILES, ORACLE_OPPS]) a.length = 0;
    clearMarketStats();
    bind(568, "Waiting for markets").nextSibling.textContent = "";
  }
  clocks();
  renderAll();
  void pulses();
}
function buildStructuredAiReply(prompt, ctx) {
  const r = report && Date.now() - report.at < 45000 ? report : null;
  const m = r?.markets.find((x) => (ctx + " " + prompt).split(/\s+/).includes(x.name));
  return {
    headline: m
      ? m.name + " · " + quotePrice(m.mark)
      : r
        ? r.regime + " · " + r.up + " / " + r.count + " advancing"
        : "Awaiting fresh market data",
    bullets: m
      ? [
          "Mark vs previous day " + pct(m.delta),
          "Open interest " + usd(m.oiUsd) + " · funding annualized " + pct(m.apr),
          "24h turnover " + usd(m.volume),
        ]
      : r
        ? [
            "24h turnover " + usd(r.volume),
            "OI-weighted funding " + pct(r.weighted),
            "Regime thresholds at 35% and 65% advancing. No entry is inferred.",
          ]
        : [],
    source: r ? "Hyperliquid · " + utc(r.at) : "Offline",
    followups: r ? r.markets.slice(0, 3).map((x) => "Review " + x.name) : [],
  };
}
byId("btnRefreshData").onclick = refresh;
byId("btnRetryFeed").onclick = refresh;
requestData("watch").then((items) => {
  state.watchlist = items || [];
  renderPersonalRadar();
});
function macroReceiptLabel(record) {
  const name=record.provider==="fred" ? "US 10Y · FRED" : "EUR/USD · Twelve Data";
  if (!["LIVE","DELAYED"].includes(record.status) || !Number.isFinite(record.value) ||
      !Number.isFinite(record.period_ms) || !Number.isFinite(record.received_ms))
    return name+" · "+record.status;
  const date=(ms)=>new Date(ms).toISOString().replace("T"," ").slice(0,19)+" UTC";
  const value=record.provider==="fred" ? record.value.toFixed(2)+"%" : record.value.toFixed(5);
  return name+" "+value+" · "+record.status+" · period "+date(record.period_ms)+
    " · received "+date(record.received_ms);
}
const refreshMacro = () =>
  Promise.all([requestData("macro"),requestData("quant-macro")]).then(([d,quant]) => {
    for (const [i, n] of [951, 955, 959].entries()) {
      const v = d?.BLS?.[i];
      const label = bind(
        n,
        v && Number.isFinite(v.value) ? v.value.toFixed(i === 1 ? 0 : 2) + (i === 1 ? "k" : "%") + " · " + v.period : "—",
      );
      if (v && label) {
        label.title = v.source + " · " + v.id + " · " + v.period;
        if (i === 1) label.style.color = v.value < 0 ? "var(--negative)" : "var(--text-primary)";
      }
    }
    bind(
      964,
      [
        Array.isArray(d?.BLS)
          ? d.BLS.map((v) => (v ? v.id + " · " + v.source : "—")).join(" / ")
          : "BLS unavailable",
        d?.ECB?.period ? "ECB EUR/USD " + d.ECB.value + " · " + d.ECB.period : "ECB unavailable",
        ...(quant?.status==="RECORDED" && quant.source==="veto.quant.v3" &&
            quant.execution_authorized===false && Array.isArray(quant.rows)
          ? quant.rows.map(macroReceiptLabel)
          : ["Quant macro unavailable", d?.FRED?.date ?
              "US 10Y · direct FRED "+d.FRED.value+"% · "+d.FRED.date : "FRED unavailable"]),
        "Event calendar unavailable",
      ].join(" · "),
    );
  });
refreshMacro();
setInterval(
  () => {
    if (!document.hidden) refreshMacro();
  },
  60 * 1000,
);
document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshMacro(); });
const refreshAccount = () =>
  requestData("account").then((d) => {
    portfolio = fresh(d) ? d : null;
    d = portfolio;
    bind(
      868,
      d
        ? usd(d.equity == null ? null : Number(d.equity)) + " · USD-M · " + utc(d.observedAt)
        : "Account disconnected",
    );
    bind(870, "Portfolio");
    renderPersonalRadar();
  });
refreshAccount();
setInterval(() => {
  if (portfolio && !document.hidden) refreshAccount();
}, 20000);
setInterval(() => {
  if (portfolio && !fresh(portfolio)) {
    portfolio = null;
    bind(868, "Account disconnected");
    renderPersonalRadar();
  }
}, 3000);
renderAll();
clocks();
refresh();
setInterval(() => {
  if (report && Date.now() - report.at >= 45000) {
    report = null;
    renderSystemState();
    clearMarketStats();
    for (const a of [MARKETS, HEATMAP_TILES, ORACLE_OPPS]) a.length = 0;
    renderMarketPulse();
    renderHeatmap();
    renderOracleRadar();
    renderPersonalRadar();
  }
}, 3000);
setInterval(refresh, 20000);
document.addEventListener("visibilitychange", refresh);

function clearMarketStats() {
  for (const node of document.querySelectorAll("[data-feed]")) {
    const index = Number(node.dataset.feed);
    if ((index >= 868 && index <= 964) || index >= 992) continue;
    node.textContent = "—";
  }
  byId("riskArc").setAttribute("stroke-dashoffset", 125.6);
  byId("advance").style.width = byId("volbar").style.width = "0%";
  for (const node of byId("spectrum").children) node.style.opacity = 0;
  bind(568, "Waiting for markets").nextSibling.textContent = "";
}
