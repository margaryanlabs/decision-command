import "@tanstack/react-start/server-only";
import {binanceSpotPublicGuard} from "../domain/veto-binance-public-guard.ts";
import {
  createVenueFlowReducer, venueWebSocketHeartbeat, vetoVenueFeed,
  type VetoVenueFeed,
} from "../domain/veto-multivenue-flow.ts";
import { SCALP_BOOTSTRAP_SYMBOLS, scalpVenue } from "../domain/veto-scalp-catalogue.ts";
import { readScalpCatalogue } from "./veto-scalp-catalogue.server.ts";
import { createBinanceSpotSession } from "../data/market/veto-binance-spot-depth.ts";
import { parseKrakenPrecisionFrame } from "../domain/veto-kraken-venue-flow.ts";
import { parseVetoLiveBook, parseVetoLiveTrades } from "../domain/veto-live-market.ts";
import {
  createMarketDataGatewayBuffer, type GatewaySnapshot,
} from "../domain/veto-market-gateway-core.ts";

/**
 * Process-local, demand-driven Render/Nitro gateway pilot. Each requested
 * venue+instrument has one upstream worker per server process (two sockets for
 * Binance USD-M, which separates public depth from market aggTrade).
 * No credentials, accounts, orders, forced cross-venue substitution or
 * unapproved public market-data redistribution.
 */
const MAX_WORKERS = 12;
const IDLE_TTL_MS = 60_000;
const MAX_FRAME_BYTES = 600_000;
const WS_OPEN_TIMEOUT_MS = 10_000;
const WS_IDLE_MS = 35_000;
type GatewayResult = {ok: true; data: GatewaySnapshot} |
  {ok: false; code: string};
type Worker = {
  feed: VetoVenueFeed; buffer: ReturnType<typeof createMarketDataGatewayBuffer>;
  lastRequestedAt: number; active: boolean; ensure: () => void; dispose: () => void;
};
const workers = new Map<string, Worker>();
let sweepTimer: ReturnType<typeof setInterval> | null = null;

export function marketDataGatewayEnabled(): boolean {
  return process.env["VETO_MARKET_GATEWAY_ENABLED"] === "true" &&
    process.env["VETO_MARKET_GATEWAY_PUBLIC_DISPLAY_APPROVED"] === "true";
}

async function verifiedOkxMultiplier(feed: VetoVenueFeed): Promise<number> {
  if (feed.venue !== "okx-swap") return 1;
  const response = await fetch(
    "https://www.okx.com/api/v5/public/instruments?instType=SWAP&instId=" +
    encodeURIComponent(feed.exchangeSymbol),
    {signal: AbortSignal.timeout(7_000), redirect: "error", cache: "no-store"},
  );
  if (!response.ok) throw Error("OKX_METADATA_HTTP_" + response.status);
  const data: unknown = await response.json();
  if (!data || typeof data !== "object" || Array.isArray(data)) throw Error("OKX_BAD_METADATA");
  const root = data as {code?: unknown; data?: unknown};
  if (root.code !== "0" || !Array.isArray(root.data) || root.data.length !== 1)
    throw Error("OKX_BAD_METADATA");
  const row = root.data[0] as Record<string, unknown>;
  if (row["instId"] !== feed.exchangeSymbol || row["instType"] !== "SWAP" ||
    row["ctType"] !== "linear" || row["ctValCcy"] !== feed.base ||
    row["state"] !== "live" || typeof row["ctVal"] !== "string" ||
    !/^(?:[0-9]+)(?:\.[0-9]+)?$/.test(row["ctVal"]))
    throw Error("OKX_CONTRACT_UNIT_UNVERIFIED");
  const unit = Number(row["ctVal"]);
  if (!Number.isFinite(unit) || unit <= 0) throw Error("OKX_CONTRACT_UNIT_UNVERIFIED");
  return unit;
}

function createWorker(feed: VetoVenueFeed): Worker {
  const buffer = createMarketDataGatewayBuffer(feed);
  let lastRequestedAt = Date.now();
  let generation = 0, failures = 0, opening = false, disposed = false;
  let lastFrameAt = Date.now();
  let lastPingAt = lastFrameAt;
  let sockets: WebSocket[] = [];
  let spotSession: ReturnType<typeof createBinanceSpotSession> | null = null;
  let retry: ReturnType<typeof setTimeout> | null = null;
  let openTimer: ReturnType<typeof setTimeout> | null = null;
  const clearTimers = () => {
    if (retry !== null) clearTimeout(retry);
    if (openTimer !== null) clearTimeout(openTimer);
    retry = null; openTimer = null;
  };
  const closeSockets = () => {
    generation++;
    spotSession?.close(); spotSession = null;
    const old = sockets; sockets = [];
    for (const socket of old) {
      socket.onopen = null; socket.onmessage = null;
      socket.onerror = null; socket.onclose = null;
      try { socket.close(); } catch { /* already closed */ }
    }
  };
  const schedule = () => {
    if (disposed || Date.now() - lastRequestedAt > IDLE_TTL_MS) return;
    if (retry !== null) return;
    const delay = Math.max(Math.min(30_000, 1_000 * 2 ** Math.min(failures, 5)),feed.venue==="binance-spot"?binanceSpotPublicGuard.remaining():0);
    retry = setTimeout(() => {retry = null; void open();}, delay);
  };
  const fail = (reason: string) => {
    if (disposed) return;
    clearTimers(); closeSockets(); opening = false;
    buffer.disconnect(reason, Date.now());
    failures++; schedule();
  };
  const onPayload = (rawText: string, now: number,
    reducer: ReturnType<typeof createVenueFlowReducer>) => {
    if (rawText === "pong") return;
    let payload: unknown;
    try {
      payload = feed.venue === "kraken-spot" ?
        parseKrakenPrecisionFrame(rawText) : JSON.parse(rawText);
    } catch { fail("INVALID_PROVIDER_FRAME"); return; }
    if (payload && typeof payload === "object" && !Array.isArray(payload)) {
      const event = payload as Record<string, unknown>;
      if (event["success"] === false || event["event"] === "error") {
        fail("PROVIDER_SUBSCRIPTION_REJECTED"); return;
      }
    }
    if (feed.venue === "hyperliquid") {
      const trades = parseVetoLiveTrades(payload, feed.base, now);
      const book = parseVetoLiveBook(payload, feed.base, now);
      if (trades.length && !buffer.ingest({kind: "trades", trades}, now)) {
        fail("INVALID_HYPERLIQUID_TAPE"); return;
      }
      if (book && !buffer.ingest({kind: "book", book, quality: feed.quality}, now))
        fail("INVALID_HYPERLIQUID_BOOK");
      return;
    }
    const reduced = spotSession ? spotSession.read(payload, now) : reducer.push(payload, now);
    if (reduced && !buffer.ingest(reduced, now))
      fail(reduced.kind === "gap" ? reduced.reason : "INVALID_VENUE_DATA");
  };
  async function open() {
    if (disposed || opening || sockets.length ||
      Date.now() - lastRequestedAt > IDLE_TTL_MS) return;
    if(feed.venue==="binance-spot"&&binanceSpotPublicGuard.remaining()>0){buffer.disconnect("SNAPSHOT_UNAVAILABLE",Date.now());schedule();return;}
    if (typeof WebSocket === "undefined") {
      buffer.disconnect("NODE_WEBSOCKET_UNAVAILABLE", Date.now()); return;
    }
    opening = true;
    try {
      const multiplier = await verifiedOkxMultiplier(feed);
      if (disposed || Date.now() - lastRequestedAt > IDLE_TTL_MS) {
        opening = false; return;
      }
      const reducer = createVenueFlowReducer(feed, multiplier);
      spotSession = feed.venue === "binance-spot" ? createBinanceSpotSession(feed) : null;
      const primaryUrl = feed.venue === "hyperliquid" ?
        "wss://api.hyperliquid.xyz/ws" : feed.wsUrl;
      if (!primaryUrl) throw Error("VENUE_WEBSOCKET_UNAVAILABLE");
      // Every URL is selected by a static venue registry; never user supplied.
      const urls = [primaryUrl, ...(feed.tradesWsUrl ? [feed.tradesWsUrl] : [])];
      const seq = ++generation;
      // Assign each socket immediately so a constructor failure on the second
      // Binance connection cannot leak an untracked first connection.
      sockets = [];
      for (const url of urls) sockets.push(new WebSocket(url));
      lastFrameAt = Date.now();
      lastPingAt = lastFrameAt;
      openTimer = setTimeout(() => {
        if (generation === seq && opening) fail("UPSTREAM_CONNECT_TIMEOUT");
      }, WS_OPEN_TIMEOUT_MS);
      for (const [index, socket] of sockets.entries()) {
        socket.onopen = () => {
          if (disposed || generation !== seq) return;
          try {
            if (index === 0) {
              if (feed.venue === "hyperliquid") {
                socket.send(JSON.stringify({method: "subscribe",
                  subscription: {type: "trades", coin: feed.base}}));
                socket.send(JSON.stringify({method: "subscribe",
                  subscription: {type: "l2Book", coin: feed.base}}));
              } else if (feed.subscribe) {
                for (const request of Array.isArray(feed.subscribe) ?
                  feed.subscribe : [feed.subscribe]) socket.send(JSON.stringify(request));
              }
            }
          } catch { fail("UPSTREAM_SUBSCRIBE_FAILED"); return; }
          if (sockets.every(item => item.readyState === WebSocket.OPEN)) {
            if (openTimer !== null) clearTimeout(openTimer);
            openTimer = null; opening = false; failures = 0;
            reducer.reset(); buffer.connect(Date.now());
          }
        };
        socket.onmessage = event => {
          if (disposed || generation !== seq ||
            !sockets.every(item => item.readyState === WebSocket.OPEN)) return;
          if (typeof event.data !== "string" || event.data.length > MAX_FRAME_BYTES) {
            fail("UPSTREAM_FRAME_TOO_LARGE"); return;
          }
          lastFrameAt = Date.now();
          onPayload(event.data, lastFrameAt, reducer);
        };
        socket.onerror = () => {
          if (generation === seq) fail("UPSTREAM_WEBSOCKET_ERROR");
        };
        socket.onclose = () => {
          if (generation === seq) fail("UPSTREAM_WEBSOCKET_DISCONNECTED");
        };
      }
    } catch {
      fail("UPSTREAM_OR_CONTRACT_METADATA_UNAVAILABLE");
    }
  }
  const interval = setInterval(() => {
    if (disposed) return;
    if (Date.now() - lastRequestedAt > IDLE_TTL_MS) {
      dispose(); workers.delete(feed.venue + ":" + feed.base); return;
    }
    if (sockets.length && Date.now() - lastFrameAt > WS_IDLE_MS)
      fail("UPSTREAM_IDLE");
    const primary = sockets[0];
    if (primary?.readyState === WebSocket.OPEN) {
      const now = Date.now();
      const heartbeat = venueWebSocketHeartbeat(feed.venue, now, lastPingAt, lastFrameAt);
      if (heartbeat) {
        try {
          primary.send(heartbeat);
          lastPingAt = now;
        } catch {
          fail("UPSTREAM_HEARTBEAT_FAILED");
        }
      }
    }
    if (!opening && !sockets.length && retry === null) schedule();
  }, 5_000);
  const dispose = () => {
    disposed = true; clearInterval(interval);
    clearTimers(); closeSockets(); opening = false;
    buffer.disconnect("WORKER_IDLE", Date.now());
  };
  return {
    feed, buffer,
    get lastRequestedAt() { return lastRequestedAt; },
    set lastRequestedAt(value) { lastRequestedAt = value; },
    get active() { return !disposed; },
    ensure: () => { if (!disposed && !opening && !sockets.length && retry === null) void open(); },
    dispose,
  };
}

function sweep() {
  for (const [key, worker] of workers) {
    if (!worker.active || Date.now() - worker.lastRequestedAt > IDLE_TTL_MS) {
      worker.dispose(); workers.delete(key);
    }
  }
  if (workers.size === 0 && sweepTimer !== null) {
    clearInterval(sweepTimer); sweepTimer = null;
  }
}

/** Explicitly gated HTTP read model. Not a distributed event bus or replay DB. */
export async function readMarketDataGateway(venueInput: string, base: string): Promise<GatewayResult> {
  if (!marketDataGatewayEnabled()) return {ok: false, code: "GATEWAY_NOT_ENABLED"};
  const venue = scalpVenue(venueInput);
  const feed = venue && vetoVenueFeed(venue, base);
  if (!venue || !feed) return {ok: false, code: "UNSUPPORTED_VENUE_INSTRUMENT"};
  if (typeof WebSocket === "undefined")
    return {ok: false, code: "NODE_WEBSOCKET_UNAVAILABLE"};
  if (!SCALP_BOOTSTRAP_SYMBOLS.includes(base)) {
    try {
      const catalogue = await readScalpCatalogue(venue);
      if (!catalogue.symbols.includes(base))
        return {ok: false, code: catalogue.complete ? "UNSUPPORTED_VENUE_INSTRUMENT" : "GATEWAY_CATALOGUE_UNAVAILABLE"};
    } catch {
      return {ok: false, code: "GATEWAY_CATALOGUE_UNAVAILABLE"};
    }
  }
  const key = feed.venue + ":" + feed.base;
  let worker = workers.get(key);
  if (!worker) {
    sweep();
    if (workers.size >= MAX_WORKERS) return {ok: false, code: "GATEWAY_CAPACITY_EXCEEDED"};
    worker = createWorker(feed);
    workers.set(key, worker);
    if (sweepTimer === null) sweepTimer = setInterval(sweep, 15_000);
  }
  worker.lastRequestedAt = Date.now();
  worker.ensure();
  return {ok: true, data: worker.buffer.snapshot(Date.now())};
}
