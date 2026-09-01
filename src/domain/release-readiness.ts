export type ReadinessState = "PASS" | "WAIT" | "BLOCKED";

export type ReleaseReadinessCheck = {
  id: string;
  label: string;
  state: ReadinessState;
  detail: string;
  requiredAction?: string | undefined;
};

export type ReleaseReadinessInput = {
  releaseIdentityEmbedded: boolean;
  supabaseEnvConfigured: boolean;
  readModelsLive: boolean;
  workerLive: boolean;
  marketSafetyFresh: boolean;
  tradeAdmissionFresh: boolean;
  capitalAuthority: "OBSERVED" | "PAPER_SERVER" | "PAPER_LOCAL" | "NONE";
  botControlLive: boolean;
  derivativesPolicyLive: boolean;
  liveExecutionDisabled: boolean;
};

export function buildReleaseReadiness(input: ReleaseReadinessInput): ReleaseReadinessCheck[] {
  return [
    {
      id: "release_identity",
      label: "Release identity",
      state: input.releaseIdentityEmbedded ? "PASS" : "WAIT",
      detail: input.releaseIdentityEmbedded ? "Release + Git SHA embedded in frontend" : "Build cannot yet identify its exact release/SHA",
      requiredAction: input.releaseIdentityEmbedded ? undefined : "Populate VITE_VETO_RELEASE and VITE_GIT_SHA during deploy.",
    },
    {
      id: "supabase_env",
      label: "Supabase frontend env",
      state: input.supabaseEnvConfigured ? "PASS" : "BLOCKED",
      detail: input.supabaseEnvConfigured ? "Publishable browser contract configured" : "Private workspace/read models cannot be trusted",
      requiredAction: input.supabaseEnvConfigured ? undefined : "Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.",
    },
    {
      id: "read_models",
      label: "Database read models",
      state: input.readModelsLive ? "PASS" : "BLOCKED",
      detail: input.readModelsLive ? "Supabase REST read models reachable" : "Runtime read model is unavailable",
      requiredAction: input.readModelsLive ? undefined : "Restore Supabase database/storage and apply pending migrations.",
    },
    {
      id: "worker",
      label: "Intelligence worker",
      state: input.workerLive ? "PASS" : "BLOCKED",
      detail: input.workerLive ? "Fresh primary worker heartbeat observed" : "No trusted live worker heartbeat",
      requiredAction: input.workerLive ? undefined : "Deploy/start Railway worker and verify /healthz plus fresh heartbeat.",
    },
    {
      id: "market_safety",
      label: "Market Safety",
      state: input.marketSafetyFresh ? "PASS" : "BLOCKED",
      detail: input.marketSafetyFresh ? "Fresh fail-closed Safety snapshot available" : "Safety evidence is unavailable or stale",
      requiredAction: input.marketSafetyFresh ? undefined : "Wait for a fresh Market Safety snapshot after worker recovery.",
    },
    {
      id: "trade_admission",
      label: "Trade Admission",
      state: input.tradeAdmissionFresh ? "PASS" : "BLOCKED",
      detail: input.tradeAdmissionFresh ? "Fresh non-expired admission evidence available" : "No fresh trusted admission artifact",
      requiredAction: input.tradeAdmissionFresh ? undefined : "Restore Admission pipeline and wait for a fresh non-expired artifact.",
    },
    {
      id: "capital",
      label: "Capital authority",
      state: input.capitalAuthority === "NONE" ? "WAIT" : input.capitalAuthority === "PAPER_LOCAL" ? "WAIT" : "PASS",
      detail: input.capitalAuthority === "OBSERVED"
        ? "Observed read-only venue capital"
        : input.capitalAuthority === "PAPER_SERVER"
          ? "Server Paper Portfolio available for PAPER validation"
          : input.capitalAuthority === "PAPER_LOCAL"
            ? "Local Paper fallback only; suitable for UX, not production persistence"
            : "No observed or paper capital configured",
      requiredAction: input.capitalAuthority === "NONE"
        ? "Connect a read-only account or create Paper Portfolio."
        : input.capitalAuthority === "PAPER_LOCAL"
          ? "Restore Supabase and migrate the sandbox to server Paper Portfolio."
          : undefined,
    },
    {
      id: "bot_control",
      label: "Server bot control",
      state: input.botControlLive ? "PASS" : "BLOCKED",
      detail: input.botControlLive ? "Server-authoritative mode/risk profile/kill switch observed" : "Browser cannot observe server bot authority",
      requiredAction: input.botControlLive ? undefined : "Apply control-plane migrations and publish worker control state.",
    },
    {
      id: "derivatives_policy",
      label: "Futures / leverage policy",
      state: input.derivativesPolicyLive ? "PASS" : "BLOCKED",
      detail: input.derivativesPolicyLive ? "Server leverage/margin/funding policy observed" : "Derivatives policy is not server-observed",
      requiredAction: input.derivativesPolicyLive ? undefined : "Apply V169 derivatives migration and publish server policy.",
    },
    {
      id: "live_lock",
      label: "Live execution safety lock",
      state: input.liveExecutionDisabled ? "PASS" : "BLOCKED",
      detail: input.liveExecutionDisabled ? "Unrestricted live execution remains disabled" : "Live execution is enabled before release preflight is complete",
      requiredAction: input.liveExecutionDisabled ? undefined : "Disable live execution and re-run PAPER/SHADOW validation.",
    },
  ];
}

export function summarizeReleaseReadiness(checks: ReleaseReadinessCheck[]) {
  const pass = checks.filter((c) => c.state === "PASS").length;
  const wait = checks.filter((c) => c.state === "WAIT").length;
  const blocked = checks.filter((c) => c.state === "BLOCKED").length;
  const ready = blocked === 0 && wait === 0;
  return { pass, wait, blocked, total: checks.length, ready };
}
