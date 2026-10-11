import { useRouterState } from "@tanstack/react-router";
import { DependencyStatusCallout } from "@/components/system/dependency-status-callout";
import { useRuntimeHealth } from "@/data/intelligence/use-runtime-health";

export function WorkspaceRuntimeBanner() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const runtime = useRuntimeHealth();
  if (pathname === "/runtime" || runtime.reasonCode === "RUNTIME_HEALTHY") return null;
  const publicRoute = pathname === "/markets" || pathname.startsWith("/asset/");
  return <DependencyStatusCallout
    reasonCode={runtime.reasonCode}
    label="VETO RUNTIME"
    detailsTo={publicRoute ? "/system-status" : "/runtime"}
  />;
}
