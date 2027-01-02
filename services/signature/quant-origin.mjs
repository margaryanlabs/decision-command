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

const pending = new Map();
export async function quantBars(url, env) {
  const params = url.searchParams, coin = params.get("coin"), interval = params.get("interval");
  if (url.pathname !== "/api/v1/candles" || params.size !== 2 || !products.has(coin) ||
      !steps.has(interval) || env.EXECUTION_AUTHORIZED !== "false" ||
      !env.QUANT_ACCESS_ID || !env.QUANT_ACCESS_SECRET || !(env.VETO_QUANT_INTERNAL_TOKEN?.length >= 32))
    return null;
  const [venue,asset] = products.get(coin);
  const path = "/v3/chart/" + venue + "/" + asset + "?timeframe=" + interval;
  if (!pending.has(path)) {
    const work = (async () => {
      const r = await fetch("https://quant.vetointelligence.com" + path, {
        redirect:"manual", signal:AbortSignal.timeout(5500), cache:"no-store",
        headers:{"CF-Access-Client-Id":env.QUANT_ACCESS_ID,
          "CF-Access-Client-Secret":env.QUANT_ACCESS_SECRET,
          Authorization:"Bearer " + env.VETO_QUANT_INTERNAL_TOKEN}
      });
      if (!r.ok || !r.headers.get("content-type")?.includes("application/json")) throw Error("origin");
      return projectBars(await r.json(), coin, interval);
    })().finally(()=>pending.delete(path));
    pending.set(path,work);
  }
  return pending.get(path);
}
