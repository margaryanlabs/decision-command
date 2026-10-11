import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router";
import { AppShell } from "@/components/shell/app-shell";
import { WorkspaceRuntimeBanner } from "@/components/system/workspace-runtime-banner";
import { PrivateAccessGateway } from "@/components/system/private-access-gateway";
import { useVetoSession } from "@/data/auth/use-veto-session";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_shell")({
  component: ShellLayout,
});

function isPublicShellRoute(pathname: string) {
  return pathname === "/markets" || pathname.startsWith("/asset/");
}

function PrivateWorkspaceBoundary() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const auth = useVetoSession();
  const { locale } = useI18n();
  const ru = locale === "ru";

  if (isPublicShellRoute(pathname)) {
    return (
      <div className="space-y-4">
        <WorkspaceRuntimeBanner />
        <Outlet />
      </div>
    );
  }

  if (auth.loading) {
    return (
      <div className="grid min-h-[62vh] place-items-center">
        <div className="max-w-md text-center">
          <div className="mx-auto size-9 animate-pulse rounded-2xl border border-primary/20 bg-primary/[.06]" />
          <p className="mt-4 text-xs font-medium uppercase tracking-[.14em] text-muted-foreground">
            {ru ? "Проверяем приватный workspace" : "Checking private workspace"}
          </p>
        </div>
      </div>
    );
  }

  if (!auth.authenticated) {
    return <PrivateAccessGateway pathname={pathname} />;
  }

  return (
    <div className="space-y-4">
      <WorkspaceRuntimeBanner />
      <Outlet />
    </div>
  );
}

function ShellLayout() {
  return <AppShell><PrivateWorkspaceBoundary /></AppShell>;
}
