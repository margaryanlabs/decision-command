// Published BLS series in the St Louis Fed archive. Level series are never percentages by default.
const aliases = { CUUR0000SA0: "CPIAUCNS", CES0000000001: "PAYEMS", LNS14000000: "UNRATE" };
export function readFred(csv, id, now) {
  if (!Object.values(aliases).includes(id) && id !== "DGS10") throw Error("series");
  const [header, ...lines] = csv.trim().split(/\r?\n/);
  if (header !== "observation_date," + id || lines.length > 1200) throw Error("series");
  const map = new Map();
  for (const line of lines) {
    const [date, raw, ...other] = line.split(",");
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || other.length || map.has(date)) throw Error("shape");
    const t = Date.parse(date + "T00:00:00Z");
    if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== date || t > now)
      throw Error("timestamp");
    if (raw === "" || raw === ".") continue;
    if (!/^-?\d+(?:\.\d+)?$/.test(raw) || !Number.isFinite(+raw)) throw Error("value");
    map.set(date, +raw);
  }
  const date = [...map.keys()].sort().at(-1);
  if (!date || now - Date.parse(date) > (id === "DGS10" ? 10 : 85) * 86400000) throw Error("stale");
  const value = map.get(date);
  if (id === "DGS10") return { id, value, date, source: "FRED" };
  if (!date.endsWith("-01")) throw Error("period");
  const period = date.slice(0, 7);
  const observation = { id, value, period, source: "BLS via FRED" };
  if (id === "UNRATE") {
    if (value < 0 || value > 100) throw Error("invalid");
    return observation;
  }
  const earlier = new Date(date);
  earlier.setUTCMonth(earlier.getUTCMonth() - (id === "CPIAUCNS" ? 12 : 1));
  const baseline = earlier.toISOString().slice(0, 10);
  const previous = map.get(baseline);
  if (!(previous > 0 && value > 0)) throw Error("gap");
  return {
    ...observation,
    value: id === "CPIAUCNS" ? (value / previous - 1) * 100 : value - previous,
    method: id === "CPIAUCNS" ? "YoY percent" : "MoM thousands",
    inputs: [
      [baseline, previous],
      [date, value],
    ],
  };
}
export async function published(series) {
  const id = aliases[series] ?? series;
  if (!Object.values(aliases).includes(id) && id !== "DGS10") throw Error("series");
  const now = Date.now();
  const start = new Date(now);
  start.setUTCMonth(start.getUTCMonth() - 25, 1);
  const url =
    "https://fred.stlouisfed.org/graph/fredgraph.csv?id=" +
    id +
    "&cosd=" +
    start.toISOString().slice(0, 10);
  const res = await fetch(url, { signal: AbortSignal.timeout(4700), redirect: "manual" });
  if (!res.ok) throw Error("upstream-" + res.status);
  const csv = await res.text();
  if (csv.length > 80000) throw Error("shape");
  return readFred(csv, id, now);
}
