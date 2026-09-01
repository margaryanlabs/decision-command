import { useQuery } from "@tanstack/react-query";
import {
  fetchPublicReadModelRows,
  publicReadModelConfigured,
  type PublicReadModelTransport,
} from "@/lib/public-read-model";

/** Share polling across the radar, hero, safety panels and public LIVE. */
export function usePublicEvidence<T>(path: string, interval = 3_000) {
  const query = useQuery({
    queryKey: ["veto-public-evidence", path],
    queryFn: ({ signal }) => fetchPublicReadModelRows<T>(path, signal),
    enabled: publicReadModelConfigured,
    refetchInterval: interval,
    staleTime: 1_000,
    retry: false,
  });
  const rows = query.data ?? [];
  const transport: PublicReadModelTransport = !publicReadModelConfigured
    ? "MISSING_ENV"
    : query.isError
      ? "DEGRADED"
      : query.isPending
        ? "CONNECTING"
        : rows.length
          ? "LIVE"
          : "EMPTY";
  const error = !publicReadModelConfigured ? "SUPABASE_ENV_MISSING" : query.error?.message;
  return { rows, transport, error };
}
