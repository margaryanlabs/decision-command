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
import { evaluatePaperHypothesis, type PaperHypothesis, type PaperBar, type PaperBookEvidence } from "./strategy.ts";
// Fingerprint of the EXACT strategy.ts Git blob deployed with this worker.
// Only evaluator source provenance: SQL execution and risk policy are unversioned.
const PAPER_EVALUATOR_SOURCE = "e4502f767cdf" as const;
type Run = { id: string; symbol: string; strategy: PaperHypothesis };
type Bar = PaperBar;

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
  return { prices, observedAt: new Date(Date.now()).toISOString() };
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

/** Public L2 snapshot: time-stamped best book and five-level notional context. */
async function getL2(symbol:string):Promise<PaperBookEvidence>{
  const response=await fetch("https://api.hyperliquid.xyz/info",{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({type:"l2Book",coin:symbol}),
    signal:AbortSignal.timeout(7000),
  });
  if(!response.ok)throw Error("L2_UNAVAILABLE");
  const data:unknown=await response.json();
  if(!data||typeof data!=="object")throw Error("L2_INVALID");
  const item=data as {coin?:unknown;time?:unknown;levels?:unknown};
  const observedAt=Number(item.time),now=Date.now();
  if(item.coin!==symbol||!Number.isSafeInteger(observedAt)||
     observedAt>now+1000||now-observedAt>20000||
     !Array.isArray(item.levels)||item.levels.length!==2||
     !item.levels.every(Array.isArray))throw Error("L2_TIME_OR_LEVELS_INVALID");
  const levels=item.levels as Array<Array<{px?:unknown;sz?:unknown}>>;
  const topBid=levels[0]?.[0],topAsk=levels[1]?.[0];
  const bid=goodNumber(topBid?.px),ask=goodNumber(topAsk?.px);
  const bidSize=goodNumber(topBid?.sz),askSize=goodNumber(topAsk?.sz);
  if(bid===null||ask===null||bidSize===null||askSize===null||bid>=ask)
    throw Error("L2_INVALID_BEST_BID_ASK");
  const depth=(side:Array<{px?:unknown;sz?:unknown}>)=>side.slice(0,5).reduce((sum,row)=>{
    const px=goodNumber(row.px),sz=goodNumber(row.sz);
    return px===null||sz===null?sum:sum+px*sz;
  },0);
  const bidDepthUsd=depth(levels[0]!),askDepthUsd=depth(levels[1]!);
  if(bidDepthUsd<=0||askDepthUsd<=0)throw Error("L2_DEPTH_UNAVAILABLE");
  return {observedAt,bid,ask,bidSize,askSize,bidDepthUsd,askDepthUsd};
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
      ["VETO_GUARDED","MOMENTUM","MEAN_REVERSION","BREAKOUT","BASELINE_DCA"].includes(row.strategy ?? "");
  }).slice(0, 30);
  if (!runs.length) return json({ status: "IDLE", running: 0 });

  const started = Date.now();
  let marks: Awaited<ReturnType<typeof getPublicMarks>>;
  try { marks = await getPublicMarks(started); }
  catch { return json({ status: "QUOTE_UNAVAILABLE", running: runs.length }, 503); }

  const symbols = [...new Set(runs.map(r=>r.symbol))];
  const bars=new Map<string,Bar[]>();
  const books=new Map<string,PaperBookEvidence>();
  const missingBars:string[]=[];
  const missingBooks:string[]=[];
  await Promise.all(symbols.map(async symbol=>{
    const outcomes=await Promise.allSettled([
      getClosedBars(symbol,started),getL2(symbol),
    ]);
    if(outcomes[0]?.status==="fulfilled")bars.set(symbol,outcomes[0].value);
    else{bars.set(symbol,[]);missingBars.push(symbol);}
    if(outcomes[1]?.status==="fulfilled")books.set(symbol,outcomes[1].value);
    else missingBooks.push(symbol);
  }));
  const out = { recorded: 0, fills: 0, waiting: 0, duplicated: 0, failures: 0 };
  for (const run of runs) {
    const price = marks.prices.get(run.symbol);
    if (price === undefined) { out.failures++; continue; }
    // All signal inputs precede this actual server-side public mid observation.
    // An execution receipt is NEVER timestamped before the last signal input.
    const decisionTime=Date.now();
    const signal=evaluatePaperHypothesis(
      run.strategy,price,bars.get(run.symbol)??[],decisionTime,books.get(run.symbol)??null,
    );
    const result = await db.rpc("veto_chart_paper_worker_record", {
      p_id: run.id, p_price: price, p_at: new Date(decisionTime).toISOString(),
      p_signal: signal.signal,
      // Persist the source marker on every new minute observation. Never
      // backfill historic observations without a verifiable deployment receipt.
      p_reason: (`PV:${PAPER_EVALUATOR_SOURCE} | ` + signal.reason).slice(0,300),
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
    ...out, missingCandleSources: missingBars, missingL2Sources: missingBooks, elapsed_ms: Date.now()-started });
});
