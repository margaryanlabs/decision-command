// Only exact perpetual contracts map to Quant V3. Never swap a spot or dated instrument.
import { normalize } from "./markets.mjs";
const steps = new Map([["5m",300000],["1h",3600000],["4h",14400000]]);
const products = new Map();
for (const asset of ["BTC","ETH"]) {
  products.set("BINANCE:USDM:" + asset + "USDT", ["binance",asset]);
  products.set("BYBIT:LINEAR:" + asset + "USDT", ["bybit",asset]);
  products.set("OKX:SWAP:" + asset + "-USDT-SWAP", ["okx",asset]);
  products.set("DERIBIT:FUTURE:" + asset + "-PERPETUAL", ["deribit",asset]);
  products.set(asset, ["hyperliquid",asset]);
}

export function projectBars(body, coin, interval, now = Date.now()) {
  const [venue, asset] = products.get(coin) || [];
  const step = steps.get(interval);
  const packet = body?.data, context = packet?.context;
  if (!step || !venue || body?.schema !== "veto.quant.v3" || body.environment !== "OBSERVATION" ||
      body.execution_authorized !== false || packet?.execution_authorized !== false ||
      packet.version !== "veto.chart-overlay.v1" || packet.status !== "LIVE" ||
      context?.license_mode !== "INTERNAL" || context.venue !== venue || context.asset !== asset ||
      context.timeframe !== interval || context.interval_ms !== step ||
      !Number.isSafeInteger(context.as_of_ms) || context.as_of_ms > now+3000 ||
      now - context.as_of_ms > 30000 || packet.last_close_ms !== Math.floor(now/step)*step ||
      !Array.isArray(packet.candles) || packet.candles.length < 2 ||
      packet.candles.at(-1).end_ms !== packet.last_close_ms)
    throw Error("invalid observation");
  const rows = packet.candles.map((b,i) => {
    if (!Number.isSafeInteger(b.start_ms) || b.end_ms !== b.start_ms+step ||
        !Number.isSafeInteger(b.received_ms) || b.received_ms < b.end_ms ||
        b.received_ms > context.as_of_ms || typeof b.source_id !== "string" || !b.source_id ||
        (i && b.start_ms !== packet.candles[i-1].end_ms) ||
        ![b.open,b.high,b.low,b.close,b.volume_base].every(Number.isFinite)) throw Error("invalid bar");
    return [b.start_ms,b.open,b.high,b.low,b.close,b.volume_base];
  });
  return {venue: venue === "hyperliquid" ? "Hyperliquid" : venue.toUpperCase(),
    coin, interval, rows:normalize(rows,coin,interval,now), observedAt:context.as_of_ms,
    source:"veto.quant.v3", lastClose:packet.last_close_ms, execution_authorized:false};
}

function configured(env) {
  return env.EXECUTION_AUTHORIZED === "false" &&
    env.DATA_LICENSE_MODE === "INTERNAL" &&
    !!env.QUANT_ACCESS_ID && !!env.QUANT_ACCESS_SECRET &&
    env.VETO_QUANT_INTERNAL_TOKEN?.length >= 32;
}

// All target paths are constructed internally. Never accept an origin or forward headers from the browser.
async function readQuant(path, env) {
  const r = await fetch("https://quant.vetointelligence.com" + path, {
    redirect:"manual", signal:AbortSignal.timeout(5500), cache:"no-store",
    headers:{"CF-Access-Client-Id":env.QUANT_ACCESS_ID,
      "CF-Access-Client-Secret":env.QUANT_ACCESS_SECRET,
      Authorization:"Bearer " + env.VETO_QUANT_INTERNAL_TOKEN}
  });
  if (!r.ok || !r.headers.get("content-type")?.includes("application/json")) throw Error("origin");
  return r.json();
}

export async function quantHealth(env, now = Date.now) {
  // Do not expose the upstream URL, service credentials, error bodies or private configuration.
  const state = {execution_authorized:false, data_license_mode:"INTERNAL",
    source:"veto.quant.v3", observedAt:now()};
  if (!configured(env)) return {...state, status:"UNCONFIGURED"};
  try {
    const body = await readQuant("/v3/health",env);
    const ms = body?.data?.checked_ms, at = now();
    if (body?.schema !== "veto.quant.v3" || body.environment !== "HEALTH" ||
        body.execution_authorized !== false || body?.data?.ready !== true ||
        !Number.isSafeInteger(ms) || ms > at + 3000 || at-ms > 30000)
      throw Error("health contract");
    return {...state, observedAt:at, status:"READY", checkedAt:ms};
  } catch {
    return {...state, observedAt:now(), status:"UNAVAILABLE"};
  }
}
export async function quantBars(url, env) {
  const params = url.searchParams, coin = params.get("coin"), interval = params.get("interval");
  if (url.pathname !== "/api/v1/candles" || params.size !== 2 || !products.has(coin) ||
      !steps.has(interval) || !configured(env))
    return null;
  const [venue,asset] = products.get(coin);
  const path = "/v3/chart/" + venue + "/" + asset + "?timeframe=" + interval;
  // The browser bridge already coalesces simultaneous calls. Do not share a Cloudflare
  // request's I/O Promise with another request in the same isolate.
  return projectBars(await readQuant(path,env), coin, interval);
}

const macroSeries = new Map([
  ["twelve_data",["EUR/USD","USD_PER_EUR"]],["fred",["DGS10","PERCENT"]],
  ["bea",["NIPA.T10105.1","USD_SAAR"]],["bls",["CUSR0000SA0","CPI_U_SA_INDEX"]]
]);
const stamp = v => Number.isSafeInteger(v) && v>0 && v<4102444800000;
const recent = (v,now) => stamp(v) && v<=now+3000 && now-v<=30000;
const envelope = (b,env) => b?.schema==="veto.quant.v3" && b.environment===env &&
  b.execution_authorized===false && !!b.data;

export function projectRegistry(b,now) {
  const d=b?.data;
  if (!envelope(b,"OBSERVATION") || d.mode!=="INTERNAL" || d.source!=="quant_macro" ||
      !recent(d.as_of_ms,now) || !Array.isArray(d.data_provider_registry) ||
      d.data_provider_registry.length!==macroSeries.size) throw Error("macro contract");
  const seen=new Set();
  return d.data_provider_registry.map(r=>{
    const def=macroSeries.get(r.provider);
    if (!def || seen.has(r.provider) || r.series!==def[0] || r.unit!==def[1] ||
        !["LIVE","DELAYED","STALE","UNAVAILABLE"].includes(r.status) ||
        (r.received_ms!==null && (!stamp(r.received_ms) || r.received_ms>d.as_of_ms)) ||
        (r.period_ms!==null && (!stamp(r.period_ms) || !stamp(r.received_ms) || r.period_ms>r.received_ms)))
      throw Error("macro identity");
    const available=["LIVE","DELAYED"].includes(r.status);
    if (available ? !Number.isFinite(r.value) || !stamp(r.period_ms) || !stamp(r.received_ms) ||
        d.as_of_ms-r.received_ms>1200000 : r.value!==null) throw Error("macro receipt");
    seen.add(r.provider);
    return {provider:r.provider,series:r.series,status:r.status,period_ms:r.period_ms,received_ms:r.received_ms};
  });
}

export function projectCoverage(b, now) {
  const d=b?.data, ctx=d?.chart?.context, c=d?.coverage;
  if (!envelope(b,"REPLAY") || d.execution_authorized!==false || d.chart?.execution_authorized!==false ||
      ctx?.license_mode!=="INTERNAL" || ctx.venue!=="binance" || ctx.asset!=="BTC" ||
      ctx.timeframe!=="1h" || !recent(ctx.as_of_ms,now) || c?.expected!==300 ||
      !Number.isSafeInteger(c.observed) || !Number.isSafeInteger(c.missing_count) ||
      c.observed<0 || c.missing_count<0 || c.observed+c.missing_count!==c.expected)
    throw Error("history coverage");
  return {expected:c.expected,observed:c.observed,missing:c.missing_count,checkedAt:ctx.as_of_ms};
}

export async function quantDiagnostics(env) {
  const health=await quantHealth(env);
  if(health.status!=="READY")return {health,history:null,providers:null};
  const [history,providers]=await Promise.all([
    readQuant("/v3/history/binance/BTC?timeframe=1h&bars=300",env)
      .then(b=>projectCoverage(b,Date.now())).catch(()=>null),
    readQuant("/v3/atlas/providers",env).then(b=>projectRegistry(b,Date.now())).catch(()=>null)
  ]);
  return {health,history,providers};
}

// TODAY may read two independent recorded macro series. The other adapters are unchanged.
export function projectMacroBrief(body,now) {
  const receipts=projectRegistry(body,now);
  return receipts.filter(r=>["fred","twelve_data"].includes(r.provider)).map(r=>{
    const raw=body.data.data_provider_registry.find(x=>x.provider===r.provider);
    if (r.provider==="twelve_data" && raw.value!==null && raw.value<=0) throw Error("FX rate");
    return {...r,unit:raw.unit,value:raw.value};
  });
}

export async function quantMacro(env) {
  const state={source:"veto.quant.v3",execution_authorized:false};
  if (!configured(env)) return {...state,observedAt:Date.now(),status:"UNCONFIGURED",rows:[]};
  try {
    const body=await readQuant("/v3/atlas/providers",env), at=Date.now();
    return {...state,observedAt:at,status:"RECORDED",rows:projectMacroBrief(body,at)};
  } catch {
    return {...state,observedAt:Date.now(),status:"UNAVAILABLE",rows:[]};
  }
}
