import type { UnifiedAccountSnapshot, UnifiedPosition } from "@/domain/unified-account";
import { simulateVenueOutages } from "@/domain/cross-venue-risk";

export type PortfolioStressScenario = {
  id: "broad-selloff" | "btc-gap" | "venue-outage" | "liquidity-shock";
  label: string;
  assumption: string;
  available: boolean;
  estimatedPnlUsd: number | null;
  equityAfterUsd: number | null;
  equityImpactPct: number | null;
  capitalAtRiskUsd: number | null;
  severity: "LOW" | "ELEVATED" | "HIGH" | "CRITICAL" | "UNKNOWN";
};

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

function positionPnl(position: UnifiedPosition, shockPct: number) {
  const direction = position.side === "LONG" ? 1 : -1;
  return Math.abs(position.notionalUsd) * (shockPct / 100) * direction;
}

function severityFromImpact(impactPct: number): PortfolioStressScenario["severity"] {
  const loss = Math.max(0, -impactPct);
  if (loss >= 20) return "CRITICAL";
  if (loss >= 10) return "HIGH";
  if (loss >= 4) return "ELEVATED";
  return "LOW";
}

function priceScenario(
  id: "broad-selloff" | "btc-gap",
  label: string,
  assumption: string,
  accounts: UnifiedAccountSnapshot[],
  shockFor: (symbol: string) => number,
): PortfolioStressScenario {
  const equity = sum(accounts.map((account) => account.equityUsd));
  if (!accounts.length || equity <= 0) {
    return {
      id,
      label,
      assumption,
      available: false,
      estimatedPnlUsd: null,
      equityAfterUsd: null,
      equityImpactPct: null,
      capitalAtRiskUsd: null,
      severity: "UNKNOWN",
    };
  }
  const estimatedPnlUsd = sum(
    accounts
      .flatMap((account) => account.positions)
      .map((position) => positionPnl(position, shockFor(position.symbol.toUpperCase()))),
  );
  const equityAfterUsd = Math.max(0, equity + estimatedPnlUsd);
  const equityImpactPct = (estimatedPnlUsd / equity) * 100;
  return {
    id,
    label,
    assumption,
    available: true,
    estimatedPnlUsd,
    equityAfterUsd,
    equityImpactPct,
    capitalAtRiskUsd: Math.max(0, -estimatedPnlUsd),
    severity: severityFromImpact(equityImpactPct),
  };
}

export function buildPortfolioStressScenarios(
  accounts: UnifiedAccountSnapshot[],
): PortfolioStressScenario[] {
  const equity = sum(accounts.map((account) => account.equityUsd));
  const gross = sum(
    accounts
      .flatMap((account) => account.positions)
      .map((position) => Math.abs(position.notionalUsd)),
  );
  const worstOutage = simulateVenueOutages(accounts)[0];
  const hasPortfolio = accounts.length > 0 && equity > 0;
  const outageSeverity: PortfolioStressScenario["severity"] = !worstOutage
    ? "UNKNOWN"
    : worstOutage.trappedExposurePct >= 60
      ? "CRITICAL"
      : worstOutage.trappedExposurePct >= 35
        ? "HIGH"
        : worstOutage.trappedExposurePct >= 15
          ? "ELEVATED"
          : "LOW";
  const estimatedSlippageUsd = gross * 0.0025;
  const liquidityImpactPct = equity > 0 ? (-estimatedSlippageUsd / equity) * 100 : null;

  return [
    priceScenario(
      "broad-selloff",
      "Broad deleveraging",
      "BTC −5% · ETH −7% · high-beta assets −9%",
      accounts,
      (symbol) => {
        if (symbol === "BTC") return -5;
        if (symbol === "ETH") return -7;
        if (["SOL", "HYPE", "AAVE", "DOGE"].includes(symbol)) return -9;
        return -6;
      },
    ),
    priceScenario(
      "btc-gap",
      "BTC gap stress",
      "BTC −8% · correlated assets −10% to −12%",
      accounts,
      (symbol) => {
        if (symbol === "BTC") return -8;
        if (symbol === "ETH") return -10;
        return -12;
      },
    ),
    {
      id: "venue-outage",
      label: "Primary venue outage",
      assumption: worstOutage
        ? `${worstOutage.venue} becomes unavailable`
        : "Largest venue becomes unavailable",
      available: hasPortfolio && Boolean(worstOutage),
      estimatedPnlUsd: null,
      equityAfterUsd: hasPortfolio ? equity : null,
      equityImpactPct: null,
      capitalAtRiskUsd: worstOutage?.trappedExposureUsd ?? null,
      severity: outageSeverity,
    },
    {
      id: "liquidity-shock",
      label: "Liquidity shock",
      assumption: "Estimated 25 bps exit cost across gross exposure",
      available: hasPortfolio && gross > 0,
      estimatedPnlUsd: hasPortfolio ? -estimatedSlippageUsd : null,
      equityAfterUsd: hasPortfolio ? Math.max(0, equity - estimatedSlippageUsd) : null,
      equityImpactPct: liquidityImpactPct,
      capitalAtRiskUsd: hasPortfolio ? estimatedSlippageUsd : null,
      severity: liquidityImpactPct == null ? "UNKNOWN" : severityFromImpact(liquidityImpactPct),
    },
  ];
}
