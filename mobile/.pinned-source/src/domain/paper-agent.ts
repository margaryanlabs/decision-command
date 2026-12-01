/**
 * VETO Paper Agent — deterministic, opt-in, BROWSER-ONLY simulation.
 * Pure decision math; it never calls an order API or server RPC.
 * Zero-filled/cached/demo observations cannot confer authority: the caller
 * must enforce paperQuoteTrusted on the original selected-asset quote.
 */
export type PaperAgentStrategy = "MOMENTUM" | "MEAN_REVERSION" | "BREAKOUT";
export type PaperAgentTick = { at: number; price: number };
export type PaperAgentVerdict = {
  action: "BUY" | "CLOSE" | "WAIT";
  reason: string;
  strength: number;
  reference: number | null;
};

export const PAPER_AGENT_COOLDOWN_MS = 90_000;
export const PAPER_AGENT_STOP_LOSS = 0.0075;
export const PAPER_AGENT_TAKE_PROFIT = 0.0125;
const wait = (reason: string, reference: number | null = null): PaperAgentVerdict =>
  ({ action: "WAIT", reason, strength: 0, reference });
const avg = (xs: readonly number[]): number => xs.reduce((v, n) => v + n, 0) / xs.length;

/** Numbers here are a transparent research protocol, not optimized alpha. */
export function evaluatePaperAgent(input: {
  strategy: PaperAgentStrategy;
  ticks: readonly PaperAgentTick[];
  holding: boolean;
  entryPrice: number | null;
  lastFillAt: number | null;
  now: number;
}): PaperAgentVerdict {
  const { strategy, ticks, holding, entryPrice, lastFillAt, now } = input;
  if (!["MOMENTUM", "MEAN_REVERSION", "BREAKOUT"].includes(strategy)) return wait("UNKNOWN_PROTOCOL");
  if (!Number.isFinite(now) || now <= 0 || ticks.length < 12) return wait("WARMING_UP_12_OBSERVATIONS");
  const window = ticks.slice(-24);
  if (window.some((t, i) => !Number.isFinite(t.price) || t.price <= 0 ||
      !Number.isFinite(t.at) || t.at > now + 1000 ||
      (i > 0 && t.at <= window[i - 1]!.at))) return wait("INVALID_OBSERVATION_SEQUENCE");
  const last = window.at(-1)!;
  if (now - last.at > 15_000) return wait("STALE_MARKET_DATA");
  if (lastFillAt !== null && now - lastFillAt < PAPER_AGENT_COOLDOWN_MS) return wait("TRADE_COOLDOWN");
  const prices = window.map(t => t.price);
  const fast = avg(prices.slice(-4));
  const slow = avg(prices.slice(-12));
  const prev = prices.at(-2)!;
  const latest = last.price;
  const divergence = (fast - slow) / slow;

  if (holding) {
    if (!entryPrice || !Number.isFinite(entryPrice) || entryPrice <= 0) return wait("POSITION_BASIS_UNAVAILABLE");
    const pnl = latest / entryPrice - 1;
    if (pnl <= -PAPER_AGENT_STOP_LOSS)
      return { action: "CLOSE", reason: "VIRTUAL_STOP_LOSS", strength: 100, reference: entryPrice };
    if (pnl >= PAPER_AGENT_TAKE_PROFIT)
      return { action: "CLOSE", reason: "VIRTUAL_TAKE_PROFIT", strength: 100, reference: entryPrice };
    if (strategy === "MOMENTUM" && divergence < -0.00018)
      return { action: "CLOSE", reason: "MOMENTUM_REVERSAL", strength: Math.min(100, Math.abs(divergence) * 120_000), reference: slow };
    if (strategy === "MEAN_REVERSION" && latest >= slow * 1.0003)
      return { action: "CLOSE", reason: "REVERSION_TO_MEAN", strength: 75, reference: slow };
    if (strategy === "BREAKOUT" && latest < fast * 0.9998)
      return { action: "CLOSE", reason: "BREAKOUT_INVALIDATED", strength: 75, reference: fast };
    return wait("HOLDING_POSITION", slow);
  }

  if (strategy === "MOMENTUM" && divergence > 0.00016 && latest > prev && fast > slow)
    return { action: "BUY", reason: "MOMENTUM_4_12_CONFIRMATION", strength: Math.min(100, divergence * 100_000), reference: slow };
  if (strategy === "MEAN_REVERSION" && latest < slow * 0.99915 && latest > prev)
    return { action: "BUY", reason: "MEAN_REVERSION_BOUNCE", strength: Math.min(100, (slow - latest) / slow * 45_000), reference: slow };
  if (strategy === "BREAKOUT" && latest > Math.max(...prices.slice(-12, -1)) * 1.00014)
    return { action: "BUY", reason: "NEW_OBSERVED_BREAKOUT", strength: 75, reference: Math.max(...prices.slice(-12, -1)) };
  return wait("NO_CONFIRMED_EDGE", slow);
}
