import { useEffect, useMemo, useState } from "react";

export type CrossAssetQuote = {
  symbol: string;
  price: number;
  changePercent: number | null;
  previousClose: number | null;
  providerSymbol: string;
  providerDate: string | null;
  providerTime: string | null;
  fetchedAt: string;
  source: "STOOQ_PUBLIC_QUOTE";
  authority: "MARKET_DATA_ONLY";
};

type QuotePayload = {
  provider?: string;
  authority?: string;
  quotes?: unknown;
  fetchedAt?: string;
  error?: string;
};

type QuoteTransport = "CONNECTING" | "LIVE" | "DEGRADED";

const REFRESH_MS = 60_000;

function validQuote(value: unknown): value is CrossAssetQuote {
  if (!value || typeof value !== "object") return false;
  const quote = value as Record<string, unknown>;
  return (
    typeof quote.symbol === "string" &&
    typeof quote.price === "number" &&
    Number.isFinite(quote.price) &&
    quote.price > 0 &&
    quote.source === "STOOQ_PUBLIC_QUOTE" &&
    quote.authority === "MARKET_DATA_ONLY"
  );
}

export function useCrossAssetQuotes() {
  const [rows, setRows] = useState<CrossAssetQuote[]>([]);
  const [transport, setTransport] = useState<QuoteTransport>("CONNECTING");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const refresh = async () => {
      try {
        const response = await fetch("/api/market-quotes", {
          headers: { Accept: "application/json" },
          cache: "no-store",
        });
        const payload = (await response.json()) as QuotePayload;
        if (!response.ok) throw new Error(payload.error ?? `market_quotes_${response.status}`);
        const nextRows = Array.isArray(payload.quotes) ? payload.quotes.filter(validQuote) : [];
        if (!active) return;
        setRows(nextRows);
        setTransport(nextRows.length ? "LIVE" : "DEGRADED");
        setError(nextRows.length ? null : "No cross-asset reference quotes were observed.");
      } catch (cause) {
        if (!active) return;
        setTransport("DEGRADED");
        setError(cause instanceof Error ? cause.message : "Cross-asset quote source unavailable.");
      } finally {
        if (active) timer = setTimeout(refresh, REFRESH_MS);
      }
    };

    void refresh();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, []);

  const bySymbol = useMemo(
    () => Object.fromEntries(rows.map((quote) => [quote.symbol.toUpperCase(), quote])),
    [rows],
  );

  return { rows, bySymbol, transport, error };
}
