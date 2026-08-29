import { createFileRoute, Outlet } from "@tanstack/react-router";
import { AppShell } from "@/components/shell/app-shell";
import { WorkspaceRuntimeBanner } from "@/components/system/workspace-runtime-banner";

export const Route = createFileRoute("/_shell")({
  component: ShellLayout,
});

function ShellLayout() {
  return (
    <AppShell>
      <div className="space-y-4">
        <WorkspaceRuntimeBanner />
        <Outlet />
      </div>
    </AppShell>
  );
}