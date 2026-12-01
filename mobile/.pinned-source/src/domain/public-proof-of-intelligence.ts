/**
 * Evidence-only public view. Source: two existing anon-readable RLS reports.
 * Not a backtest engine, brokerage PnL, independent trade sample or
 * investment recommendation. Archive when reports become old.
 */
export const PROOF_HORIZONS = ["5m", "15m", "30m", "1h", "4h", "24h", "ALL"] as const;
export type ProofHorizon = (typeof PROOF_HORIZONS)[number];
export type ProofStatus = "CURRENT" | "ARCHIVE" | "UNAVAILABLE";
export type BaselineKind = "veto" | "long" | "short" | "wait";
export type BaselineBar = { id: BaselineKind; value: number };
export type PublicBaselineCohort = {
  horizon: ProofHorizon;
  sampleCount: number;
  rows: BaselineBar[];
  method: string;
};
export type PublicQualityProof = {
  status: ProofStatus;
  asOf: string | null;
  modelVersion: string | null;
  methodology: string | null;
  sampleStatus: string;
  closedLoopCount: number | null;
  verifiedScore: number | null;
  weaknesses: string[];
  horizons: PublicBaselineCohort[];
};
export type PublicEdgeProof = {
  status: ProofStatus;
  verdict: "PROVEN" | "WATCH" | "DISQUALIFIED" | "UNKNOWN";
  asOf: string | null;
  modelVersion: string | null;
  horizon: string | null;
  sampleCount: number | null;
  expectancy: number | null;
  profitFactor: number | null;
};
export type RawQualityRow = {
  scope_key?: unknown;
  computed_at?: unknown;
  model_version?: unknown;
  sample_status?: unknown;
  n_closed_loop?: unknown;
  overall_score?: unknown;
  methodology_version?: unknown;
  weaknesses?: unknown;
  baseline_comparison?: unknown;
};
export type RawEdgeRow = {
  model_version?: unknown;
  generated_at?: unknown;
  horizon?: unknown;
  sample_size?: unknown;
  verdict?: unknown;
  expectancy_bps?: unknown;
  profit_factor?: unknown;
};
const LIMIT_MS = 3 * 24 * 60 * 60 * 1000;
const isObj = (x: unknown): x is Record<string, unknown> => x != null && typeof x === "object" && !Array.isArray(x);
const finite = (v: unknown): number | null => {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string" || !/^-?\d+(?:\.\d+)?$/.test(v)) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const nonNegativeInt = (v: unknown): number | null => {
  const n = finite(v);
  return n !== null && Number.isSafeInteger(n) && n >= 0 ? n : null;
};
const string = (v: unknown): string | null => typeof v === "string" && v.length > 0 ? v : null;
function reportTime(value: unknown, now: number): { status: ProofStatus; date: string | null } {
  if (typeof value !== "string") return { status: "UNAVAILABLE", date: null };
  const ms = Date.parse(value);
  if (!Number.isFinite(ms) || ms > now + 60_000 || ms < Date.parse("2020-01-01T00:00:00Z")) return { status: "UNAVAILABLE", date: null };
  return { status: now - ms <= LIMIT_MS ? "CURRENT" : "ARCHIVE", date: new Date(ms).toISOString() };
}
const absentQuality = (): PublicQualityProof => ({
  status: "UNAVAILABLE", asOf: null, modelVersion: null,
  methodology: null, sampleStatus: "UNAVAILABLE", closedLoopCount: null,
  verifiedScore: null, weaknesses: [], horizons: [],
});
export function parsePublicQualityProof(raw: unknown, now = Date.now()): PublicQualityProof {
  if (!isObj(raw) || raw["scope_key"] !== "GLOBAL") return absentQuality();
  const { status, date } = reportTime(raw["computed_at"], now);
  if (status === "UNAVAILABLE") return absentQuality();
  const sampleStatus = string(raw["sample_status"]) ?? "UNAVAILABLE";
  const comparison = raw["baseline_comparison"];
  const horizons: PublicBaselineCohort[] = [];
  // Explicit audited report scope is essential. Other scopes must never be
  // silently reinterpreted as independent or executable returns.
  if (isObj(comparison) && comparison["scope"] === "latest_10000_canonical_market_outcomes" &&
      typeof comparison["semantics"] === "string" &&
      comparison["semantics"].includes("Overlapping decision observations") &&
      isObj(comparison["by_horizon"])) {
    const by = comparison["by_horizon"];
    for (const horizon of PROOF_HORIZONS) {
      const h = by[horizon];
      if (!isObj(h)) continue;
      const sampleCount = nonNegativeInt(h["n"]);
      const rowValues: [BaselineKind, number | null][] = [
        ["veto", finite(h["veto_selected_net_bps"])],
        ["long", finite(h["always_long_net_bps"])],
        ["short", finite(h["always_short_net_bps"])],
        ["wait", finite(h["always_wait_net_bps"])],
      ];
      if (sampleCount === null || sampleCount < 100 || rowValues.some(([, v]) => v === null)) continue;
      horizons.push({
        horizon, sampleCount,
        rows: rowValues.map(([id,value]) => ({id, value: value as number})),
        method: "Overlapping observed decisions · directional net bps · not executable portfolio PnL",
      });
    }
  }
  // "INSUFFICIENT" must never be coerced into an attractive aggregate score.
  const verifiedScore = sampleStatus === "SUFFICIENT" ? finite(raw["overall_score"]) : null;
  return {
    status, asOf: date,
    modelVersion: string(raw["model_version"]),
    methodology: string(raw["methodology_version"]),
    sampleStatus,
    closedLoopCount: nonNegativeInt(raw["n_closed_loop"]),
    verifiedScore,
    weaknesses: Array.isArray(raw["weaknesses"])
      ? raw["weaknesses"].filter((x): x is string => typeof x === "string").slice(0, 10)
      : [],
    horizons,
  };
}
const absentEdge = (): PublicEdgeProof => ({
  status: "UNAVAILABLE", verdict: "UNKNOWN", asOf: null, modelVersion: null,
  horizon: null, sampleCount: null, expectancy: null, profitFactor: null,
});
export function parsePublicEdgeProof(raw: unknown, now = Date.now()): PublicEdgeProof {
  if (!isObj(raw)) return absentEdge();
  const {status,date} = reportTime(raw["generated_at"], now);
  if (status === "UNAVAILABLE") return absentEdge();
  const reportedVerdict = raw["verdict"];
  const verdict = reportedVerdict === "PROVEN" || reportedVerdict === "WATCH" || reportedVerdict === "DISQUALIFIED"
    ? reportedVerdict : "UNKNOWN";
  return {
    status, verdict, asOf: date, modelVersion: string(raw["model_version"]),
    horizon: string(raw["horizon"]), sampleCount: nonNegativeInt(raw["sample_size"]),
    expectancy: finite(raw["expectancy_bps"]), profitFactor: finite(raw["profit_factor"]),
  };
}
export type PublicDecisionTrace = {
  slug: string;
  symbol: string;
  at: string;
  decision: "WAIT" | "VETO" | "ENTER_LONG" | "ENTER_SHORT";
  eventKind: string;
  explanation: string;
  modelVersion: string | null;
};
export function parsePublicDecisionTrace(raw: unknown): PublicDecisionTrace | null {
  if (!isObj(raw)) return null;
  const slug = raw["proof_slug"],symbol = raw["symbol"],at = raw["observed_at"],decision = raw["decision"];
  if (typeof slug !== "string" || !/^[a-z0-9-]{5,120}$/.test(slug)) return null;
  if (typeof symbol !== "string" || !/^[A-Z0-9]{2,12}$/.test(symbol)) return null;
  if (typeof at !== "string" || !Number.isFinite(Date.parse(at))) return null;
  if (decision !== "WAIT" && decision !== "VETO" && decision !== "ENTER_LONG" && decision !== "ENTER_SHORT") return null;
  const eventKind = string(raw["event_kind"]) ?? "OBSERVED";
  const explanation = string(raw["summary_code"]) ?? "NO_DESCRIPTION";
  return {slug,symbol,at:new Date(Date.parse(at)).toISOString(),decision,eventKind,explanation,modelVersion:string(raw["model_version"])};
}
export function baselineChartSegments(rows: readonly BaselineBar[]) {
  const max = Math.max(0.1, ...rows.map(x=>Math.abs(x.value)));
  return rows.map(({id,value}) => ({id, value,
    width: (Math.abs(value) / max) * 49,
    left: value < 0 ? 50 - (Math.abs(value) / max) * 49 : 50,
  }));
}
