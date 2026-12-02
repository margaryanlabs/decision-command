import type { BehaviorProfile, DecisionDraft } from "@/domain/trading";

export type RuleMode = "WARN" | "CONFIRM" | "BLOCK";
export type RiskRuleKey = "maxDailyDrawdown" | "maxPositionRisk" | "maxLeverage" | "maxPortfolioHeat" | "maxTradesPerDay" | "minRiskReward";
export type RiskRule = { key: RiskRuleKey; enabled: boolean; mode: RuleMode; value: number };
export type RuleViolation = { key: RiskRuleKey; mode: RuleMode; title: string; detail: string };

export const DEFAULT_RISK_RULES: RiskRule[] = [
  { key: "maxDailyDrawdown", enabled: true, mode: "BLOCK", value: 4 },
  { key: "maxPositionRisk", enabled: true, mode: "CONFIRM", value: 1.25 },
  { key: "maxLeverage", enabled: true, mode: "CONFIRM", value: 5 },
  { key: "maxPortfolioHeat", enabled: true, mode: "WARN", value: 5 },
  { key: "maxTradesPerDay", enabled: true, mode: "WARN", value: 8 },
  { key: "minRiskReward", enabled: true, mode: "WARN", value: 1.5 },
];

const KEY = "veto:risk-rules:v1";
export function loadRiskRules(): RiskRule[] {
  if (typeof window === "undefined") return DEFAULT_RISK_RULES;
  try { const parsed = JSON.parse(localStorage.getItem(KEY) || "null"); return Array.isArray(parsed) ? parsed : DEFAULT_RISK_RULES; } catch { return DEFAULT_RISK_RULES; }
}
export function saveRiskRules(rules: RiskRule[]) { if (typeof window !== "undefined") localStorage.setItem(KEY, JSON.stringify(rules)); }

export function evaluateRiskRules(input: {
  decision: DecisionDraft;
  behavior: BehaviorProfile;
  riskPct: number;
  riskReward: number;
  projectedHeatPct?: number;
  behaviorAvailable?: boolean;
  equityAvailable?: boolean;
}, rules: RiskRule[]) {
  const v: RuleViolation[] = [];
  const add = (key: RiskRuleKey, triggered: boolean, title: string, detail: string) => { const r = rules.find((x) => x.key === key); if (r?.enabled && triggered) v.push({ key, mode: r.mode, title, detail }); };
  const get = (key: RiskRuleKey) => rules.find((r) => r.key === key)?.value ?? 0;
  const equityAvailable = input.equityAvailable ?? input.decision.portfolioEquity > 1;
  if (input.behaviorAvailable !== false) {
    add("maxDailyDrawdown", input.behavior.dailyDrawdownPct >= get("maxDailyDrawdown"), "Daily loss boundary", `${input.behavior.dailyDrawdownPct.toFixed(2)}% drawdown vs ${get("maxDailyDrawdown")}% rule.`);
    add("maxTradesPerDay", input.behavior.tradesToday >= get("maxTradesPerDay"), "Session trade limit", `${input.behavior.tradesToday} trades today vs ${get("maxTradesPerDay")} rule.`);
  }
  if (equityAvailable && Number.isFinite(input.riskPct)) {
    add("maxPositionRisk", input.riskPct > get("maxPositionRisk"), "Position risk too high", `${input.riskPct.toFixed(2)}% equity at stop vs ${get("maxPositionRisk")}% rule.`);
  }
  add("maxLeverage", input.decision.leverage > get("maxLeverage"), "Leverage boundary", `${input.decision.leverage.toFixed(1)}x vs ${get("maxLeverage")}x rule.`);
  if (equityAvailable && Number.isFinite(input.projectedHeatPct)) {
    add("maxPortfolioHeat", (input.projectedHeatPct ?? 0) > get("maxPortfolioHeat"), "Portfolio heat boundary", `${(input.projectedHeatPct ?? 0).toFixed(2)}% projected heat vs ${get("maxPortfolioHeat")}% rule.`);
  }
  add("minRiskReward", input.riskReward < get("minRiskReward"), "Asymmetry below minimum", `1:${input.riskReward.toFixed(2)} vs required 1:${get("minRiskReward").toFixed(2)}.`);
  return v;
}
