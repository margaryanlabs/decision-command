import { useCallback, useEffect, useState } from "react";
import { useVetoSession } from "@/data/auth/use-veto-session";
import { supabase } from "@/lib/supabase";

export type ServerPaperPortfolio = {
  paper_portfolio_id: string;
  name: string;
  starting_equity_usd: number;
  cash_usd: number;
  realized_pnl_usd: number;
  fees_usd: number;
  funding_usd: number;
  status: "ACTIVE";
  source_class: "PAPER_SIMULATED";
  capital_authority: "PAPER_ONLY";
  observed_equity_eligible: false;
  grants_execution_authority: false;
  eligible_for_proof_edge: false;
  created_at: string;
  updated_at: string;
};

type Status = "UNAVAILABLE" | "LOADING" | "LIVE" | "ERROR";

function normalize(row: Record<string, unknown>): ServerPaperPortfolio {
  return {
    paper_portfolio_id: String(row["paper_portfolio_id"]),
    name: String(row["name"] ?? "Paper Portfolio"),
    starting_equity_usd: Number(row["starting_equity_usd"] ?? 0),
    cash_usd: Number(row["cash_usd"] ?? 0),
    realized_pnl_usd: Number(row["realized_pnl_usd"] ?? 0),
    fees_usd: Number(row["fees_usd"] ?? 0),
    funding_usd: Number(row["funding_usd"] ?? 0),
    status: "ACTIVE",
    source_class: "PAPER_SIMULATED",
    capital_authority: "PAPER_ONLY",
    observed_equity_eligible: false,
    grants_execution_authority: false,
    eligible_for_proof_edge: false,
    created_at: String(row["created_at"] ?? ""),
    updated_at: String(row["updated_at"] ?? ""),
  };
}

export function useServerPaperPortfolio() {
  const session = useVetoSession();
  const [portfolio, setPortfolio] = useState<ServerPaperPortfolio | null>(null);
  const [status, setStatus] = useState<Status>("UNAVAILABLE");
  const [error, setError] = useState<string | null>(null);
  const canUseServer = Boolean(supabase && session.authenticated);

  const refresh = useCallback(async () => {
    const client = supabase;
    if (!client || !session.authenticated) {
      setPortfolio(null);
      setStatus("UNAVAILABLE");
      setError(null);
      return;
    }
    setStatus("LOADING");
    setError(null);
    const { data, error: rpcError } = await client.rpc("veto_get_paper_portfolio");
    if (rpcError) {
      setStatus("ERROR");
      setError(rpcError.message);
      return;
    }
    const rows = Array.isArray(data) ? data : [];
    setPortfolio(rows.length ? normalize(rows[0] as Record<string, unknown>) : null);
    setStatus("LIVE");
  }, [session.authenticated, session.user?.id]);

  useEffect(() => { void refresh(); }, [refresh]);

  const createOrReset = useCallback(async (startingEquityUsd: number, name = "Paper Portfolio") => {
    const client = supabase;
    if (!client || !session.authenticated) throw new Error("AUTH_REQUIRED_FOR_SERVER_PAPER");
    const { error: rpcError } = await client.rpc("veto_upsert_paper_portfolio", {
      p_starting_equity_usd: startingEquityUsd,
      p_name: name,
    });
    if (rpcError) throw rpcError;
    await refresh();
  }, [refresh, session.authenticated]);

  const archive = useCallback(async () => {
    const client = supabase;
    if (!client || !session.authenticated) throw new Error("AUTH_REQUIRED_FOR_SERVER_PAPER");
    const { error: rpcError } = await client.rpc("veto_archive_paper_portfolio");
    if (rpcError) throw rpcError;
    await refresh();
  }, [refresh, session.authenticated]);

  return { ...session, portfolio, status, error, canUseServer, refresh, createOrReset, archive };
}
