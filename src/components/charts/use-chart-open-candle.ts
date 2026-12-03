import { useEffect, useState } from "react";
import { candleOpenAt, currentBinanceCandle, currentHyperliquidCandle, formingCandleCanFollow, isFreshChartCandleReceipt } from "@/data/market/chart-open-candle";
import { parseBinanceInstrumentId } from "@/data/market/binance-markets";
import type { Candle } from "@/data/market/market-intelligence";
import {nativeCandleSpan,type NativeChartInterval} from "@/domain/chart-native-intervals";

type Observation = { key: string; row: Candle; at: number; eventTime: number };
const socketMaxAge = 45_000;
const snapshotMaxAge = 90_000;
type StreamPhase = "connecting" | "live" | "reconnecting" | "unavailable";

export function useChartOpenCandle(
  symbol: string, interval: NativeChartInterval, enabled: boolean,
  snapshot: Candle | null, fetchedAt: number, clock: number, onRecovery: () => void,
) {
  const key = symbol + ":" + interval;
  const binanceIdentity=parseBinanceInstrumentId(symbol);
  const venue=binanceIdentity?(binanceIdentity.kind==="spot"?"binance-spot":"binance-usdm"):"hyperliquid";
  const supported=(!symbol.startsWith("BINANCE:")||!!binanceIdentity)&&nativeCandleSpan(venue,interval)!==null;
  const [stream, setStream] = useState<Observation | null>(null);
  const [status, setStatus] = useState<{ key: string; phase: StreamPhase } | null>(null);
  useEffect(() => {
    setStream(null);
    if (!enabled || !supported || typeof WebSocket === "undefined") return;
    const binance = parseBinanceInstrumentId(symbol);
    if (symbol.startsWith("BINANCE:") && !binance) return;
    const endpoint = binance
      ? (binance.kind === "spot" ? "wss://data-stream.binance.vision/ws/" : "wss://fstream.binance.com/market/ws/") +
        binance.symbol.toLowerCase() + "@kline_" + interval
      : "wss://api.hyperliquid.xyz/ws";
    let socket: WebSocket | null = null;
    let newest: Observation | null = null;
    let lastAccepted: Observation | null = null;
    let timer: number | undefined;
    let watchdog: number | undefined;
    let connectedAt = 0;
    let lastMessage = 0;
    let lastPing = 0;
    let failures = 0;
    let stopped = false;
    let hasConnected = false;
    const visible = () => !document.hidden && navigator.onLine;
    const disconnect = () => {
      window.clearTimeout(timer);
      window.clearInterval(watchdog);
      const previous = socket;
      socket = null;
      newest = null;
      if(previous){
        previous.onopen=null;previous.onmessage=null;previous.onerror=null;previous.onclose=null;
        try{previous.close();}catch{/* already closed */}
      }
      if (!stopped) setStream(null);
    };
    const reconnect = () => {
      disconnect();
      if (!stopped) setStatus({ key, phase: visible() ? "reconnecting" : "unavailable" });
      if (!stopped && visible())
        timer = window.setTimeout(connect, Math.min(30_000, 1_000 * 2 ** Math.min(failures++, 5)));
    };
    function connect() {
      if (stopped || socket || !visible()) return;
      let ws: WebSocket;
      try {
        ws = new WebSocket(endpoint);
      } catch {
        reconnect();
        return;
      }
      socket = ws;
      setStatus({ key, phase: hasConnected || failures > 0 ? "reconnecting" : "connecting" });
      connectedAt = Date.now();
      lastMessage = 0;
      lastPing = 0;
      ws.onopen = () => {
        if (socket !== ws) return;
        if (hasConnected || failures > 0) onRecovery();
        hasConnected = true;
        if (!binance) ws.send(JSON.stringify({
          method: "subscribe", subscription: {type: "candle", coin: symbol, interval},
        }));
      };
      ws.onmessage = event => {
        if (socket !== ws || !visible() || typeof event.data !== "string" ||
            event.data.length > 512_000) return;
        const now = Date.now();
        let frame: unknown;
        try { frame = JSON.parse(event.data); } catch { return; }
        if (!binance && frame && typeof frame === "object" && "channel" in frame &&
            (frame.channel === "pong" || frame.channel === "subscriptionResponse")) {
          lastMessage = now;
          return;
        }
        const observed = binance ? currentBinanceCandle(frame, binance.symbol, interval, now,binance.kind==="spot"?"binance-spot":"binance-usdm") : null;
        const row = binance ? observed?.row : currentHyperliquidCandle(frame, symbol, interval, now);
        if (!row) return;
        const eventTime = observed?.eventTime ?? now;
        lastMessage = now;
        if (lastAccepted && (eventTime < lastAccepted.eventTime || !formingCandleCanFollow(lastAccepted.row, row))) return;
        failures = 0;
        setStatus(previous => previous?.key === key && previous.phase === "live" ? previous : { key, phase: "live" });
        newest = { key, row, eventTime, at: now };
        lastAccepted = newest;
      };
      ws.onerror = ws.onclose = () => { if (socket === ws) reconnect(); };
      watchdog = window.setInterval(() => {
        const now = Date.now();
        if (socket !== ws) return;
        if ((!lastMessage && now - connectedAt > 12_000) ||
            (lastMessage && now - lastMessage > socketMaxAge)) {
          reconnect();
          return;
        }
        if (!binance && ws.readyState === WebSocket.OPEN &&
            now - Math.max(lastMessage, connectedAt, lastPing) > 20_000) {
          lastPing = now;
          ws.send(JSON.stringify({method: "ping"}));
        }
        const fresh = newest && isFreshChartCandleReceipt(newest.at,now,socketMaxAge);
        setStream(fresh ? newest : null);
        if (!fresh) setStatus(previous => previous?.key === key && previous.phase === "live" ? {key,phase:"unavailable"} : previous);
      }, 1_000);
    }
    const onVisibility = () => {
      if (visible()) connect();
      else {
        disconnect();
        setStatus({ key, phase: "unavailable" });
      }
    };
    connect();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", onVisibility);
    window.addEventListener("offline", onVisibility);
    return () => {
      stopped = true;
      disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", onVisibility);
      window.removeEventListener("offline", onVisibility);
    };
  }, [key, symbol, interval, enabled, supported, onRecovery]);

  const phase = enabled && supported && status?.key === key ? status.phase : "unavailable";
  if (!enabled || !supported || !clock) return { candle: null, phase };
  const now = Math.max(clock, Date.now());
  const openTime = candleOpenAt(now, interval);
  const openSnapshot = snapshot?.openTime === openTime && isFreshChartCandleReceipt(fetchedAt,now,snapshotMaxAge)
    ? snapshot : null;
  if (phase === "live" && stream?.key === key && stream.row.openTime === openTime && isFreshChartCandleReceipt(stream.at,now,socketMaxAge) &&
      (!openSnapshot || formingCandleCanFollow(openSnapshot, stream.row))) {
    return { candle: {row: stream.row, source: "stream" as const}, phase };
  }
  return { candle: openSnapshot ? {row: openSnapshot, source: "snapshot" as const} : null, phase: phase === "live" ? "unavailable" as const : phase };
}
