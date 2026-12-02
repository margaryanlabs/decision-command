/**
 * Contract for the existing owner-scoped Supabase RPC
 * public.veto_get_paper_portfolio() -> veto.paper_portfolios.
 *
 * Server portfolio is NOT an exchange account, a local browser Paper Lab
 * session, an executable order route or audited proof of edge.
 */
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

const isObject = (x: unknown): x is Record<string, unknown> =>
  Boolean(x && typeof x === "object" && !Array.isArray(x));
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const timestamp = (x: unknown) =>
  typeof x === "string" && /(?:Z|[+-]\d\d(?::?\d\d)?)$/i.test(x) && Number.isFinite(Date.parse(x));
const asFinite = (x: unknown, negative = false): number | null => {
  if (!(typeof x === "number" || (typeof x === "string" && x.trim().length > 0))) return null;
  const n = Number(x);
  return Number.isFinite(n) && Math.abs(n) < 1e12 && (negative || n >= 0) ? n : null;
};

export function parseServerPaperPortfolio(raw: unknown): ServerPaperPortfolio | null {
  // RPC returns a *set* of rows: zero means the user has no active paper account.
  if (!Array.isArray(raw) || raw.length > 1) throw new Error("INVALID_SERVER_PAPER_RESPONSE");
  if (raw.length === 0) return null;
  const row: unknown = raw[0];
  if (!isObject(row) || typeof row["paper_portfolio_id"] !== "string" ||
      !uuid.test(row["paper_portfolio_id"]) || typeof row["name"] !== "string" ||
      row["name"].length < 1 || row["name"].length > 250 ||
      row["status"] !== "ACTIVE" || row["source_class"] !== "PAPER_SIMULATED" ||
      row["capital_authority"] !== "PAPER_ONLY" ||
      row["observed_equity_eligible"] !== false ||
      row["grants_execution_authority"] !== false ||
      row["eligible_for_proof_edge"] !== false ||
      !timestamp(row["created_at"]) || !timestamp(row["updated_at"]))
    throw new Error("INVALID_SERVER_PAPER_AUTHORITY");
  const starting = asFinite(row["starting_equity_usd"]);
  const cash = asFinite(row["cash_usd"]);
  const fees = asFinite(row["fees_usd"]);
  const funding = asFinite(row["funding_usd"], true);
  const realized = asFinite(row["realized_pnl_usd"], true);
  if (starting === null || starting < 100 || cash === null || fees === null ||
      funding === null || realized === null)
    throw new Error("INVALID_SERVER_PAPER_ACCOUNTING");
  return {
    paper_portfolio_id: row["paper_portfolio_id"],
    name: row["name"],
    starting_equity_usd: starting,
    cash_usd: cash,
    realized_pnl_usd: realized,
    fees_usd: fees,
    funding_usd: funding,
    status: "ACTIVE",
    source_class: "PAPER_SIMULATED",
    capital_authority: "PAPER_ONLY",
    observed_equity_eligible: false,
    grants_execution_authority: false,
    eligible_for_proof_edge: false,
    created_at: row["created_at"] as string,
    updated_at: row["updated_at"] as string,
  };
}

/** The existing upsert RPC resets an ACTIVE account. Expose creation only for
 * genuinely empty owner-scoped accounts, not balance resets or hidden joins.
 */
export function serverPaperCreateAllowed(status: string, portfolio: ServerPaperPortfolio | null): boolean {
  return status === "EMPTY" && portfolio === null;
}
