// Manual book. Never infer a peak or an exchange liquidation price from leverage.
function exposure(rows, equity, peak) {
  const amounts = new Map();
  for (const p of rows)
    if (Number(p.notional) > 0) amounts.set(p.symbol, (amounts.get(p.symbol) || 0) + Number(p.notional));
  const gross = [...amounts.values()].reduce((a, b) => a + b, 0);
  return {
    leverage: gross && equity > 0 ? gross / equity : null,
    concentration: gross ? (100 * Math.max(...amounts.values())) / gross : null,
    drawdown: peak > 0 && equity > 0 && peak >= equity ? 100 * (1 - equity / peak) : null,
  };
}
function correlation(a, b) {
  // Join both endpoints. Missing observations may never stretch a one-hour return.
  const byTime = new Map(b.map((x) => [x.t, x.c]));
  const pairs = [];
  for (let i = 1; i < a.length; i++) {
    const t = a[i].t,
      u = a[i - 1].t;
    if (t - u === 3600000 && byTime.has(t) && byTime.has(u))
      pairs.push([Math.log(a[i].c / a[i - 1].c), Math.log(byTime.get(t) / byTime.get(u))]);
  }
  if (pairs.length < 24) return null;
  const means = [0, 1].map((k) => pairs.reduce((s, x) => s + x[k], 0) / pairs.length);
  let xy = 0,
    xx = 0,
    yy = 0;
  for (const [x, y] of pairs) {
    const u = x - means[0],
      v = y - means[1];
    xy += u * v;
    xx += u * u;
    yy += v * v;
  }
  return xx * yy > 0
    ? { value: Math.max(-1, Math.min(1, xy / Math.sqrt(xx * yy))), count: pairs.length }
    : null;
}
function wireRisk() {
  const peak = byId("bookPeak"),
    out = byId("bookExposure");
  if (!peak || !out) return;
  function render() {
    const r = exposure(state.positions, +state.bookEquity, +peak.value);
    out.textContent =
      "Gross leverage " +
      (r.leverage == null ? "—" : r.leverage.toFixed(2) + "×") +
      " · Largest symbol " +
      pct(r.concentration) +
      " · Drawdown " +
      pct(r.drawdown);
  }
  peak.oninput = () => {
    state.peak = +peak.value;
    render();
  };
  render();
  byId("measureCorrelation").onclick = async () => {
    const el = byId("bookCorrelation");
    const names = [...new Set(state.positions.map((p) => p.symbol).filter(Boolean))];
    if (names.length < 2) {
      el.textContent = "Add two instruments to inspect their closed hourly returns.";
      return;
    }
    el.textContent = "Checking aligned observations…";
    const series = await Promise.all(
      names.map(async (coin) => closed(await requestData("bars", { coin, interval: "1h" }))),
    );
    const list = [];
    for (let i = 0; i < names.length; i++)
      for (let j = i + 1; j < names.length; j++) {
        const r = correlation(series[i], series[j]);
        list.push(
          names[i] +
            " / " +
            names[j] +
            " · " +
            (r ? r.value.toFixed(3) + " (n=" + r.count + ")" : "insufficient data"),
        );
      }
    if (el.isConnected)
      el.textContent = "Pearson · hourly log returns · " + utc(Date.now()) + " · " + list.join(" · ");
  };
}
