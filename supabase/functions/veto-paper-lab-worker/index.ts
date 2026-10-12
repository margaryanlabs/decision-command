// VETO / Paper Agent scheduled virtual executor.
// One trusted public market snapshot per cycle; zero exchange write paths.
// Uses the project's service role ONLY inside this server function.
import { createClient } from "npm:@supabase/supabase-js@2.111.0";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
const client = createClient(
  Deno.env.get("SUPABASE_URL") ?? "",
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const finite = (value: unknown): number | null => {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") return json({ error: "METHOD_NOT_ALLOWED" }, 405);
  const token = request.headers.get("x-veto-paper-scheduler") ?? "";
  if (token.length < 40 || token.length > 200) return json({ error: "UNAUTHORIZED" }, 401);

  // Authentication is verified against a random key in encrypted Supabase Vault;
  // its plaintext is never committed or sent to the browser.
  const authorized = await client.rpc("veto_paper_lab_verify_scheduler", { p_token: token });
  if (authorized.error || authorized.data !== true) return json({ error: "UNAUTHORIZED" }, 401);

  const active = await client.rpc("veto_paper_lab_worker_list");
  if (active.error || !Array.isArray(active.data)) {
    return json({ error: "ACTIVE_RUNS_UNAVAILABLE" }, 503);
  }
  type Run = { id: string; symbol: string };
  const rows: Run[] = (active.data as unknown[]).filter((run): run is Run =>
    typeof run === "object" && run !== null && typeof (run as Run).id === "string" &&
    typeof (run as Run).symbol === "string",
  ).slice(0, 30);
  if (!rows.length) return json({ status: "IDLE", active: 0 });

  // One provider HTTP request for all assets; no calls to exchange order APIs.
  let markets: Map<string, { price: number; volume: number; funding: number }>;
  try {
    const response = await fetch("https://api.hyperliquid.xyz/info", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "metaAndAssetCtxs" }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error("PROVIDER_UNAVAILABLE");
    const data: unknown = await response.json();
    if (!Array.isArray(data) || data.length !== 2 || !data[0] || !Array.isArray(data[1])) throw new Error("BAD_MARKET_PAYLOAD");
    const meta = (data[0] as { universe?: Array<{ name?: string }> }).universe;
    if (!Array.isArray(meta) || meta.length !== data[1].length) throw new Error("UNIVERSE_MISMATCH");
    markets = new Map();
    for (let i = 0; i < meta.length; i++) {
      const name = meta[i]?.name;
      if (typeof name !== "string") continue;
      const ctx = data[1][i] as Record<string, unknown> | null;
      if (!ctx) continue;
      const price = finite(ctx.midPx ?? ctx.markPx);
      const volume = finite(ctx.dayNtlVlm);
      const funding = finite(ctx.funding);
      if (price === null || price <= 0 || volume === null || volume < 0 || funding === null || Math.abs(funding) > 1) continue;
      markets.set(name, { price, volume, funding });
    }
  } catch {
    // Missing real source evidence means do nothing — never synthetic fills.
    return json({ status: "SOURCE_UNAVAILABLE", active: rows.length }, 503);
  }

  const result: Record<string, number> = { RECORDED: 0, DUPLICATE: 0, ERROR: 0, UNAVAILABLE: 0, INACTIVE: 0 };
  for (const run of rows) {
    const mark = markets.get(run.symbol);
    if (!mark) { result.UNAVAILABLE++; continue; }
    const { data, error } = await client.rpc("veto_paper_lab_worker_tick", {
      p_run_id: run.id, p_price: mark.price,
      p_volume_24h: mark.volume, p_funding: mark.funding,
    });
    const status = error ? "ERROR" : String((data as { status?: unknown } | null)?.status ?? "ERROR");
    if (status in result) result[status]++;
    else if (status === "HALTED") result.INACTIVE++;
    else result.ERROR++;
  }
  return json({ status: "COMPLETE", active: rows.length, processed: result, provider: "hyperliquid", mode: "PAPER_ONLY" });
});
