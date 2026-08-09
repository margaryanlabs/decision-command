import { useEffect, useMemo, useState } from "react";
import { fetchCandles, type Candle } from "@/data/market/market-intelligence";
import { buildCorrelationMap } from "@/domain/correlation";

export function usePortfolioCorrelations(symbols: string[]) {
  const key = useMemo(() => [...new Set(symbols.filter(Boolean))].sort().join(","), [symbols]);
  const [series, setSeries] = useState<Record<string, Candle[]>>({});
  const [status, setStatus] = useState<"IDLE" | "LOADING" | "LIVE" | "DEGRADED">("IDLE");

  useEffect(() => {
    const list = key ? key.split(",") : [];
    if (list.length < 2) { setSeries({}); setStatus("IDLE"); return; }
    let cancelled = false;
    const load = async () => {
      setStatus("LOADING");
      const results = await Promise.allSettled(list.map(async (symbol) => [symbol, await fetchCandles(symbol, "1h", 168)] as const));
      if (cancelled) return;
      const next: Record<string, Candle[]> = {};
      let failures = 0;
      for (const result of results) {
        if (result.status === "fulfilled") next[result.value[0]] = result.value[1];
        else failures += 1;
      }
      setSeries(next);
      setStatus(failures ? "DEGRADED" : "LIVE");
    };
    void load();
    const timer = setInterval(() => void load(), 5 * 60_000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [key]);

  return { correlations: useMemo(() => buildCorrelationMap(series), [series]), status, sample: 168 };
}
