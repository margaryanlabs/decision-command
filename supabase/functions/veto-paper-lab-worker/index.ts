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
  // A DB outage is NOT an invalid scheduler token. Fail closed and signal
  // dependency unavailability so the operator does not rotate valid secrets.
  // Never return the token, provider response, RPC error text or DB details.
  if (authorized.error) return json({ error: "SCHEDULER_AUTH_BACKEND_UNAVAILABLE" }, 503);
  if (authorized.data !== true) return json({ error: "UNAUTHORIZED" }, 401);

  const active = await client.rpc("veto_paper_lab_worker_list");
  if (active.error || !Array.isArray(active.data)) {
    return json({ error: "ACTIVE_RUNS_UNAVAILABLE" }, 503);
  }
  type Run = {
    id: string; symbol: string; cash: number | string; qty: number | string;
    direction_mode?: "LONG_ONLY" | "SHORT_ONLY" | "AUTO";
    engine_version?: "LEGACY" | "DIRECTIONAL_V2";
  };
  const rows: Run[] = (active.data as unknown[]).filter((run): run is Run =>
    typeof run === "object" && run !== null && typeof (run as Run).id === "string" &&
    typeof (run as Run).symbol === "string" &&
    finite((run as Run).cash) !== null && finite((run as Run).qty) !== null,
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

  // PUBLIC L2 evidence: one bounded unauthenticated order-book observation
  // per *unique symbol* per scheduler cycle. Never call exchange account or order APIs.
  type Depth = {
    symbol:string; at:number; bid:number; ask:number;
    bids:Array<{px:number;sz:number}>; asks:Array<{px:number;sz:number}>;
  };
  const depthBySymbol = new Map<string,Depth>();
  const uniqueSymbols = [...new Set(rows.map(run=>run.symbol))].slice(0, 12);
  await Promise.all(uniqueSymbols.map(async symbol=>{
    try{
      const response=await fetch("https://api.hyperliquid.xyz/info",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({type:"l2Book",coin:symbol}),signal:AbortSignal.timeout(4500),
      });
      if(!response.ok) return;
      const payload:unknown=await response.json();
      if(!payload || typeof payload!=="object")return;
      const obj=payload as {coin?:unknown;time?:unknown;levels?:unknown};
      if(obj.coin!==symbol || !Array.isArray(obj.levels) || obj.levels.length!==2)return;
      const at=finite(obj.time);
      if(at===null || at<=0 || at>Date.now()+5000 || Date.now()-at>30_000)return;
      const [rawBids,rawAsks]=obj.levels as unknown[];
      if(!Array.isArray(rawBids)||!Array.isArray(rawAsks)||
         rawBids.length<1||rawAsks.length<1||rawBids.length>100||rawAsks.length>100)return;
      const parsed=(levels:unknown[],descending:boolean)=>{
        const valid:Array<{px:number;sz:number}>=[];
        let previous=descending?Number.POSITIVE_INFINITY:0;
        for(const value of levels){
          if(!value||typeof value!=="object")return null;
          const level=value as {px?:unknown;sz?:unknown};
          const px=finite(level.px),sz=finite(level.sz);
          if(px===null||px<=0||px>1e10||sz===null||sz<0||sz>1e10||
             (descending?px>=previous:px<=previous))return null;
          valid.push({px,sz});previous=px;
        }
        return valid;
      };
      const bids=parsed(rawBids,true),asks=parsed(rawAsks,false);
      if(!bids||!asks||bids[0]!.px>=asks[0]!.px)return;
      depthBySymbol.set(symbol,{symbol,at,bid:bids[0]!.px,ask:asks[0]!.px,bids,asks});
    }catch{/* The entry gate fails closed; an existing position may still close. */}
  }));
  const gateStatus = { ELIGIBLE:0, BLOCKED:0, UNAVAILABLE:0 };
  const result: Record<string, number> = { RECORDED: 0, DUPLICATE: 0, ERROR: 0, UNAVAILABLE: 0, INACTIVE: 0 };
  for (const run of rows) {
    const mark = markets.get(run.symbol);
    if (!mark) { result.UNAVAILABLE++; continue; }
    const depth=depthBySymbol.get(run.symbol);
    const cash=finite(run.cash),qty=finite(run.qty);
    // No pre-entry depth needed while an existing virtual position is open.
    // AUTO requires BOTH sides of liquidity to pass; SHORT uses bids,
    // LONG uses asks. Bad/unknown mode fails closed.
    if(depth && cash!==null && cash>=0 && qty===0 &&
       ["LONG_ONLY","SHORT_ONLY","AUTO"].includes(run.direction_mode ?? "LONG_ONLY")){
      const mode=run.direction_mode ?? "LONG_ONLY";
      const expected=Math.min(cash/1.001,cash*0.19);
      const mid=(depth.bid+depth.ask)/2;
      const desiredQty=mid>0?expected/mid:0;
      const assess=(levels:Array<{px:number;sz:number}>,sell:boolean)=>{
        let matched=0,gross=0;
        for(const level of levels){
          if(matched>=desiredQty-1e-12)break;
          const take=Math.min(level.sz,Math.max(0,desiredQty-matched));
          matched+=take;gross+=take*level.px;
        }
        const coverage=desiredQty>0?Math.max(0,Math.min(100,matched/desiredQty*100)):0;
        const average=matched>0?gross/matched:null;
        const impact=average!==null?Math.max(0,(sell?1-average/mid:average/mid-1)*10000):10000;
        return {coverage,impact};
      };
      const ask=assess(depth.asks,false),bid=assess(depth.bids,true);
      const coverage=mode==="AUTO"?Math.min(ask.coverage,bid.coverage)
        :mode==="SHORT_ONLY"?bid.coverage:ask.coverage;
      const impact=mode==="AUTO"?Math.max(ask.impact,bid.impact)
        :mode==="SHORT_ONLY"?bid.impact:ask.impact;
      const payload={
        p_run_id:run.id,p_symbol:run.symbol,p_reference_price:mark.price,
        p_observed_ms:depth.at,p_bid:depth.bid,p_ask:depth.ask,
        p_requested_usd:expected,p_coverage_pct:coverage,p_impact_bps:impact,
      };
      try{
        // Old LONG RPC remains available throughout a staged deployment.
        const evidence=mode==="LONG_ONLY"
          ?await client.rpc("veto_paper_lab_worker_l2_gate",payload)
          :await client.rpc("veto_paper_lab_worker_l2_gate_v2",{
             ...payload,p_entry_side:mode==="SHORT_ONLY"?"SELL_SHORT":"BOTH",
           });
        if(evidence.error) gateStatus.UNAVAILABLE++;
        else if((evidence.data as {eligible?:unknown}|null)?.eligible===true)gateStatus.ELIGIBLE++;
        else gateStatus.BLOCKED++;
      }catch {gateStatus.UNAVAILABLE++;}
    }else gateStatus.UNAVAILABLE++;
    // Keep the two existing legacy paper accounts on their original audited
    // SQL engine. Directional research is opt-in and cannot mutate that logic.
    const tickFunction = run.engine_version === "DIRECTIONAL_V2"
      ? "veto_paper_lab_worker_tick_directional"
      : "veto_paper_lab_worker_tick";
    const { data, error } = await client.rpc(tickFunction, {
      p_run_id: run.id, p_price: mark.price,
      p_volume_24h: mark.volume, p_funding: mark.funding,
    });
    const status = error ? "ERROR" : String((data as { status?: unknown } | null)?.status ?? "ERROR");
    if (status in result) result[status]++;
    else if (status === "HALTED") result.INACTIVE++;
    else result.ERROR++;
  }
  return json({ status: "COMPLETE", active: rows.length, processed: result, l2Preflight: gateStatus, provider: "hyperliquid", mode: "PAPER_ONLY" });
});
