let snapshot = null,
  tape = [],
  analysis = null,
  epoch = 0,
  initialized = false,
  watch = [],
  pending = false;
const drawState = new WeakMap();
const candleSource = () => (snapshot?.source==="veto.quant.v3" ? "Quant V3 · " : "Venue · ") +
  snapshot.venue;
function study(bars) {
  if (bars.length < 22) return null;
  const last = bars.at(-1),
    prior = bars.slice(-21, -1);
  const high = Math.max(...prior.map((x) => x.h)),
    low = Math.min(...prior.map((x) => x.l));
  const pivots = [];
  for (let i = 2; i < bars.length - 2; i++) {
    const x = bars[i],
      neighbours = bars.slice(i - 2, i + 3).filter((b) => b !== x);
    if (neighbours.every((y) => y.h < x.h)) pivots.push({ idx: x.idx, p: x.h, tag: "H" });
    if (neighbours.every((y) => y.l > x.l)) pivots.push({ idx: x.idx, p: x.l, tag: "L" });
  }
  const sweep =
    last.h > high && last.c <= high
      ? "Upper wick rejection"
      : last.l < low && last.c >= low
        ? "Lower wick rejection"
        : "No rejected range break";
  const status = last.c > high ? "ABOVE" : last.c < low ? "BELOW" : "RANGE";
  const move = (last.c / prior[0].c - 1) * 100;
  const near = last.c - low < high - last.c ? low : high;
  const distance = Math.abs(last.c - near);
  const prox = high > low ? Math.max(0, Math.round(100 * (1 - distance / (high - low)))) : null;
  return { high, low, last, prior, pivots, sweep, status, move, prox, near };
}
function buildBars(asset) {
  return snapshot?.coin === asset.sym && fresh(snapshot) ? tape : [];
}
function planTime() {
  return fresh(snapshot) ? utc(snapshot.observedAt) : "Awaiting data";
}
function confidence() {
  const a = getAsset(state.activeSymbol);
  return a && a.sym === snapshot?.coin && fresh(snapshot) && analysis;
}
function chartStages(host, bars, x, y, width, compact) {
  const svg = host.querySelector("svg"),
    s = analysis;
  if (!svg || !s) return;
  const prev = drawState.get(host);
  const wasPaused = prev?.paused;
  if (prev?.timer) clearInterval(prev.timer);
  const visible = s.pivots.filter((p) => bars.some((b) => b.idx === p.idx));
  const line = (a, b, c, d) => "M" + a + "," + b + " L" + c + "," + d;
  const end = width - 5,
    center = width * 0.56,
    last = s.last;
  const tick = x(last.idx),
    range = y(s.low) - y(s.high);
  const stages = [
    ["Candles", "Closed OHLCV · " + bars.length + " shown · " + scopeTf, ""],
    [
      "Market structure",
      "20-bar change " + pct(s.move),
      visible.map((p, i) => (i ? "L" : "M") + x(p.idx) + "," + y(p.p)).join(" "),
    ],
    [
      "Swing points",
      "Two lower highs or higher lows on each side. " + visible.length + " visible pivots.",
      visible.map((p) => line(x(p.idx) - 3, y(p.p), x(p.idx) + 3, y(p.p))).join(" "),
    ],
    [
      "Support / resistance",
      "Prior 20 closed bars · " + fmtNum(s.low) + " – " + fmtNum(s.high),
      line(8, y(s.low), end, y(s.low)) + " " + line(8, y(s.high), end, y(s.high)),
    ],
    ["Liquidity", s.sweep + " · last closed bar vs prior 20.", line(center, y(s.near), end, y(s.near))],
    [
      "Confirmation",
      s.status + " · close " + fmtNum(last.c) + " vs prior range",
      line(tick - 5, y(last.c), tick + 4, y(last.c)),
    ],
    [
      "Alternative scenarios",
      "A close above " + fmtNum(s.high) + " breaks higher. Below " + fmtNum(s.low) + " breaks lower.",
      line(center, y(last.c), end, y(s.high)) + " " + line(center, y(last.c), end, y(s.low)),
    ],
    [
      "Invalidation",
      "A close back inside invalidates an outside break. Either outside close invalidates the range.",
      line(8, y(s.near), width * 0.43, y(s.near)),
    ],
    [
      "Evidence",
      candleSource() + " · " + snapshot.coin + " · " + new Date(last.T).toISOString() + " · V " + last.vol,
      line(tick, y(last.h), tick, y(last.l)),
    ],
  ];
  const ns = "http://www.w3.org/2000/svg";
  let controls = byId(host.id + "Controls");
  if (!controls) {
    controls = document.createElement("div");
    controls.id = host.id + "Controls";
    controls.className = "text-[10px] text-mut space-y-1 py-1";
    host.after(controls);
  }
  controls.innerHTML =
    '<div class="flex items-center gap-1 flex-wrap">' +
    ["Pause", "Replay", "Stop", "Inspect", "Ask VETO"]
      .map(
        (k) =>
          '<button type="button" class="btn-ghost px-1.5 py-1 rounded" data-action="' +
          k +
          '">' +
          k +
          "</button>",
      )
      .join("") +
    '</div><div data-trace role="status"></div>';
  const trace = controls.lastElementChild;
  const nodes = stages.map(([name, note, d], i) => {
    const g = document.createElementNS(ns, "path");
    for (const [k, v] of Object.entries({
      d,
      fill: "none",
      stroke: i === 7 ? "var(--accent-burgundy)" : i === 5 ? "var(--accent-jade)" : "var(--text-secondary)",
      "stroke-width": i === 2 ? 4 : 1.4,
      "stroke-linecap": "round",
      pathLength: 1,
      "stroke-dasharray": 1,
      "aria-label": name,
      role: "button",
      tabindex: 0,
    }))
      g.setAttribute(k, v);
    g.style.cursor = "pointer";
    g.onclick = () => {
      pause();
      explain(i);
    };
    g.onkeydown = (e) => {
      if (e.key === "Enter") g.onclick();
    };
    svg.append(g);
    return g;
  });
  const anim = {
    index: prev?.coin === snapshot.coin && prev.key === last.T ? prev.index : 0,
    key: last.T,
    coin: snapshot.coin,
    timer: null,
  };
  drawState.set(host, anim);
  const buttons = controls.querySelectorAll("button");
  const explain = (i) => {
    trace.textContent = i + 1 + "/9 · " + stages[i][0] + " · " + stages[i][1];
  };
  function pause() {
    clearInterval(anim.timer);
    anim.timer = null;
    buttons[0].textContent = "Resume";
    svg.getAnimations({ subtree: true }).forEach((a) => a.pause());
  }
  function show(i, animate = true) {
    anim.index = i;
    explain(i);
    nodes.forEach((n, j) => {
      n.style.display = j <= i ? "" : "none";
      if (j === i && animate && !matchMedia("(prefers-reduced-motion: reduce)").matches)
        n.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 630 });
    });
  }
  function run() {
    buttons[0].textContent = "Pause";
    svg.getAnimations({ subtree: true }).forEach((a) => a.play());
    anim.timer = setInterval(() => {
      if (!host.isConnected || !fresh(snapshot) || anim.index === 8) {
        pause();
        return;
      }
      show(anim.index + 1);
    }, 1050);
  }
  buttons[0].onclick = () => (anim.timer ? pause() : anim.index < 8 ? run() : buttons[1].click());
  buttons[1].onclick = () => {
    pause();
    show(0);
    run();
  };
  buttons[2].onclick = () => {
    pause();
    show(0, false);
  };
  buttons[3].onclick = () => {
    pause();
    show((anim.index + 1) % 9, false);
  };
  buttons[4].onclick = () => {
    state.standaloneModule = "ai";
    state.workspaceMode = "standalone";
    applyWorkspaceLayout();
    runAiResponse("research", trace.textContent);
  };
  show(anim.index, false);
  if (
    prev?.coin === snapshot.coin && prev.key === last.T
      ? !wasPaused
      : !matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    run();
  else pause();
  Object.defineProperty(anim, "paused", { get: () => !anim.timer });
}
function buildSignatureAnswer(type, prompt) {
  const s = confidence(),
    a = getAsset(state.activeSymbol),
    p = computeCanonicalPlan();
  const funding = /fund|фанд/i.test(prompt) || type === "compare",
    risk = /risk|stop|риск|стоп/i.test(prompt);
  const metrics = [
    { k: "Closed", v: s ? fmtPrice(s.last.c) : "—" },
    { k: "Funding APR", v: pct(a.apr) },
    { k: "Risk", v: p.account > 0 && p.cap > 0 && p.gate !== "INPUT" ? usd(p.totalRisk) : "—" },
  ];
  const source = s
    ? candleSource() + " · " + a.sym + " · " + scopeTf + " · " + new Date(s.last.T).toISOString()
    : "No verified candle";
  const evidence = s
    ? "20 closed bars before the last close · " + fmtNum(s.low) + " – " + fmtNum(s.high)
    : "Data unavailable";
  const counter = s
    ? s.sweep + ". Candles cannot confirm resting liquidity."
    : "Wait for a fresh observation.";
  return {
    kind: type === "challenge" ? "challenge" : "research",
    format: "Evidence · calculated",
    user: prompt || type,
    source,
    metrics,
    conclusion: !s
      ? "Waiting for fresh candles."
      : funding
        ? "Funding annualized ×8760 · " + pct(a.apr)
        : risk
          ? "Plan · " + p.gate + " · risk includes the stop, fees, slippage and adverse funding."
          : a.sym + " · " + s.status + " · 20-bar return " + pct(s.move) + " · " + evidence,
    thesis: evidence,
    counter,
    supporting: evidence,
    disconfirming: counter,
    conditions: "An outside close changes the range classification.",
    uncertainty: "No forecast or trade authorization.",
    cite: {
      id: "01",
      sym: a.sym,
      label: source,
      decisionId: getDecisionId(a.sym),
      candleIdx: s ? s.last.idx : -1,
    },
  };
}
function failedChart() {
  for (const host of [
    "tradeChartHost",
    "fsChartHost",
    "discoverDossierDesktopChart",
    "discoverDossierSheetChart",
  ]) {
    if (byId(host)) byId(host).textContent = pending ? "Loading candles…" : "No recent candles · retrying";
    if (byId(host + "Controls")) byId(host + "Controls").remove();
  }
}
async function fetchChart(sym) {
  const id = ++epoch;
  pending = true;
  if (snapshot?.coin !== sym || !fresh(snapshot)) {
    snapshot = null;
    analysis = null;
    tape = [];
    failedChart();
  }
  const data = await requestData("bars", { coin: sym, interval: scopeTf });
  if (id !== epoch || state.activeSymbol !== sym) return;
  pending = false;
  tape = closed(data);
  analysis = study(tape);
  sendFrame("status", { ok: !!analysis });
  if (!analysis) {
    snapshot = null;
    failedChart();
    byId("oracleMetaLine").textContent = sym + " · " + scopeTf + " · Retrying…";
    setTimeout(() => {
      if (id === epoch && !pending && !document.hidden) fetchChart(sym);
    }, 9000);
    return;
  }
  snapshot = data;
  byId("instrumentContext").textContent = data.venue + " · " + scopeTf.toUpperCase();
  const a = getAsset(sym),
    s = analysis;
  if (a.sym !== sym) return;
  const spread = s.high - s.low;
  Object.assign(a, {
    state: s.status,
    reason: s.sweep + " · " + scopeTf + " close " + fmtNum(s.last.c),
    triggerPrice: s.high,
    sl: s.low,
    tp1: s.high + spread / 2,
    tp2: s.high + spread,
    prox: s.prox,
  });
  if (a.external) a.price = s.last.c;
  renderDiscoverTable();
  renderDiscoverDossier("discoverDossierDesktop");
  renderDiscoverDossier("discoverDossierSheet");
  if (!a.userEdited) syncTradeInputsFromAsset();
  else recalcTrade();
  requestData("depth", { coin: sym }).then((book) => {
    if (id !== epoch || !fresh(book) || book.coin !== sym || !book.bids?.length || !book.asks?.length)
      return;
    const bid = book.bids[0].px,
      ask = book.asks[0].px;
    if (!(ask >= bid && bid > 0)) return;
    s.sweep += " · Bid " + fmtNum(bid) + " / Ask " + fmtNum(ask) + " · " + utc(book.time);
    for (const n of document.querySelectorAll("[data-depth]")) n.textContent = s.sweep;
  });
  byId("oracleMetaLine").textContent =
    candleSource() + " · " + sym + " · " + scopeTf + " · " + utc(data.observedAt);
}
async function loadOracle() {
  if (document.hidden) return;
  const r = derived(await requestData("markets"));
  // A missing broad-market snapshot must not block a valid per-instrument chart.
  // Without a verified rate, the trade calculator stays in INPUT.
  const sym = initialized ? state.activeSymbol : scopeCoin;
  const rows = (r?.markets || []).map((x) => ({
    sym: x.name,
    name: x.name,
    price: x.mark,
    vol: usd(x.volume),
    funding: x.apr,
    apr: x.apr,
    oi: x.oiUsd == null ? null : x.oiUsd / 1e6,
    change24h: x.delta,
    watch: watch.includes(x.name),
    state: "—",
    reason: "Select to inspect closed bars",
    prox: null,
  }));
  for (const chosen of new Set([...watch, sym]))
    if (!rows.some((x) => x.sym === chosen))
      rows.unshift({
        sym: chosen,
        name: chosen,
        external: true,
        price: null,
        vol: "—",
        funding: null,
        apr: null,
        oi: null,
        change24h: null,
        state: "—",
        reason: "Loading candles",
        prox: null,
      });
  for (const row of rows) {
    const a = ASSETS.find((x) => x.sym === row.sym);
    if (a) {
      if (row.external && snapshot?.coin === a.sym && fresh(snapshot)) row.price = analysis?.last.c ?? null;
      else if (!row.external) a.external = false;
      Object.assign(a, {
        ...row,
        ...(snapshot?.coin === a.sym && fresh(snapshot)
          ? { state: a.state, reason: a.reason, prox: a.prox }
          : {}),
      });
    }
  }
  ASSETS.splice(0, ASSETS.length, ...rows.map((row) => ASSETS.find((x) => x.sym === row.sym) || row));
  bind(546, r?.regime);
  bind(550, r ? pct((100 * r.down) / r.count) : "—");
  bind(554, r ? pct(r.median) + " ann." : "—");
  bind(575, "All (" + rows.length + ")");
  document.querySelectorAll("[data-quick-sym]").forEach((b, i) => {
    const x = r?.markets[i];
    b.hidden = !x;
    if (x) {
      b.dataset.quickSym = x.name;
      b.textContent = x.name + " · " + pct(x.delta);
    }
  });
  if (!initialized) {
    initialized = true;
    state.activeSymbol = sym;
    init();
    go("ready");
    document.querySelectorAll("#paneOracle input").forEach((el) =>
      el.addEventListener("input", () => {
        if (el.id.startsWith("in")) getAsset(state.activeSymbol).userEdited = true;
      }),
    );
  } else {
    populateTradeSelect();
    byId("tradeAssetSelect").value = sym;
    renderDiscoverTable();
    await fetchChart(sym);
  }
}
async function startOracle() {
  watch = (await requestData("watch")) || [];
  await loadOracle();
}
document.addEventListener("DOMContentLoaded", startOracle);
setInterval(() => {
  if (!pending) loadOracle();
}, 22000);
setInterval(() => {
  if (snapshot && !fresh(snapshot)) {
    snapshot = null;
    analysis = null;
    failedChart();
    sendFrame("status", { ok: false });
    byId("oracleMetaLine").textContent = "Refresh needed";
    recalcTrade();
  }
}, 3000);
document.addEventListener("visibilitychange", loadOracle);
