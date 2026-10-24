import { tradeRiskPreview, type TradePreviewInput } from "./veto-trade-risk-preview.ts";

/**
 * VETO ONE is a client-only risk explanation, NOT a trade-admission service.
 * Reuses the production VETO deterministic risk engine without shadow math.
 */
export function evaluateVetoOneCheck(input: TradePreviewInput) {
  const preview = tradeRiskPreview(input);
  if (!preview) return null;
  const needsLimit = preview.inputs.accountEquityUsd === null || preview.inputs.maxAccountRiskPct === null;
  const needsCosts = preview.inputs.estimatedRoundTripCostPct === null;
  const blocked = preview.assessment === "REVIEW_RISK_LIMIT_OR_MARGIN";
  return {
    preview,
    status: blocked ? "RISK_WARNING" as const : "REVIEW_ONLY" as const,
    headline: blocked ? "Проверь лимиты риска" : "Требуется проверка перед сделкой",
    notes: [
      ...(blocked ? ["Заявленный лимит риска или доступная маржа требуют пересмотра."] : []),
      ...(needsLimit ? ["Для оценки относительно капитала укажи депозит и личный риск-лимит."] : []),
      ...(needsCosts ? ["Расходы на вход и выход не указаны: фактический риск может быть выше."] : []),
      "Расчёт основан только на введённых значениях, без рыночных котировок или проверки биржи.",
    ],
  };
}

export type VetoOneCheck = NonNullable<ReturnType<typeof evaluateVetoOneCheck>>;

const percent = (n: number | null) =>
  n === null ? "не рассчитан" : `${n.toFixed(2)}%`;

export function buildVetoOneShareText(check: VetoOneCheck) {
  const p = check.preview;
  // Intentionally omit position size, account equity, referral identity and inputs.
  // Never call a user-supplied scenario "verified" or "approved".
  return [
    "VETO ONE / ПРОВЕРКА РИСКА",
    check.status === "RISK_WARNING" ? "⚠️ Проверь риск-лимит" : "Проверка риска: требуется анализ",
    `Риск до стопа: ${percent(p.stopDistancePct)}`,
    `Риск капитала с учётом введённых расходов: ${percent(p.accountRiskIncludingCostsPct)}`,
    `Потенциальный R:R: ${p.riskRewardRatio === null ? "не рассчитан" : p.riskRewardRatio.toFixed(2)}`,
    "Модельный расчёт по данным пользователя. Не торговый сигнал и не допуск к сделке.",
  ].join("\n");
}

export function makeVetoOneShareUrl(appUrl: string, text: string) {
  // Accept only absolute HTTPS public URLs (or localhost HTTP during local development).
  const parsed = new URL(appUrl);
  const development = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  if (parsed.protocol !== "https:" && !(development && parsed.protocol === "http:")) {
    throw new Error("INVALID_APP_URL");
  }
  // Public receipt links may contain ONLY the exact UUID; remove all other
  // user-supplied or potentially sensitive URL parameters before sharing.
  const receipt = parsed.pathname === "/telegram" ? parsed.searchParams.get("receipt") : null;
  parsed.username = "";
  parsed.password = "";
  parsed.search = "";
  parsed.hash = "";
  if (receipt && /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(receipt)) {
    parsed.searchParams.set("receipt", receipt.toLowerCase());
  }
  return `https://t.me/share/url?url=${encodeURIComponent(parsed.toString())}&text=${encodeURIComponent(text)}`;
}
