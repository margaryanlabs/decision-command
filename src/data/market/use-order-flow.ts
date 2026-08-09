import { useEffect, useState } from "react";
import { connectOrderFlow, type OrderFlowSnapshot } from "./order-flow";

function initial(symbol: string): OrderFlowSnapshot {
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

export function useOrderFlow(symbol: string) {
  const [snapshot, setSnapshot] = useState<OrderFlowSnapshot>(() => initial(symbol));

  useEffect(() => {
    setSnapshot(initial(symbol));
    return connectOrderFlow(symbol, setSnapshot);
  }, [symbol]);

  return snapshot;
}
