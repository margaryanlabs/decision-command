/**
 * Narrow billing readout helper for accounting and test assertions ONLY.
 * The actual HELIX Private UI and live engine now use the SAME authoritative
 * server-side checkHelixPrivateAccess(ownerId) decision via /api/helix-access.
 * That check also recognizes an explicitly permitted exact-owner pilot.
 * Never use this snapshot to override, weaken or replace server access.
 */
import { readVerifiedChartsBillingSnapshot } from "./veto-charts-billing-readout.ts";

export type VerifiedHelixDisplayAccess = "HELIX_MEMBER" | "OTHER_PLAN" | "UNVERIFIED";

export function verifiedHelixDisplayAccess(input: unknown, nowMs = Date.now()): VerifiedHelixDisplayAccess {
  if (!Number.isFinite(nowMs) || nowMs <= 0) return "UNVERIFIED";
  const data = readVerifiedChartsBillingSnapshot(input);
  if (!data) return "UNVERIFIED";

  const membership = data.membership;
  if (
    data.active &&
    data.tier === "PRO" &&
    membership?.tier === "HELIX" &&
    membership.cycle === "monthly" &&
    (membership.status === "active" || membership.status === "cancel_at_period_end") &&
    membership.cancelAtPeriodEnd === (membership.status === "cancel_at_period_end") &&
    Date.parse(membership.activeFrom) <= nowMs &&
    Date.parse(membership.activeUntil) > nowMs
  ) return "HELIX_MEMBER";

  // A valid server response describing a non-HELIX or expired term never
  // unlocks private HELIX controls; other account plans remain separate.
  return "OTHER_PLAN";
}
