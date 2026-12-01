import type { MarketSnapshot } from "@/domain/trading";

export type MarketRegime = {
  score: number;
  label: "RISK-ON" | "NEUTRAL" | "RISK-OFF";
  breadth: number;
  fundingPressure: number;
  volatility: number;
  momentum: number;
  liquidity: number;
  note: string;
};

const clamp = (value: number, min = 0, max = 100) => Math.max(min, Math.min(max, value));

export function deriveMarketRegime(markets: MarketSnapshot[]): MarketRegime {
  if (!markets.length) {
    return { score: 50, label: "NEUTRAL", breadth: 50, fundingPressure: 50, volatility: 50, momentum: 50, liquidity: 50, note: "Waiting for market context" };
  }

  const avg = (selector: (market: MarketSnapshot) => number) => markets.reduce((sum, market) => sum + selector(market), 0) / markets.length;
  const breadth = clamp((markets.filter((market) => market.change24h > 0).length / markets.length) * 100);
  const momentum = clamp(avg((market) => market.momentumScore));
  const liquidity = clamp(avg((market) => market.liquidityScore));
  const volatility = clamp(avg((market) => market.volatilityScore));
  const averageFunding = avg((market) => Math.abs(market.fundingRate));
  const fundingPressure = clamp(averageFunding * 180_000);

  const score = Math.round(clamp(
    breadth * 0.25 +
      momentum * 0.3 +
      liquidity * 0.17 +
      (100 - volatility) * 0.13 +
      (100 - fundingPressure) * 0.15,
  ));

  const label: MarketRegime["label"] = score >= 62 ? "RISK-ON" : score <= 42 ? "RISK-OFF" : "NEUTRAL";
  const note =
    fundingPressure > 70
      ? "Leverage crowding is elevated"
      : volatility > 72
        ? "Volatility expansion requires smaller sizing"
        : breadth > 65 && momentum > 65
          ? "Broad participation and constructive momentum"
          : "Mixed cross-market conditions";

  return { score, label, breadth: Math.round(breadth), fundingPressure: Math.round(fundingPressure), volatility: Math.round(volatility), momentum: Math.round(momentum), liquidity: Math.round(liquidity), note };
}
