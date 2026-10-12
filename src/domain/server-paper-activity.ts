/**
 * Owner-scoped server Paper activity, obtained only via
 * public.veto_get_paper_activity(). Read model, not trading authority.
 */
export type PaperServerIntent = {
  intent_id: string;
  symbol: string;
  side: string;
  mode: string;
  gate_decision: string;
  execution_state: string | null;
  requested_notional_usd: number;
  approved_notional_usd: number;
  created_at: string;
  source_admission_event_ts: string | null;
};
export type PaperServerFill = {
  fill_id: string;
  intent_id: string;
  symbol: string;
  side: string;
  venue: string;
  filled_at: string;
  fill_price: number;
  filled_quantity: number;
  filled_notional_usd: number;
  modeled_execution_cost_bps: number;
  realized_pnl_delta_usd: number | null;
  modeled_transaction_cost_usd: number | null;
};
export type PaperServerPosition = {
  paper_position_id: string;
  symbol: string;
  side: string;
  size_base: number;
  notional_usd: number;
  entry_price: number;
  mark_price: number | null;
  unrealized_pnl_usd: number;
  leverage: number;
  updated_at: string;
};
export type PaperServerActivity = {
  portfolio_id: string;
  read_at: string;
  intents: PaperServerIntent[];
  fills: PaperServerFill[];
  positions: PaperServerPosition[];
};
const object = (o: unknown): o is Record<string, unknown> =>
  o !== null && typeof o === "object" && !Array.isArray(o);
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
function string(v: unknown, limit = 80): string {
  if (typeof v !== "string" || v.length === 0 || v.length > limit) throw new Error("INVALID_PAPER_ACTIVITY_TEXT");
  return v;
}
function timestamp(v: unknown, optional = false): string | null {
  if (v === null && optional) return null;
  const s = string(v, 50);
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/i.test(s) || !Number.isFinite(Date.parse(s)))
    throw new Error("INVALID_PAPER_ACTIVITY_TIME");
  return s;
}
function amount(v: unknown, allowNegative = false, nullable = false): number | null {
  if (v === null && nullable) return null;
  if (typeof v !== "number" && !(typeof v === "string" && v.trim())) throw new Error("INVALID_PAPER_ACTIVITY_NUMBER");
  const n = Number(v);
  if (!Number.isFinite(n) || Math.abs(n) > 1e12 || (!allowNegative && n < 0))
    throw new Error("INVALID_PAPER_ACTIVITY_NUMBER");
  return n;
}
const requireObject = (v: unknown): Record<string, unknown> => {
  if (!object(v)) throw new Error("INVALID_PAPER_ACTIVITY_ROW");
  return v;
};
function rows(raw: unknown): Record<string, unknown>[] {
  if (!Array.isArray(raw) || raw.length > 100) throw new Error("INVALID_PAPER_ACTIVITY_ROWS");
  return raw.map(requireObject);
}
export function parsePaperServerActivity(raw: unknown, expectedPortfolioId: string): PaperServerActivity {
  const o = requireObject(raw);
  if (!uuid.test(expectedPortfolioId) || o["portfolio_id"] !== expectedPortfolioId)
    throw new Error("PAPER_ACTIVITY_OWNER_SCOPE_MISMATCH");
  const intents: PaperServerIntent[] = rows(o["intents"]).map(v => ({
    intent_id: string(v["intent_id"], 36),
    symbol: string(v["symbol"], 40),
    side: string(v["side"], 24),
    mode: string(v["mode"], 50),
    gate_decision: string(v["gate_decision"], 40),
    execution_state: v["execution_state"] === null ? null : string(v["execution_state"], 40),
    requested_notional_usd: amount(v["requested_notional_usd"])!,
    approved_notional_usd: amount(v["approved_notional_usd"])!,
    created_at: timestamp(v["created_at"])!,
    source_admission_event_ts: timestamp(v["source_admission_event_ts"], true),
  }));
  const fills: PaperServerFill[] = rows(o["fills"]).map(v => ({
    fill_id: string(v["fill_id"], 36), intent_id: string(v["intent_id"], 36),
    symbol: string(v["symbol"], 40), side: string(v["side"], 24),
    venue: string(v["venue"], 60), filled_at: timestamp(v["filled_at"])!,
    fill_price: amount(v["fill_price"])!, filled_quantity: amount(v["filled_quantity"])!,
    filled_notional_usd: amount(v["filled_notional_usd"])!,
    modeled_execution_cost_bps: amount(v["modeled_execution_cost_bps"])!,
    realized_pnl_delta_usd: amount(v["realized_pnl_delta_usd"], true, true),
    modeled_transaction_cost_usd: amount(v["modeled_transaction_cost_usd"], false, true),
  }));
  const positions: PaperServerPosition[] = rows(o["positions"]).map(v => ({
    paper_position_id: string(v["paper_position_id"], 36),
    symbol: string(v["symbol"], 40), side: string(v["side"], 24),
    size_base: amount(v["size_base"])!, notional_usd: amount(v["notional_usd"])!,
    entry_price: amount(v["entry_price"])!,
    mark_price: amount(v["mark_price"], false, true),
    unrealized_pnl_usd: amount(v["unrealized_pnl_usd"], true)!,
    leverage: amount(v["leverage"])!, updated_at: timestamp(v["updated_at"])!,
  }));
  return { portfolio_id: expectedPortfolioId, read_at: timestamp(o["read_at"])!, intents, fills, positions };
}
