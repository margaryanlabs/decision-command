/**
 * Isolated EDUCATIONAL risk math for the first-visit sandbox only.
 * Not connected to the real decision firewall, accounts or exchanges.
 * Never returns live-order authority.
 */
export type SandboxFirewallVerdict = "WAIT" | "VETO" | "REVIEW";
export type SandboxRiskCheck = {
  estimatedLossUsd: number;
  verdict: SandboxFirewallVerdict;
  budget: number;
  equity: number;
  stopPct: number;
  frictionPct: number;
};

export function calculateTrainingFirewall(usd: number, verified: boolean): SandboxRiskCheck {
  const budget = 100;
  const equity = 10_000;
  const stopPct = 2;
  const frictionPct = 0.25;
  const valid = Number.isFinite(usd) && usd >= 500 && usd <= 10_000;
  const estimatedLossUsd = valid ? Math.round(usd * ((stopPct + frictionPct) / 100) * 100) / 100 : 0;
  const verdict: SandboxFirewallVerdict = !valid || !verified ? "WAIT" : estimatedLossUsd > budget ? "VETO" : "REVIEW";
  return { estimatedLossUsd, verdict, budget, equity, stopPct, frictionPct };
}
