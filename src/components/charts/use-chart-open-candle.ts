import { useEffect, useState } from "react";
import { candleOpenAt, currentBinanceCandle, currentHyperliquidCandle, formingCandleCanFollow } from "@/data/market/chart-open-candle";
import { parseBinanceInstrumentId } from "@/data/market/binance-markets";
import type { Candle } from "@/data/market/market-intelligence";
import type { AutoChartInterval } from "@/domain/auto-chart-analysis";

type Observation = { key: string; row: Candle; at: number; eventTime: number };
const socketMaxAge = 45_000;
const snapshotMaxAge = 90_000;

export function useChartOpenCandle(
  symbol: string, interval: AutoChartInterval, enabled: boolean,
  snapshot: Candle | null, fetchedAt: number, clock: number,
) {
  const key = symbol + ":" + interval;
  const [stream, setStream] = useState<Observation | null>(null);
  useEffect(() => {
    setStream(null);
    if (!enabled || typeof WebSocket === "undefined") return;
    const binance = parseBinanceInstrumentId(symbol);
    if (symbol.startsWith("BINANCE:") && !binance) return;
    const endpoint = binance
      ? (binance.kind === "spot" ? "wss://data-stream.binance.vision/ws/" : "wss://fstream.binance.com/market/ws/") +
        binance.symbol.toLowerCase() + "@kline_" + interval
      : "wss://api.hyperliquid.xyz/ws";
    let socket: WebSocket | null = null;
    let newest: Observation | null = null;
    let timer: number | undefined;
    let watchdog: number | undefined;
    let connectedAt = 0;
    let lastMessage = 0;
    let lastPing = 0;
    let failures = 0;
    let stopped = false;
    const visible = () => !document.hidden && navigator.onLine;
    const disconnect = () => {
      window.clearTimeout(timer);
      window.clearInterval(watchdog);
      const previous = socket;
      socket = null;
      if (previous) previous.close();
      if (!stopped) setStream(null);
    };
    const reconnect = () => {
      disconnect();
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
      connectedAt = Date.now();
      lastMessage = 0;
      lastPing = 0;
      ws.onopen = () => {
        if (socket === ws && !binance) ws.send(JSON.stringify({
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
        const observed = binance ? currentBinanceCandle(frame, binance.symbol, interval, now) : null;
        const row = binance ? observed?.row : currentHyperliquidCandle(frame, symbol, interval, now);
        if (!row) return;
        const eventTime = observed?.eventTime ?? now;
        lastMessage = now;
        if (newest && (eventTime < newest.eventTime || !formingCandleCanFollow(newest.row, row))) return;
        failures = 0;
        newest = { key, row, eventTime, at: now };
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
        setStream(newest && now - newest.at <= socketMaxAge ? newest : null);
      }, 1_000);
    }
    const onVisibility = () => { if (visible()) connect(); else disconnect(); };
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
  }, [key, symbol, interval, enabled]);

  if (!enabled || !clock) return null;
  const now = Math.max(clock, stream?.at ?? 0, fetchedAt);
  const openTime = candleOpenAt(now, interval);
  const openSnapshot = snapshot?.openTime === openTime && now - fetchedAt <= snapshotMaxAge
    ? snapshot : null;
  if (stream?.key === key && stream.row.openTime === openTime && now - stream.at <= socketMaxAge &&
      (!openSnapshot || formingCandleCanFollow(openSnapshot, stream.row))) {
    return {row: stream.row, source: "stream" as const};
  }
  return openSnapshot ? {row: openSnapshot, source: "snapshot" as const} : null;
}
