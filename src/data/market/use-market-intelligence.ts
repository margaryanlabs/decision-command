import { useEffect, useState } from "react";
import { loadMarketIntelligence, type Candle, type MarketMicrostructure, type OrderBookSnapshot } from "./market-intelligence";

export function useMarketIntelligence(symbol: string, fundingRate: number) {
  const [candles, setCandles] = useState<Candle[]>([]);
  const [orderBook, setOrderBook] = useState<OrderBookSnapshot | null>(null);
  const [metrics, setMetrics] = useState<MarketMicrostructure | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | null = null;

    const refresh = async () => {
      try {
        const result = await loadMarketIntelligence(symbol, fundingRate);
        if (cancelled) return;
        setCandles(result.candles);
        setOrderBook(result.orderBook);
        setMetrics(result.metrics);
        setError(null);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Market intelligence unavailable");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    setLoading(true);
    void refresh();
    timer = setInterval(() => void refresh(), 15_000);

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, [symbol, fundingRate]);

  return { candles, orderBook, metrics, loading, error };
}
