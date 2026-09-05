import { useQuery } from "@tanstack/react-query";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import { parseProductContext } from "@/domain/product-intelligence";

type ProductContextResponse = {
  status: string;
  context: unknown;
  reason_code?: string;
};

export function useProductContext() {
  const now = useEvidenceClock();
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
        return { status: "DEGRADED", context: null, reason_code: "CONTEXT_UNAVAILABLE" } satisfies ProductContextResponse;
      }
      return payload;
    },
    retry: false,
    staleTime: 10_000,
    refetchInterval: 30_000,
  });
  const context = query.isError
    ? null
    : parseProductContext(query.data?.context, now);
  return {
    context,
    now,
    status: query.isPending
      ? "CONNECTING"
      : query.isError
        ? "DEGRADED"
        : context
          ? "OBSERVED"
          : (query.data?.status ?? "DEGRADED"),
    reasonCode: query.isError
      ? "CONTEXT_FETCH_FAILED"
      : (query.data?.reason_code ?? null),
  };
}
