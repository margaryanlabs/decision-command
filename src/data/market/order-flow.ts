export type TradePrint = {
  coin: string;
  side: "A" | "B";
  px: number;
  sz: number;
  time: number;
  hash?: string | undefined;
};

export type OrderFlowSnapshot = {
  symbol: string;
  buyNotional: number;
  sellNotional: number;
  deltaUsd: number;
  cvdUsd: number;
  buyShare: number;
  tradeCount: number;
  largeTradeShare: number;
  pressureScore: number;
  flowLabel: "BUY-DOMINANT" | "BALANCED" | "SELL-DOMINANT";
  updatedAt: number;
};

const WS_URL = "wss://api.hyperliquid.xyz/ws";

function empty(symbol: string): OrderFlowSnapshot {
  return {
    symbol,
    buyNotional: 0,
    sellNotional: 0,
    deltaUsd: 0,
    cvdUsd: 0,
    buyShare: 0.5,
    tradeCount: 0,
    largeTradeShare: 0,
    pressureScore: 50,
    flowLabel: "BALANCED",
    updatedAt: Date.now(),
  };
}

export function deriveOrderFlow(symbol: string, trades: TradePrint[], priorCvd = 0): OrderFlowSnapshot {
  let buyNotional = 0;
  let sellNotional = 0;
  let largeNotional = 0;
  let totalNotional = 0;
  for (const trade of trades) {
    const notional = trade.px * trade.sz;
    totalNotional += notional;
    if (trade.side === "B") buyNotional += notional;
    else sellNotional += notional;
    if (notional >= 25_000) largeNotional += notional;
  }
  const deltaUsd = buyNotional - sellNotional;
  const cvdUsd = priorCvd + deltaUsd;
  const buyShare = totalNotional > 0 ? buyNotional / totalNotional : 0.5;
  const largeTradeShare = totalNotional > 0 ? largeNotional / totalNotional : 0;
  const pressureScore = Math.max(0, Math.min(100, Math.round(50 + (buyShare - 0.5) * 100)));
  const flowLabel = pressureScore >= 58 ? "BUY-DOMINANT" : pressureScore <= 42 ? "SELL-DOMINANT" : "BALANCED";
  return { symbol, buyNotional, sellNotional, deltaUsd, cvdUsd, buyShare, tradeCount: trades.length, largeTradeShare, pressureScore, flowLabel, updatedAt: Date.now() };
}

export function connectOrderFlow(symbol: string, listener: (snapshot: OrderFlowSnapshot) => void) {
  if (typeof window === "undefined" || typeof WebSocket === "undefined") return () => undefined;
  let socket: WebSocket | null = null;
  let stopped = false;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let cvd = 0;
  let buffer: TradePrint[] = [];
  let flushTimer: ReturnType<typeof setInterval> | null = null;
  let attempts = 0;

  const flush = () => {
    if (!buffer.length) return;
    const snapshot = deriveOrderFlow(symbol, buffer, cvd);
    cvd = snapshot.cvdUsd;
    buffer = [];
    listener(snapshot);
  };

  const open = () => {
    if (stopped) return;
    socket = new WebSocket(WS_URL);
    socket.onopen = () => {
      attempts = 0;
      socket?.send(JSON.stringify({ method: "subscribe", subscription: { type: "trades", coin: symbol } }));
    };
    socket.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data) as { channel?: string; data?: Array<{ coin: string; side: "A" | "B"; px: string; sz: string; time: number; hash?: string }> };
        if (message.channel !== "trades" || !Array.isArray(message.data)) return;
        for (const trade of message.data) {
          const px = Number(trade.px);
          const sz = Number(trade.sz);
          if (!Number.isFinite(px) || !Number.isFinite(sz)) continue;
          buffer.push({ coin: trade.coin, side: trade.side, px, sz, time: trade.time, hash: trade.hash });
        }
      } catch {
        // Ignore malformed frames; reconnect is handled by socket lifecycle.
      }
    };
    socket.onclose = () => {
      if (stopped) return;
      attempts += 1;
      reconnectTimer = setTimeout(open, Math.min(15_000, 1_000 * 2 ** Math.min(attempts, 4)));
    };
  };

  listener(empty(symbol));
  flushTimer = setInterval(flush, 1_000);
  open();

  return () => {
    stopped = true;
    if (flushTimer) clearInterval(flushTimer);
    if (reconnectTimer) clearTimeout(reconnectTimer);
    socket?.close();
  };
}
