// VETO PRIVATE HINDSIGHT: illustrative ex-post trading, NEVER paper execution.
// Only COMPLETED public Hyperliquid candles. This function cannot place orders.
// Enforce scheduler authentication and service-role separation from the browser.
import { createClient } from "npm:@supabase/supabase-js@2.111.0";

const send = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), {
    status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
const db = createClient(
  Deno.env.get("SUPABASE_URL") ?? "",
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  { auth: { persistSession: false, autoRefreshToken: false } },
);

type Active = { id: string; symbol: string };
type Candle = { t: number; T: number; s: string; i: string; o: string; c: string };
const numeric = (x: unknown): number | null => {
  if (typeof x !== "number" && typeof x !== "string") return null;
  const n = Number(x);
  return Number.isFinite(n) && n > 0 && n < 1e10 ? n : null;
};

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") return send({ error: "METHOD_NOT_ALLOWED" }, 405);
  const token = request.headers.get("x-veto-paper-scheduler") ?? "";
  if (token.length < 40 || token.length > 200) return send({ error: "UNAUTHORIZED" }, 401);

  // Reuse the existing server-only Paper Lab scheduler token verification.
  // It MUST NOT be exposed to the frontend, logs or public API.
  const verify = await db.rpc("veto_paper_lab_verify_scheduler", { p_token: token });
  if (verify.error) return send({ error: "SCHEDULER_UNAVAILABLE" }, 503);
  if (verify.data !== true) return send({ error: "UNAUTHORIZED" }, 401);
  const active = await db.rpc("veto_private_hindsight_worker_list");
  if (active.error || !Array.isArray(active.data)) return send({ error: "DATABASE_UNAVAILABLE" }, 503);
  const runs = (active.data as unknown[]).filter((r): r is Active => {
    if (!r || typeof r !== "object") return false;
    const candidate = r as Partial<Active>;
    return typeof candidate.id === "string" &&
      ["BTC", "ETH", "SOL"].includes(candidate.symbol ?? "");
  }).slice(0, 30);
  if (!runs.length) return send({ status: "IDLE", agents: 0 });

  const now = Date.now();
  // Fetch only a bounded recent window (closed 1m bars), not the candle in progress.
  const uniqueSymbols = [...new Set(runs.map(r => r.symbol))];
  const candles = new Map<string, Candle[]>();
  const errors: string[] = [];
  await Promise.all(uniqueSymbols.map(async symbol => {
    try {
      const response = await fetch("https://api.hyperliquid.xyz/info", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "candleSnapshot",
          req: { coin: symbol, interval: "1m", startTime: now - 15 * 60000, endTime: now },
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error("PROVIDER_HTTP_ERROR");
      const body: unknown = await response.json();
      if (!Array.isArray(body) || body.length > 30) throw new Error("INVALID_CANDLES");
      const rows: Candle[] = [];
      for (const raw of body) {
        if (!raw || typeof raw !== "object") continue;
        const x = raw as Record<string, unknown>;
        const open = numeric(x.o), close = numeric(x.c);
        const start = Number(x.t), end = Number(x.T);
        if (x.s !== symbol || x.i !== "1m" || open === null || close === null ||
          !Number.isSafeInteger(start) || start % 60000 !== 0 ||
          !Number.isSafeInteger(end) || end !== start + 59999 ||
          end > now - 3000 || start < now - 65 * 60000) continue;
        rows.push({ t: start, T: end, s: symbol, i: "1m", o: String(open), c: String(close) });
      }
      rows.sort((a, b) => a.t - b.t);
      candles.set(symbol, rows);
    } catch {
      errors.push(symbol + "_CANDLE_SOURCE_UNAVAILABLE");
    }
  }));

  const counts = { illustrativeTrades: 0, skipped: 0, outOfWindow: 0, failures: 0 };
  for (const run of runs) {
    for (const bar of (candles.get(run.symbol) ?? [])) {
      const { data, error } = await db.rpc("veto_private_hindsight_worker_record", {
        p_run_id: run.id, p_bar_start: new Date(bar.t).toISOString(),
        p_open: Number(bar.o), p_close: Number(bar.c),
      });
      if (error) { counts.failures++; break; }
      const status = (data as { status?: string } | null)?.status;
      if (status === "ILLUSTRATIVE_TRADE") counts.illustrativeTrades++;
      else if (status === "SKIP") counts.skipped++;
      else if (status === "OUT_OF_WINDOW") counts.outOfWindow++;
      else if (status === "INACTIVE") break;
    }
  }
  return send({ status: errors.length ? "PARTIAL" : "COMPLETED", agents: runs.length,
    ...counts, errors });
});
