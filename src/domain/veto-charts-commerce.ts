/**
 * VETO Charts consumer commercial catalogue.
 * This file never grants entitlements and never initiates a payment.
 * VETO Intelligence /pricing and $99 My VETO Pro are a separate product.
 */
import {HELIX_MEMBERSHIP_PROPOSAL} from "./veto-helix-catalog.ts";
export type ChartsBillingCycle = "monthly" | "annual";
export type ChartsPlanId = "FREE" | "PLUS" | "PRO" | "RESEARCH" | "HELIX";
export type ChartsLocale = "ru" | "en";
export const CHARTS_BILLING_POLICY_REVISION = "charts-billing-v1";
export const CHARTS_PAYMENT_SUPPORT = "payments@vetointelligence.com";
export type PublishedChartsSeller={
  name:string;country:string;type:"individual"|"company";contact:string;
  address:string|null;registration:string|null;
};

export const CHARTS_COMMERCE = {
  product: "VETO_CHARTS",
  publicOrigin: "https://vetointelligence.com",
  // Production merchant implementation is reviewed, but this source flag
  // NEVER opens acceptance alone. Server-only VETO_CHARTS_PAYMENTS_ENABLED,
  // Charts Auth/Supabase, provider secrets and IPN verification all remain
  // required. The operational Render flag is deliberately OFF until domain,
  // callback and first-payment verification.
  paymentsLive: true,
  foundingEnrollmentLive: false,
  foundingCapacity: 100,
  foundingProMonthlyUsd: 29,
  foundingPriceMonths: 12,
} as const;

export const CHARTS_PLANS: Record<ChartsPlanId, {
  monthlyUsd: number;
  annualUsd: number | null;
  available: boolean;
  features: readonly string[];
}> = {
  FREE: {
    monthlyUsd: 0,
    annualUsd: 0,
    available: true,
    features: ["chart", "public_context", "academy_open", "community_open", "paper_demo"],
  },
  PLUS: {
    monthlyUsd: 19,
    annualUsd: 190,
    available: true,
    features: ["chart", "decision_card", "risk_budget", "journal", "basic_alerts"],
  },
  PRO: {
    monthlyUsd: 49,
    annualUsd: 490,
    available: true,
    features: ["plus", "ai_context", "strategy_lab", "paper_bot", "challenge_engine"],
  },
  RESEARCH: {
    monthlyUsd: 199,
    annualUsd: 1990,
    available: false,
    features: ["pro", "advanced_research", "extended_limits", "api_future"],
  },
  // A real $149 HELIX SKU, but not purchasable until the service, merchant,
  // schema, owner access and delivery gates are independently certified.
  HELIX: {
    monthlyUsd: HELIX_MEMBERSHIP_PROPOSAL.monthlyUsd,
    annualUsd: null,
    available: false,
    features: ["pro", "helix_private", "helix_research_paper", "helix_risk_command"],
  },
} as const;

export function chartsPriceUsd(plan: ChartsPlanId, cycle: ChartsBillingCycle): number | null {
  const item = CHARTS_PLANS[plan];
  return cycle === "annual" ? item.annualUsd : item.monthlyUsd;
}

/**
 * A static catalogue cannot confirm checkout readiness. Runtime availability
 * must come from the Charts-only server /api/vc-billing/availability.
 * The default argument is intentionally OFF for all static/SSR previews.
 */
export function canPurchaseChartsPlan(plan: ChartsPlanId, serverReady = false): boolean {
  return serverReady && CHARTS_PLANS[plan].available && plan !== "FREE";
}

export function canClaimFoundingCharts(): boolean {
  return CHARTS_COMMERCE.foundingEnrollmentLive && CHARTS_COMMERCE.paymentsLive;
}
