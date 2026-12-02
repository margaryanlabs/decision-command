import { useQuery } from "@tanstack/react-query";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import { parseProductContext } from "@/domain/product-intelligence";
import { useDataHealth } from "./use-data-health";

type ProductContextResponse = {
  status: string;
  context: unknown;
  reason_code?: string;
};

export function useProductContext(symbol = "BTC") {
  const now = useEvidenceClock();
  const health = useDataHealth();
  const upper = symbol.toUpperCase();
  const canonicalContext =
    health.rows.find((row) => row.dataset === "context" && row.instrument_id === upper) ?? null;
  const query = useQuery({
    queryKey: ["product-context-v1"],
    queryFn: async ({ signal }) => {
      const response = await fetch("/api/context", {
        signal: AbortSignal.any([signal, AbortSignal.timeout(7000)]),
      });
      const payload = (await response.json().catch(() => ({
        status: "DEGRADED",
        context: null,
        reason_code: "CONTEXT_INVALID_RESPONSE",
      }))) as ProductContextResponse;
      if (!response.ok && !payload.status) {
        return {
          status: "DEGRADED",
          context: null,
          reason_code: "CONTEXT_UNAVAILABLE",
        } satisfies ProductContextResponse;
      }
      return payload;
    },
    retry: false,
    staleTime: 10_000,
    refetchInterval: 30_000,
  });
  const context = query.isError ? null : parseProductContext(query.data?.context, now);
  const canonicalLive = canonicalContext?.effectiveStatus === "LIVE";

  // The canonical production context health is authoritative for whether context exists.
  // The richer geographic/capital Atlas projection is optional and may still be empty.
  const status = context
    ? "OBSERVED"
    : canonicalLive
      ? "OBSERVED"
      : query.isPending
        ? "CONNECTING"
        : query.isError
          ? "DEGRADED"
          : (query.data?.status ?? "DEGRADED");
  const reasonCode = context || canonicalLive
    ? null
    : query.isError
      ? "CONTEXT_FETCH_FAILED"
      : (query.data?.reason_code ?? null);

  return {
    context,
    canonicalContext,
    canonicalLive,
    now,
    status,
    reasonCode,
  };
}
