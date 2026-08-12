import { useEffect, useMemo, useState } from "react";
import type { VenueId } from "@/domain/execution-infra";
import { rankVenues } from "@/domain/venue-routing";
import { healthCheckVenue, PUBLIC_MARKET_FETCHERS, type VenueHealth, type VenueMarketSnapshot } from "./public-market";

const VENUES: VenueId[] = ["hyperliquid", "binance", "bybit", "okx"];

export function useVenueComparison(symbol: string) {
  const [quotes, setQuotes] = useState<VenueMarketSnapshot[]>([]);
  const [health, setHealth] = useState<VenueHealth[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastRefreshAt, setLastRefreshAt] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setInterval> | null = null;

    const refresh = async () => {
      const results = await Promise.allSettled(VENUES.map((venue) => PUBLIC_MARKET_FETCHERS[venue](symbol)));
      if (cancelled) return;
      const nextQuotes: VenueMarketSnapshot[] = [];
      const nextHealth: VenueHealth[] = [];
      results.forEach((result, index) => {
        const venue = VENUES[index];
        if (!venue) return;
        if (result.status === "fulfilled") {
          nextQuotes.push(result.value);
          nextHealth.push({
            venue,
            status: result.value.latencyMs > 1500 ? "DEGRADED" : "HEALTHY",
            latencyMs: result.value.latencyMs,
            checkedAt: Date.now(),
          });
        } else {
          nextHealth.push({
            venue,
            status: "STALE",
            checkedAt: Date.now(),
            error: result.reason instanceof Error ? result.reason.message : "Venue unavailable",
          });
        }
      });
      setQuotes(nextQuotes);
      setHealth(nextHealth);
      setLastRefreshAt(Date.now());
      setLoading(false);
    };

    setLoading(true);
    void refresh();
    timer = setInterval(() => void refresh(), 20_000);
    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
    };
  }, [symbol]);

  const routing = useMemo(() => rankVenues(symbol, quotes, health), [symbol, quotes, health]);
  return { quotes, health, routing, loading, lastRefreshAt };
}

export async function checkAllVenueHealth() {
  return Promise.all(VENUES.map((venue) => healthCheckVenue(venue)));
}
