import { createHash } from "node:crypto";
import { buildVetoOneShareText, evaluateVetoOneCheck } from "./veto-one-miniapp.ts";
import type { TradePreviewInput } from "./veto-trade-risk-preview.ts";

export type VerifiedRiskReceiptRequest = {
  channelId: string;
  title: string;
  scenario: TradePreviewInput;
  requestId: string;
};
export type VerifiedRiskReceiptDraft = Omit<VerifiedRiskReceiptRequest, "scenario"> & {
  riskSummary: string;
  summaryHash: string;
};
export const VETO_ONE_CHANNEL_ID = /^-100[1-9][0-9]{5,13}$/;
export const VETO_ONE_UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const SAFE_TITLE = /^[^<>\u0000-\u001f]+$/u;

/** Only strict typed numeric inputs reach the existing VETO risk engine. */
function parseScenario(value: unknown): TradePreviewInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const permitted = ["side", "entry", "stop", "target", "positionUsd", "accountEquityUsd", "maxAccountRiskPct", "estimatedRoundTripCostPct"];
  if (Object.keys(row).some(key => !permitted.includes(key))) return null;
  const scenario: TradePreviewInput = {
    side: row.side as TradePreviewInput["side"],
    entry: row.entry as number,
    stop: row.stop as number,
    positionUsd: row.positionUsd as number,
  };
  for (const key of ["target", "accountEquityUsd", "maxAccountRiskPct", "estimatedRoundTripCostPct"] as const) {
    if (Object.prototype.hasOwnProperty.call(row,key)) {
      if (typeof row[key] !== "number" || !Number.isFinite(row[key])) return null;
      scenario[key] = row[key];
    }
  }
  if (typeof scenario.entry !== "number" || typeof scenario.stop !== "number" ||
      typeof scenario.positionUsd !== "number") return null;
  return scenario;
}

/**
 * Server regenerates the entire public text from existing VETO risk math.
 * Never trust a client-submitted verdict, risk percentage, or summary.
 * Numeric capital/position parameters are ephemeral and never persisted.
 */
export function parseVetoReceiptDraft(value: unknown): VerifiedRiskReceiptDraft | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (Object.keys(v).some(key => !["channelId", "title", "scenario", "requestId"].includes(key))) return null;
  if (typeof v.channelId !== "string" || !VETO_ONE_CHANNEL_ID.test(v.channelId) ||
      typeof v.title !== "string" || typeof v.requestId !== "string" ||
      !VETO_ONE_UUID.test(v.requestId)) return null;
  const title = v.title.trim();
  if (title.length < 5 || title.length > 100 || !SAFE_TITLE.test(title) ||
      /(?:https?:\/\/|t\.me\/|tg:\/\/)/i.test(title)) return null;
  const scenario = parseScenario(v.scenario);
  if (!scenario) return null;
  const check = evaluateVetoOneCheck(scenario);
  if (!check) return null;
  const riskSummary = buildVetoOneShareText(check);
  if (riskSummary.length > 750 || !riskSummary.startsWith("VETO ONE / ПРОВЕРКА РИСКА\n")) return null;
  return {
    channelId: v.channelId, title, riskSummary,
    requestId: v.requestId.toLowerCase(),
    summaryHash: createHash("sha256").update(riskSummary, "utf8").digest("hex"),
  };
}
export function publicVetoReceiptUrl(base: string, id: string) {
  if (!VETO_ONE_UUID.test(id)) throw new Error("INVALID_RECEIPT_ID");
  const url = new URL(base);
  if (url.protocol !== "https:" && !(url.hostname === "localhost" && url.protocol === "http:"))
    throw new Error("INVALID_RECEIPT_ORIGIN");
  return new URL("/telegram?receipt=" + encodeURIComponent(id), url).toString();
}
