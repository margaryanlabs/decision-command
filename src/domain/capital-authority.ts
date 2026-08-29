export type CapitalAuthority = "OBSERVED" | "PAPER_SERVER" | "PAPER_LOCAL" | "NONE";

export type CapitalAuthorityInput = {
  observedAccountCount: number;
  hasServerPaper: boolean;
  hasLocalPaper: boolean;
};

export function resolveCapitalAuthority(input: CapitalAuthorityInput): CapitalAuthority {
  if (input.observedAccountCount > 0) return "OBSERVED";
  if (input.hasServerPaper) return "PAPER_SERVER";
  if (input.hasLocalPaper) return "PAPER_LOCAL";
  return "NONE";
}

export function satisfiesObservedEquityGate(authority: CapitalAuthority): boolean {
  return authority === "OBSERVED";
}

export function eligibleForOfficialProofCapitalEvidence(authority: CapitalAuthority): boolean {
  return authority === "OBSERVED";
}

export function isSimulatedCapital(authority: CapitalAuthority): boolean {
  return authority === "PAPER_SERVER" || authority === "PAPER_LOCAL";
}

export function capitalAuthorityReason(authority: CapitalAuthority): string {
  switch (authority) {
    case "OBSERVED": return "READ_ONLY_VENUE_CAPITAL_OBSERVED";
    case "PAPER_SERVER": return "SERVER_PAPER_CAPITAL_SIMULATED";
    case "PAPER_LOCAL": return "LOCAL_PAPER_CAPITAL_SIMULATED";
    default: return "NO_CAPITAL_OBSERVED";
  }
}
