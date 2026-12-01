export type DependencyDiagnostic = {
  severity: "INFO" | "WARN" | "BLOCKED";
  title: string;
  explanation: string;
  action: string;
};

const exact: Record<string, DependencyDiagnostic> = {
  SUPABASE_ENV_MISSING: {
    severity: "BLOCKED",
    title: "Supabase browser environment is missing",
    explanation: "This build cannot read private VETO read models or authenticate the workspace without the publishable Supabase URL and key.",
    action: "Configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, then redeploy the frontend.",
  },
  WORKER_HEARTBEAT_MISSING: {
    severity: "BLOCKED",
    title: "Intelligence worker has not published a heartbeat",
    explanation: "The database endpoint may be reachable, but no primary VETO intelligence worker is observed.",
    action: "Start the Railway intelligence worker and verify /healthz before trusting Safety or Admission.",
  },
  WORKER_HEARTBEAT_STALE: {
    severity: "BLOCKED",
    title: "Intelligence worker heartbeat is stale",
    explanation: "Stored read-model rows may still exist, but VETO refuses to treat them as current intelligence.",
    action: "Recover the worker and wait for a fresh heartbeat plus new Market Safety and Admission snapshots.",
  },
  RUNTIME_READ_MODEL_UNREACHABLE: {
    severity: "BLOCKED",
    title: "Runtime read model is unreachable",
    explanation: "The frontend has Supabase configuration but cannot read the runtime health surface.",
    action: "Check Supabase database health, REST availability, migrations and project storage before restarting the worker.",
  },
  MARKET_SAFETY_NOT_PUBLISHED: {
    severity: "BLOCKED",
    title: "Market Safety has not been published",
    explanation: "Public market prices can still be live while VETO's intelligence worker has not produced a Safety snapshot.",
    action: "Restore the intelligence worker and confirm fresh Market Safety output before enabling PAPER authority.",
  },
  TRADE_ADMISSION_NOT_PUBLISHED: {
    severity: "BLOCKED",
    title: "Trade Admission has not been published",
    explanation: "Market data alone is not an admission decision. No fresh admission artifact is available for execution gating.",
    action: "Restore the admission pipeline and wait for a fresh, non-expired admission snapshot.",
  },
  BOT_CONTROL_NOT_PUBLISHED: {
    severity: "BLOCKED",
    title: "Server bot control is not published",
    explanation: "Browser controls cannot substitute for the server-authoritative mode, risk profile and kill-switch state.",
    action: "Apply the bot-control migration and start the worker so the server control state is published.",
  },
  DERIVATIVES_POLICY_NOT_PUBLISHED: {
    severity: "BLOCKED",
    title: "Derivatives policy is not published",
    explanation: "Leverage, margin and futures limits are unavailable from the server authority plane.",
    action: "Apply the derivatives-policy migration and publish server policy before relying on futures sizing.",
  },
};

export function dependencyDiagnostic(reasonCode: string): DependencyDiagnostic {
  if (exact[reasonCode]) return exact[reasonCode];
  if (reasonCode.endsWith("_STALE")) return {
    severity: "BLOCKED",
    title: "Intelligence evidence is stale",
    explanation: "A prior observation exists, but it is outside the allowed freshness window and is not trusted for execution.",
    action: "Restore fresh worker output and wait for the affected read model to republish.",
  };
  if (reasonCode.includes("UNREACHABLE") || reasonCode.includes("DEGRADED")) return {
    severity: "BLOCKED",
    title: "An intelligence dependency is unavailable",
    explanation: "VETO cannot prove the dependency is healthy, so downstream execution gates remain fail-closed.",
    action: "Open System Status, identify the failing dependency, and restore it before relying on this surface.",
  };
  if (reasonCode.includes("CONNECTING")) return {
    severity: "INFO",
    title: "Connecting to VETO intelligence",
    explanation: "The dependency has not completed its first observation yet.",
    action: "Keep System Status open until the dependency becomes LIVE or exposes a concrete failure reason.",
  };
  return {
    severity: "WARN",
    title: "VETO is waiting for a trusted dependency",
    explanation: reasonCode,
    action: "Open System Status for the exact release, worker and read-model state.",
  };
}
