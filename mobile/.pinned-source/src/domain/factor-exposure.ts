import type { UnifiedPosition } from "@/domain/unified-account";

export type FactorExposure = {
  id: "CRYPTO_BETA" | "LIQUIDITY_BETA" | "HIGH_BETA_ALT" | "VENUE_ACCESS";
  label: string;
  signedExposureUsd: number;
  grossContributionUsd: number;
  shareOfPortfolioGrossPct: number;
  direction: "LONG" | "SHORT" | "FLAT" | "NON_DIRECTIONAL";
  drivers: string[];
};

export type FactorExposureMap = {
  version: "policy-proxy-v0.1";
  method: "STATIC_POLICY_LOADINGS";
  confidence: "LIMITED";
  portfolioGrossUsd: number;
  factors: FactorExposure[];
  disclosure: string;
};

const normalizedSymbol = (value: string) =>
  value
    .toUpperCase()
    .replace(/[-_/](USD|USDT|USDC|PERP)$/g, "")
    .replace(/(USD|USDT|USDC)$/g, "");

const betaLoading = (symbol: string) => {
  if (symbol === "BTC") return 1;
  if (symbol === "ETH") return 1.08;
  if (["SOL", "HYPE", "AVAX", "SUI", "APT"].includes(symbol)) return 1.35;
  return 1.2;
};

const liquidityLoading = (symbol: string) => {
  if (symbol === "BTC") return 0.72;
  if (symbol === "ETH") return 0.92;
  return 1.2;
};

const altLoading = (symbol: string) => {
  if (symbol === "BTC") return 0;
  if (symbol === "ETH") return 0.35;
  return 1;
};

const direction = (signed: number, gross: number): FactorExposure["direction"] => {
  if (!gross || Math.abs(signed) / gross < 0.05) return "FLAT";
  return signed > 0 ? "LONG" : "SHORT";
};

export function buildFactorExposureMap(positions: UnifiedPosition[]): FactorExposureMap {
  const portfolioGrossUsd = positions.reduce(
    (sum, position) => sum + Math.abs(position.notionalUsd),
    0,
  );
  const build = (
    id: Extract<FactorExposure["id"], "CRYPTO_BETA" | "LIQUIDITY_BETA" | "HIGH_BETA_ALT">,
    label: string,
    loading: (symbol: string) => number,
  ): FactorExposure => {
    const rows = positions.map((position) => {
      const symbol = normalizedSymbol(position.symbol);
      const weight = loading(symbol);
      const gross = Math.abs(position.notionalUsd) * weight;
      const signed = (position.side === "LONG" ? 1 : -1) * gross;
      return { symbol, gross, signed };
    });
    const grossContributionUsd = rows.reduce((sum, row) => sum + row.gross, 0);
    const signedExposureUsd = rows.reduce((sum, row) => sum + row.signed, 0);
    return {
      id,
      label,
      signedExposureUsd,
      grossContributionUsd,
      shareOfPortfolioGrossPct:
        portfolioGrossUsd > 0 ? (grossContributionUsd / portfolioGrossUsd) * 100 : 0,
      direction: direction(signedExposureUsd, grossContributionUsd),
      drivers: [...new Set(rows.sort((a, b) => b.gross - a.gross).map((row) => row.symbol))].slice(
        0,
        4,
      ),
    };
  };

  const venueGross = new Map<string, number>();
  for (const position of positions) {
    venueGross.set(
      position.venue,
      (venueGross.get(position.venue) ?? 0) + Math.abs(position.notionalUsd),
    );
  }
  const dominantVenue = [...venueGross.entries()].sort((a, b) => b[1] - a[1])[0];
  const venueExposure = dominantVenue?.[1] ?? 0;

  return {
    version: "policy-proxy-v0.1",
    method: "STATIC_POLICY_LOADINGS",
    confidence: "LIMITED",
    portfolioGrossUsd,
    factors: [
      build("CRYPTO_BETA", "Crypto market beta", betaLoading),
      build("LIQUIDITY_BETA", "USD liquidity beta", liquidityLoading),
      build("HIGH_BETA_ALT", "High-beta alt exposure", altLoading),
      {
        id: "VENUE_ACCESS",
        label: "Venue access concentration",
        signedExposureUsd: venueExposure,
        grossContributionUsd: venueExposure,
        shareOfPortfolioGrossPct:
          portfolioGrossUsd > 0 ? (venueExposure / portfolioGrossUsd) * 100 : 0,
        direction: "NON_DIRECTIONAL",
        drivers: dominantVenue ? [dominantVenue[0]] : [],
      },
    ],
    disclosure:
      "Static policy loadings expose duplicated risk hypotheses. They are not fitted betas, causal estimates or forecasts; licensed normalized history is required before statistical factor claims.",
  };
}
