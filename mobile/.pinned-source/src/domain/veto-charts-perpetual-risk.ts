export const PERPETUAL_VENUES = ["binance", "bybit", "okx", "hyperliquid"] as const;
export const PERPETUAL_BASES = ["BTC", "ETH", "SOL"] as const;
export type PerpetualVenue = typeof PERPETUAL_VENUES[number];
export type PerpetualBase = typeof PERPETUAL_BASES[number];

export type PerpetualMarket = {
  venue: PerpetualVenue;
  base: PerpetualBase;
  instrument: string;
  settlement: "USDT" | "USDC";
  quoteCurrency: "USDT";
  quantityUnit: "BASE" | "CONTRACTS";
  basePerUnit: string;
  quantityStep: string;
  minimumQuantity: string;
  maximumQuantity: string | null;
  minimumNotional: string | null;
  priceTick: string | null;
  sizeDecimals: number | null;
  maximumLeverage: string | null;
  feeGroup?: string;
  leverageStep: string | null;
  markPrice: string;
  fundingRate: string;
  fundingReferencePrice?: string;
  nextFundingAt?: number;
  fundingIntervalMinutes?: number;
  fundingObservedAt: number;
  observedAt: number;
};

export type PerpetualPlan = {
  side: "LONG" | "SHORT";
  availableMargin: string;
  lossBudget: string;
  stopPrice: string;
  leverage: string;
  takerFeeBps: string;
  exitSlippageBps: string;
  fundingSettlements: number;
};

export const PERPETUAL_DECIMAL_SCALE = 1_000_000_000_000_000_000n;
const SCALE = PERPETUAL_DECIMAL_SCALE;
const BPS = 10_000n;
const DECIMAL = /^-?(?:0|[1-9][0-9]{0,13})(?:\.[0-9]{1,18})?$/;
export function parsePerpetualDecimal(value: unknown): bigint | null {
  if (typeof value !== "string" || !DECIMAL.test(value)) return null;
  const [whole = "", fraction = ""] = value.replace(/^-/, "").split(".");
  return (value.startsWith("-") ? -1n : 1n) * BigInt(whole + fraction.padEnd(18, "0"));
}

export function formatPerpetualDecimal(value: bigint) {
  const absolute = value < 0n ? -value : value;
  const fraction = String(absolute % SCALE).padStart(18, "0").replace(/0+$/, "");
  return (value < 0n ? "-" : "") + String(absolute / SCALE) + (fraction ? "." + fraction : "");
}
const abs = (value: bigint) => value < 0n ? -value : value;
const min = (a: bigint, b: bigint) => a < b ? a : b;
const ceil = (numerator: bigint, denominator: bigint) => (numerator + denominator - 1n) / denominator;

function validPrice(price: bigint, market: PerpetualMarket) {
  if (market.venue !== "hyperliquid") {
    const tick = parsePerpetualDecimal(market.priceTick);
    return tick !== null && tick > 0n && price % tick === 0n;
  }
  if (market.sizeDecimals === null || !Number.isInteger(market.sizeDecimals) ||
      market.sizeDecimals < 0 || market.sizeDecimals > 6) return false;
  if (price % SCALE === 0n) return true;
  const formatted = formatPerpetualDecimal(price);
  const fraction = formatted.split(".")[1] ?? "";
  const significant = formatted.replace(".", "").replace(/^0+/, "");
  return fraction.length <= 6 - market.sizeDecimals && significant.length <= 5;
}

export const PERPETUAL_MARKET_MAX_AGE_MS = 15_000;
export const PERPETUAL_FUNDING_MAX_AGE_MS = 120_000;

/** Indicative isolated-margin sizing. Never a quote, liquidation model or trading authority. */
export function previewPerpetualPlan(plan: PerpetualPlan, market: PerpetualMarket, now: number) {
  const reject = (code: string) => ({ ok: false, code, tradingAuthorized: false } as const);
  if (!Number.isSafeInteger(now) || !Number.isSafeInteger(market.observedAt) ||
      !Number.isSafeInteger(market.fundingObservedAt) || market.observedAt > now ||
      market.fundingObservedAt > now || now - market.observedAt > PERPETUAL_MARKET_MAX_AGE_MS ||
      now - market.fundingObservedAt > PERPETUAL_FUNDING_MAX_AGE_MS)
    return reject("STALE_MARKET");
  const margin = parsePerpetualDecimal(plan.availableMargin);
  const budget = parsePerpetualDecimal(plan.lossBudget);
  const stop = parsePerpetualDecimal(plan.stopPrice);
  const leverage = parsePerpetualDecimal(plan.leverage);
  const fees = parsePerpetualDecimal(plan.takerFeeBps);
  const slippage = parsePerpetualDecimal(plan.exitSlippageBps);
  if (margin === null || margin <= 0n || budget === null || budget <= 0n || budget > margin ||
      stop === null || stop <= 0n || leverage === null || leverage < SCALE || leverage > 1000n * SCALE ||
      leverage % SCALE !== 0n || fees === null || fees < 0n || fees > 100n * SCALE ||
      slippage === null || slippage < 0n || slippage > 1000n * SCALE ||
      !Number.isInteger(plan.fundingSettlements) || plan.fundingSettlements < 0 || plan.fundingSettlements > 168 ||
      (plan.side !== "LONG" && plan.side !== "SHORT")) return reject("INVALID_PLAN");
  const mark = parsePerpetualDecimal(market.markPrice);
  const rate = parsePerpetualDecimal(market.fundingRate);
  const fundingReference = parsePerpetualDecimal(market.fundingReferencePrice ?? market.markPrice);
  const basePerUnit = parsePerpetualDecimal(market.basePerUnit);
  const step = parsePerpetualDecimal(market.quantityStep);
  const smallest = parsePerpetualDecimal(market.minimumQuantity);
  const largest = parsePerpetualDecimal(market.maximumQuantity);
  const minNotional = parsePerpetualDecimal(market.minimumNotional);
  const maxLeverage = parsePerpetualDecimal(market.maximumLeverage);
  const leverageStep = parsePerpetualDecimal(market.leverageStep);
  if (mark === null || mark <= 0n || rate === null || abs(rate) > SCALE / 10n ||
      fundingReference === null || fundingReference <= 0n ||
      basePerUnit === null || basePerUnit <= 0n || step === null || step <= 0n ||
      smallest === null || smallest <= 0n || (market.maximumQuantity !== null && (largest === null || largest < smallest)) ||
      (market.minimumNotional !== null && (minNotional === null || minNotional <= 0n)) ||
      (market.maximumLeverage !== null && (maxLeverage === null || maxLeverage < SCALE)) ||
      (market.leverageStep !== null && (leverageStep === null || leverageStep <= 0n)))
    return reject("INCOMPLETE_MARKET_RULES");
  if ((maxLeverage !== null && leverage > maxLeverage) ||
      (leverageStep !== null && (leverage - SCALE) % leverageStep !== 0n))
    return reject("VENUE_LEVERAGE_LIMIT");
  const long = plan.side === "LONG";
  if ((long ? stop >= mark : stop <= mark) || !validPrice(stop, market))
    return reject("INVALID_STOP");
  const exit = long
    ? stop - ceil(stop * slippage, SCALE * BPS)
    : stop + ceil(stop * slippage, SCALE * BPS);
  const directionLoss = abs(mark - exit);
  const feePerBase = ceil((mark + exit) * fees, SCALE * BPS);
  // Use absolute current funding as a cost assumption even when its current sign pays this side.
  const stressedMark = mark > exit ? mark : exit;
  const fundingPrice = fundingReference > stressedMark ? fundingReference : stressedMark;
  const fundingPerBase = ceil(fundingPrice * abs(rate) *
    BigInt(plan.fundingSettlements), SCALE);
  const lossPerBase = directionLoss + feePerBase + fundingPerBase;
  const initialMarginPerBase = ceil(mark * SCALE, leverage);
  if (lossPerBase >= initialMarginPerBase) return reject("STOP_BEYOND_ISOLATED_MARGIN");
  const marginPerBase = initialMarginPerBase + feePerBase + fundingPerBase;
  const byMargin = margin * SCALE * SCALE / (marginPerBase * basePerUnit);
  const byLoss = budget * SCALE * SCALE / (lossPerBase * basePerUnit);
  let quantity = min(byMargin, byLoss);
  if (largest !== null) quantity = min(quantity, largest);
  quantity = quantity / step * step;
  const multiplier = basePerUnit * quantity;
  const notionalRaw = mark * multiplier;
  if (quantity < smallest || (minNotional !== null && notionalRaw < minNotional * SCALE * SCALE))
    return reject("SIZE_BELOW_VENUE_MINIMUM");
  const amount = (perBase: bigint) => formatPerpetualDecimal(ceil(multiplier * perBase, SCALE * SCALE));
  return {
    ok: true, tradingAuthorized: false, positionMode: "ONE_WAY", marginMode: "ISOLATED",
    settlement: market.settlement, quantityUnit: market.quantityUnit, quantity: formatPerpetualDecimal(quantity),
    baseQuantity: formatPerpetualDecimal(ceil(multiplier, SCALE)), notional: amount(mark),
    markPrice: market.markPrice, initialMargin: amount(initialMarginPerBase),
    estimatedTradingFees: amount(feePerBase), estimatedFundingReserve: amount(fundingPerBase),
    estimatedStopLoss: amount(lossPerBase), leverage: plan.leverage, fundingRate: market.fundingRate,
    publicMaximumLeverage: market.maximumLeverage,
  } as const;
}
