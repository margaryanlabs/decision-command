// VETO Charts / forward Paper Bot scheduled worker.
// Periodic server-side research run. Real public quotes, *modeled* spot fills.
// Cannot submit real exchange orders. Never recreates a trade in the past.
import { createClient } from "npm:@supabase/supabase-js@2.111.0";

const db = createClient(
  Deno.env.get("SUPABASE_URL") ?? "",
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: {
    "Content-Type": "application/json", "Cache-Control": "no-store",
  } });
const goodNumber = (v: unknown): number | null => {
  if (typeof v !== "number" && typeof v !== "string") return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 && n < 1e10 ? n : null;
};
type Run = { id: string; symbol: string; strategy: "MOMENTUM" | "MEAN_REVERSION" | "BREAKOUT" | "BASELINE_DCA" };
type Bar = { t: number; T: number; o: number; h: number; l: number; c: number };
type Signal = "BUY" | "SELL" | "WAIT";
const avg = (v: number[]) => v.reduce((s, n) => s + n, 0) / v.length;
function calculateSignal(strategy: Run["strategy"], price: number, bars: Bar[]): {
 signal: Signal; reason: string;
} {
  if (strategy === "BASELINE_DCA") return {
    signal: "BUY",
    reason: "BASELINE_DCA | Forward allocation at currently observed public mid; risk exits are server-governed",
  };
  if (bars.length < 23) return { signal: "WAIT", reason: "WAIT | At least 23 genuinely completed 1m candles are required" };
  const last = bars.slice(-23), closes = last.map(c => c.c);
  const mean5 = avg(closes.slice(-5));
  const mean20 = avg(closes.slice(-20));
  const to4 = (n: number) => n.toFixed(4);
  if (strategy === "MOMENTUM") {
    const buy = mean5 > mean20 * 1.00015 && price > mean5 * 1.0001;
    const sell = mean5 < mean20 * .9999 || price < mean5 * .998;
    return {
      signal: buy ? "BUY" : sell ? "SELL" : "WAIT",
      reason: "MOMENTUM | SMA5=" + to4(mean5) + " SMA20=" + to4(mean20) +
        " current_public_mid=" + to4(price) + " | " + (buy ? "trend above both means" :
          sell ? "trend weakening" : "no supported momentum entry"),
    };
  }
  if (strategy === "MEAN_REVERSION") {
    const deviation = (price / mean20 - 1) * 100;
    return {
      signal: deviation < -.18 ? "BUY" : deviation > .12 ? "SELL" : "WAIT",
      reason: "MEAN_REVERSION | SMA20=" + to4(mean20) +
        " deviation_pct=" + deviation.toFixed(3) + " | " +
        (deviation < -.18 ? "below historical short-term mean" :
          deviation > .12 ? "recovered above mean" : "inside no-trade zone"),
    };
  }
  const recent = last.slice(-13, -1);
  const high = Math.max(...recent.map(c => c.h));
  const low = Math.min(...recent.map(c => c.l));
  const buy = price > high * 1.0002;
  const sell = price < low * .9998;
  return {
    signal: buy ? "BUY" : sell ? "SELL" : "WAIT",
    reason: "BREAKOUT | prior_12_high=" + to4(high) + " prior_12_low=" +
      to4(low) + " public_mid=" + to4(price) + " | " +
      (buy ? "breakout above observed range" :
        sell ? "failed below observed range" : "no valid breakout"),
  };
}
async function getPublicMarks(now: number) {
  const response = await fetch("https://api.hyperliquid.xyz/info", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "metaAndAssetCtxs" }),
    signal: AbortSignal.timeout(9000),
  });
  if (!response.ok) throw new Error("PUBLIC_MARKET_SOURCE_UNAVAILABLE");
  const data: unknown = await response.json();
  if (!Array.isArray(data) || data.length !== 2 || !Array.isArray(data[1]))
    throw new Error("BAD_PUBLIC_MARKET_RESPONSE");
  const meta = (data[0] as { universe?: Array<{ name?: string }> } | null)?.universe;
  if (!Array.isArray(meta) || meta.length !== data[1].length)
    throw new Error("INVALID_MARKET_UNIVERSE");
  const prices = new Map<string, number>();
  for (let i = 0; i < meta.length; i++) {
    const name = meta[i]?.name;
    if (!["BTC", "ETH", "SOL"].includes(name ?? "")) continue;
    const asset = data[1][i] as { midPx?: unknown; markPx?: unknown } | null;
    const price = goodNumber(asset?.midPx ?? asset?.markPx);
    if (price !== null) prices.set(name!, price);
  }
  if (!prices.size) throw new Error("NO_VERIFIED_PUBLIC_QUOTES");
  return { prices, observedAt: new Date(now).toISOString() };
}
async function getClosedBars(symbol: string, now: number): Promise<Bar[]> {
  const response = await fetch("https://api.hyperliquid.xyz/info", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: "candleSnapshot", req: { coin: symbol, interval: "1m",
        startTime: now - 50 * 60_000, endTime: now },
    }), signal: AbortSignal.timeout(6500),
  });
  if (!response.ok) throw new Error("CANDLE_SOURCE_UNAVAILABLE");
  const body: unknown = await response.json();
  if (!Array.isArray(body) || body.length > 75) throw new Error("INVALID_CANDLE_RESPONSE");
  const seen = new Set<number>();
  const values: Bar[] = [];
  for (const raw of body) {
    if (!raw || typeof raw !== "object") continue;
    const c = raw as Record<string, unknown>;
    const t = Number(c.t), end = Number(c.T);
    const o = goodNumber(c.o), h = goodNumber(c.h),
      l = goodNumber(c.l), close = goodNumber(c.c);
    if (c.s !== symbol || c.i !== "1m" || !Number.isSafeInteger(t) ||
      !Number.isSafeInteger(end) || t % 60_000 !== 0 ||
      end !== t + 59_999 || end > now - 1500 ||
      t < now - 50 * 60_000 || o===null || h===null || l===null ||
      close===null || h < Math.max(o, close) || l > Math.min(o, close) ||
      seen.has(t)) continue;
    seen.add(t);values.push({ t, T: end, o, h, l, c: close });
  }
  return values.sort((a,b)=>a.t-b.t).slice(-42);
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "METHOD_NOT_ALLOWED" }, 405);
  const token = req.headers.get("x-veto-paper-scheduler") ?? "";
  if (token.length < 60 || token.length > 180) return json({ error: "UNAUTHORIZED" }, 401);
  const authenticated = await db.rpc("veto_chart_paper_scheduler_ok", { p_token: token });
  if (authenticated.error) return json({ error: "SCHEDULER_VERIFICATION_UNAVAILABLE" }, 503);
  if (authenticated.data !== true) return json({ error: "UNAUTHORIZED" }, 401);

  const list = await db.rpc("veto_chart_paper_worker_list");
  if (list.error || !Array.isArray(list.data)) return json({ error: "WORKER_LIST_UNAVAILABLE" }, 503);
  const runs = (list.data as unknown[]).filter((r): r is Run => {
    if (!r || typeof r !== "object") return false;
    const row = r as Partial<Run>;
    return typeof row.id === "string" && ["BTC","ETH","SOL"].includes(row.symbol ?? "") &&
      ["MOMENTUM","MEAN_REVERSION","BREAKOUT","BASELINE_DCA"].includes(row.strategy ?? "");
  }).slice(0, 30);
  if (!runs.length) return json({ status: "IDLE", running: 0 });

  const started = Date.now();
  let marks: Awaited<ReturnType<typeof getPublicMarks>>;
  try { marks = await getPublicMarks(started); }
  catch { return json({ status: "QUOTE_UNAVAILABLE", running: runs.length }, 503); }

  const symbols = [...new Set(runs.map(r=>r.symbol))];
  const bars = new Map<string,Bar[]>();
  const failures: string[] = [];
  await Promise.all(symbols.map(async symbol => {
    try { bars.set(symbol, await getClosedBars(symbol, started)); }
    catch { failures.push(symbol); bars.set(symbol, []); }
  }));
  const out = { recorded: 0, fills: 0, waiting: 0, duplicated: 0, failures: 0 };
  for (const run of runs) {
    const price = marks.prices.get(run.symbol);
    if (price === undefined) { out.failures++; continue; }
    // All signal inputs precede this actual server-side public mid observation.
    const signal = calculateSignal(run.strategy, price, bars.get(run.symbol) ?? []);
    const result = await db.rpc("veto_chart_paper_worker_record", {
      p_id: run.id, p_price: price, p_at: marks.observedAt,
      p_signal: signal.signal, p_reason: signal.reason,
    });
    if (result.error) { out.failures++; continue; }
    const payload = result.data as { state?: string; action?: string } | null;
    if (payload?.state === "DUPLICATE") out.duplicated++;
    else if (payload?.state === "RECORDED") {
      out.recorded++;
      if (payload.action === "BUY" || payload.action === "CLOSE") out.fills++;
      else out.waiting++;
    }
  }
  return json({ status: out.failures?"PARTIAL":"OK", running: runs.length,
    ...out, missingCandleSources: failures, elapsed_ms: Date.now()-started });
});
