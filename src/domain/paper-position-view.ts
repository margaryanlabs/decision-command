/**
 * VETO Paper / source-backed open-position view.
 * Read-only current server PAPER state. Source of model exit triggers:
 * veto_paper_lab_worker_tick, basis_usd / qty * 0.9925 / 1.0125.
 * These are simulated decision conditions, NOT exchange resting orders
 * and NOT draggable user-selected stops. No execution authority.
 */
export const PAPER_MODEL_STOP_MULTIPLIER = 0.9925;
export const PAPER_MODEL_TARGET_MULTIPLIER = 1.0125;
export const PAPER_POSITION_MARK_FRESH_MS = 180_000;

export type ServerPaperPositionInput = {
  symbol: string;
  status: string;
  qty: number | string | null;
  basis: number | string | null;
  initial: number | string | null;
  equity: number | string | null;
  last_price: number | string | null;
  last_tick: string | null;
  position_side?: "LONG" | "SHORT" | "FLAT";
  stop_trigger?: number|string|null;
  target_trigger?: number|string|null;
};

export type PaperPositionView = {
  symbol: string;
  status: string;
  positionSide: "LONG" | "SHORT";
  quantity: number;
  costBasisUsd: number;
  entryPrice: number;
  stopTrigger: number;
  targetTrigger: number;
  grossStopRiskUsd: number;
  grossTargetUpsideUsd: number;
  rewardToRisk: number;
  stopPct: number;
  targetPct: number;
  customizedLevels: boolean;
  markedPrice: number | null;
  markedValueUsd: number | null;
  grossUnrealizedUsd: number | null;
  grossUnrealizedPct: number | null;
  lastMarkedAt: number | null;
  quoteFresh: boolean;
  totalEquityUsd: number | null;
  totalPnlUsd: number | null;
};

function safeNumber(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "number" && typeof value !== "string") return null;
  const n = Number(value);
  return Number.isFinite(n) && Math.abs(n) < 1e15 ? n : null;
}
function freshStamp(value: string | null, now: number): number | null {
  const at = typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isFinite(at) && at > 0 && at <= now + 5000 &&
    now - at >= -5000 && now - at < PAPER_POSITION_MARK_FRESH_MS ? at : null;
}
export function buildPaperPosition(
  input: ServerPaperPositionInput | null | undefined,
  now: number,
): PaperPositionView | null {
  if (!input || !Number.isFinite(now) || typeof input.symbol !== "string" ||
    !/^[A-Z0-9]{2,15}$/.test(input.symbol)) return null;
  const quantity = safeNumber(input.qty);
  const basis = safeNumber(input.basis);
  if (quantity === null || quantity <= 0 || basis === null || basis <= 0) return null;
  const positionSide = input.position_side === "SHORT" ? "SHORT" : "LONG";
  const isShort = positionSide === "SHORT";
  const entryPrice = basis / quantity;
  if (!Number.isFinite(entryPrice) || entryPrice <= 0 || entryPrice >= 1e12) return null;
  const savedStop=safeNumber(input.stop_trigger);
  const savedTarget=safeNumber(input.target_trigger);
  // Only the owner-verified server can persist both bounded custom triggers.
  // Fail back to canonical model thresholds if inconsistent legacy data appear.
  const custom=savedStop!==null&&savedTarget!==null&&
    (isShort
      ? savedStop>=entryPrice*1.0025&&savedStop<=entryPrice*1.03&&
        savedTarget>=entryPrice*.90&&savedTarget<=entryPrice*.9975
      : savedStop>=entryPrice*.97&&savedStop<=entryPrice*.9975&&
        savedTarget>=entryPrice*1.0025&&savedTarget<=entryPrice*1.10);
  const stopTrigger = custom ? savedStop : entryPrice * (isShort ? 1.0075 : PAPER_MODEL_STOP_MULTIPLIER);
  const targetTrigger = custom ? savedTarget : entryPrice * (isShort ? .9875 : PAPER_MODEL_TARGET_MULTIPLIER);
  const grossStopRiskUsd = quantity * Math.abs(entryPrice - stopTrigger);
  const grossTargetUpsideUsd = quantity * Math.abs(targetTrigger - entryPrice);
  const at = freshStamp(input.last_tick, now);
  const mark = safeNumber(input.last_price);
  const validMark = at !== null && mark !== null && mark > 0 && mark < 1e12;
  const markedPrice = validMark ? mark : null;
  const markedValueUsd = markedPrice !== null ? markedPrice * quantity : null;
  const grossUnrealizedUsd = markedValueUsd !== null ?
    (isShort ? basis - markedValueUsd : markedValueUsd - basis) : null;
  const grossUnrealizedPct = grossUnrealizedUsd !== null ?
    grossUnrealizedUsd / basis * 100 : null;
  const equity = safeNumber(input.equity);
  const initial = safeNumber(input.initial);
  const totalEquityUsd = validMark && equity !== null && equity >= 0 ? equity : null;
  const totalPnlUsd = totalEquityUsd !== null && initial !== null && initial > 0 ?
    totalEquityUsd - initial : null;
  return {
    symbol: input.symbol, status: input.status, positionSide, quantity,
    costBasisUsd: basis, entryPrice, stopTrigger, targetTrigger,
    grossStopRiskUsd, grossTargetUpsideUsd,
    stopPct:Math.abs(1-stopTrigger/entryPrice)*100,
    targetPct:Math.abs(targetTrigger/entryPrice-1)*100,
    customizedLevels:custom,
    rewardToRisk: grossStopRiskUsd > 0 ?
      grossTargetUpsideUsd / grossStopRiskUsd : 0,
    markedPrice, markedValueUsd, grossUnrealizedUsd, grossUnrealizedPct,
    lastMarkedAt: validMark ? at : null, quoteFresh: validMark,
    totalEquityUsd, totalPnlUsd,
  };
}

export type PaperLevel = {
  name: "ENTRY" | "STOP" | "TARGET";
  price: number;
  tone: "neutral" | "risk" | "reward";
};
export function paperPositionLevels(position: PaperPositionView): PaperLevel[] {
  return [
    { name: "TARGET", price: position.targetTrigger, tone: "reward" },
    { name: "ENTRY", price: position.entryPrice, tone: "neutral" },
    { name: "STOP", price: position.stopTrigger, tone: "risk" },
  ];
}

/** Never expand chart range with hypothetical levels or draw levels off screen. */
export function visiblePaperLevels(
  position: PaperPositionView | null,
  bounds: { min: number; max: number } | null,
  currentWindow: boolean,
): PaperLevel[] {
  if (!position || !bounds || !currentWindow ||
    !Number.isFinite(bounds.min) || !Number.isFinite(bounds.max) ||
    bounds.max <= bounds.min) return [];
  return paperPositionLevels(position).filter(l =>
    Number.isFinite(l.price) && l.price >= bounds.min && l.price <= bounds.max
  );
}
