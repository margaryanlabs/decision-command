import { useQuery } from "@tanstack/react-query";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import { parseProductContext } from "@/domain/product-intelligence";

export function useProductContext() {
  const now = useEvidenceClock();
  const query = useQuery({
    queryKey: ["product-context-v1"],
    queryFn: async ({ signal }) => {
      const response = await fetch("/api/context", {
        signal: AbortSignal.any([signal, AbortSignal.timeout(7000)]),
      });
      if (!response.ok) throw new Error("CONTEXT_UNAVAILABLE");
      return (await response.json()) as { status: string; context: unknown };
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
        ? "UNAVAILABLE"
        : context
          ? "OBSERVED"
          : (query.data?.status ?? "UNAVAILABLE"),
  };
}
