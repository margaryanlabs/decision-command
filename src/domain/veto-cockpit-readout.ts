import type { SetupState } from "./chart-decision-cockpit.ts";

type Direction = "ABOVE" | "BELOW" | null | undefined;
type Phase = "unavailable" | "replay" | "wait" | "watch" | "confirming" |
  "confirmed" | "invalidated" | "expired";
type Side = "up" | "down" | "flat";

export type CockpitReadout = {
  label: string;
  phase: Phase;
  side: Side;
  /** View-only hypothesis. Never a trade, order or server risk admission. */
  authorizesTrade: false;
};

export function cockpitReadout({
  available, replaying, spot, primaryDirection, trackedDirection,
  evaluationState, hasConditional,
}: {
  available: boolean;
  replaying: boolean;
  spot: boolean;
  primaryDirection?: Direction;
  trackedDirection?: Direction;
  evaluationState?: SetupState | null | undefined;
  hasConditional: boolean;
}): CockpitReadout {
  const neutral = (label: string, phase: Phase): CockpitReadout =>
    ({ label, phase, side: "flat", authorizesTrade: false });
  // Replay, stale bars and incomplete provenance cannot emit a directional readout.
  if (replaying) return neutral("REPLAY", "replay");
  if (!available || evaluationState === "DATA_UNAVAILABLE")
    return neutral("DATA UNAVAILABLE", "unavailable");

  const direction = trackedDirection ?? primaryDirection;
  const side: Side = direction === "ABOVE" ? "up" : direction === "BELOW" ? "down" : "flat";
  if (side === "flat") return neutral(hasConditional ? "WAIT" : "NO TRADE", "wait");
  const action = side === "up" ? (spot ? "BUY" : "LONG") : (spot ? "SELL" : "SHORT");
  const readout = (label: string, phase: Phase): CockpitReadout =>
    ({ label, phase, side, authorizesTrade: false });
  // An invalidated or expired hypothesis must not leave a LONG/SHORT pill lit.
  if (evaluationState === "INVALIDATED") return neutral("INVALIDATED", "invalidated");
  if (evaluationState === "EXPIRED") return neutral("EXPIRED", "expired");
  if (evaluationState === "CONFIRMED" && trackedDirection)
    return readout(action + " SETUP", "confirmed");
  if (evaluationState === "CONFIRMING" && trackedDirection)
    return readout("CONFIRMING " + action, "confirming");
  return readout("WATCH " + action, "watch");
}
