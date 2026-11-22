import { useEffect, useState } from "react";
import { candleOpenAt, currentHyperliquidCandle } from "@/data/market/chart-open-candle";
import type { Candle } from "@/data/market/market-intelligence";
import type { AutoChartInterval } from "@/domain/auto-chart-analysis";

type Observation = { key: string; row: Candle; at: number };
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
    if (!enabled || symbol.startsWith("BINANCE:") || typeof WebSocket === "undefined") return;
    let socket: WebSocket | null = null;
    let newest: Observation | null = null;
    let timer: number | undefined;
    let watchdog: number | undefined;
    let connectedAt = 0;
    let lastMessage = 0;
    let failures = 0;
    let stopped = false;
    const visible = () => !document.hidden && navigator.onLine;
    const disconnect = () => {
      window.clearTimeout(timer);
      window.clearInterval(watchdog);
      const previous = socket;
      socket = null;
      if (previous) previous.close();
      newest = null;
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
        ws = new WebSocket("wss://api.hyperliquid.xyz/ws");
      } catch {
        reconnect();
        return;
      }
      socket = ws;
      connectedAt = Date.now();
      lastMessage = 0;
      ws.onopen = () => {
        if (socket === ws) ws.send(JSON.stringify({
          method: "subscribe", subscription: {type: "candle", coin: symbol, interval},
        }));
      };
      ws.onmessage = event => {
        if (socket !== ws || !visible() || typeof event.data !== "string" ||
            event.data.length > 512_000) return;
        const now = Date.now();
        let frame: unknown;
        try { frame = JSON.parse(event.data); } catch { return; }
        lastMessage = now;
        failures = 0;
        const row = currentHyperliquidCandle(frame, symbol, interval, now);
        if (!row || (newest?.row.openTime === row.openTime && row.trades < newest.row.trades)) return;
        newest = {key, row, at: now};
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
        if (ws.readyState === WebSocket.OPEN && now - Math.max(lastMessage, connectedAt) > 20_000)
          ws.send(JSON.stringify({method: "ping"}));
        if (newest) setStream(newest);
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
      (!openSnapshot || stream.row.trades >= openSnapshot.trades)) {
    return {row: stream.row, source: "stream" as const};
  }
  return openSnapshot ? {row: openSnapshot, source: "snapshot" as const} : null;
}
