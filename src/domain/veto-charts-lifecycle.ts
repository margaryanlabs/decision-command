import type {ChartsLocale} from "./veto-charts-commerce.ts";

/** Intent definitions only: no outbound email, data writes or charge side effects. */
export type ChartsLifecycleEvent =
  | "signup_verified"
  | "first_chart_opened"
  | "first_decision_saved"
  | "three_forward_paper_trades"
  | "inactive_72h"
  | "renewal_due_7d"
  | "subscription_cancelled";

export type ChartsLifecycleContext = {
  product: "VETO_CHARTS" | "VETO_INTELLIGENCE";
  emailVerified: boolean;
  marketingConsent: boolean;
  activePaidMembership: boolean;
  serverVerifiedForwardClosedTrades?: number;
  inactiveHours?: number;
  lastSentAtMs?: number;
  nowMs: number;
};

export const CHARTS_LIFECYCLE_POLICY: Record<ChartsLifecycleEvent, {
  channel: "in_app" | "email";
  marketing: boolean;
  cooldownHours: number;
}> = {
  signup_verified: {channel:"in_app",marketing:false,cooldownHours:24 * 365},
  first_chart_opened: {channel:"in_app",marketing:false,cooldownHours:24 * 30},
  first_decision_saved: {channel:"in_app",marketing:false,cooldownHours:24 * 30},
  three_forward_paper_trades: {channel:"in_app",marketing:true,cooldownHours:24 * 30},
  inactive_72h: {channel:"email",marketing:true,cooldownHours:24 * 14},
  renewal_due_7d: {channel:"email",marketing:false,cooldownHours:24 * 7},
  subscription_cancelled: {channel:"in_app",marketing:false,cooldownHours:24 * 30},
};

export function lifecycleEligible(event: ChartsLifecycleEvent, context: ChartsLifecycleContext): boolean {
  if (context.product !== "VETO_CHARTS" || !context.emailVerified || !Number.isFinite(context.nowMs)) return false;
  const policy = CHARTS_LIFECYCLE_POLICY[event];
  if (policy.marketing && !context.marketingConsent) return false;
  if (typeof context.lastSentAtMs === "number" && (
    !Number.isFinite(context.lastSentAtMs) ||
    context.nowMs - context.lastSentAtMs < policy.cooldownHours * 3_600_000
  )) return false;
  if (event === "three_forward_paper_trades" &&
      (context.serverVerifiedForwardClosedTrades ?? 0) < 3) return false;
  if (event === "inactive_72h" && (context.inactiveHours ?? 0) < 72) return false;
  if (event === "renewal_due_7d" && !context.activePaidMembership) return false;
  return true;
}

export function founderWelcomeEmail(locale: ChartsLocale) {
  if (locale === "en") return {
    subject: "A personal welcome to VETO",
    body: "Hi,\n\nI'm Arman Margaryan, founder of VETO. Thanks for joining VETO Charts.\n\nWe're building tools to help you understand market evidence, challenge assumptions and manage trading risk — not to promise returns.\n\nWhat matters most to you: market context, testing strategies, learning, or practicing with paper trading?\n\nReply and tell our team what you need.\n\nArman Margaryan\nFounder, VETO",
  };
  return {
    subject: "Лично от основателя VETO",
    body: "Привет!\n\nЯ Арман Маргарян, основатель VETO. Спасибо, что присоединились к VETO Charts.\n\nМы создаём инструменты, которые помогают проверять рыночные данные, оценивать гипотезы и контролировать риск — без обещаний доходности.\n\nЧто для вас сейчас важнее: контекст рынка, проверка стратегий, обучение или Paper Trading?\n\nОтветьте на письмо и расскажите нашей команде.\n\nАрман Маргарян\nОснователь VETO",
  };
}
