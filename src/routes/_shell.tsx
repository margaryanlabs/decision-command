import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { LockKeyhole, LogIn } from "lucide-react";
import { AppShell } from "@/components/shell/app-shell";
import { WorkspaceRuntimeBanner } from "@/components/system/workspace-runtime-banner";
import { useVetoSession } from "@/data/auth/use-veto-session";
import { useI18n } from "@/lib/i18n";
import { ActiveAssetProvider } from "@/lib/active-asset-context";

export const Route = createFileRoute("/_shell")({
  component: ShellLayout,
});

function isPublicShellRoute(pathname: string) {
  // Alpha Factory is a local, read-only experiment: safe to explore as a guest.
  // All portfolio, bots, account, execution and model-governance routes stay private.
  return pathname === "/markets" || pathname.startsWith("/asset/") || pathname === "/alpha-factory";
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
    return (
      <div className="grid min-h-[62vh] place-items-center">
        <section className="w-full max-w-xl rounded-[1.7rem] border border-white/[.08] bg-[#08090b] p-6 text-center sm:p-8">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl border border-primary/20 bg-primary/[.055] text-primary">
            <LockKeyhole className="size-5" />
          </span>
          <div className="veto-kicker mt-5">VETO / PRIVATE WORKSPACE</div>
          <h1 className="mt-3 text-3xl font-semibold tracking-[-.04em]">
            {ru ? "Этот раздел привязан к вашему аккаунту." : "This workspace belongs to your account."}
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-muted-foreground">
            {ru
              ? "Markets и публичный intelligence доступны без регистрации. Войдите, чтобы открыть Decision Command, Portfolio, VETO Agent, Research, Decision Memory, Outcomes и персональные risk controls."
              : "Markets and public intelligence stay available without an account. Sign in to open Decision Command, Portfolio, VETO Agent, Research, Decision Memory, Outcomes and private risk controls."}
          </p>
          <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
            <Link
              to="/auth"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground"
            >
              <LogIn className="size-4" />
              {ru ? "Войти / создать аккаунт" : "Sign in / create account"}
            </Link>
            <Link
              to="/markets"
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/[.10] px-5 text-sm font-semibold transition hover:bg-white/[.04]"
            >
              {ru ? "Открыть Markets" : "Open Markets"}
            </Link>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <WorkspaceRuntimeBanner />
      <Outlet />
    </div>
  );
}

function ShellLayout() {
  return (
    <ActiveAssetProvider>
      <AppShell>
        <PrivateWorkspaceBoundary />
      </AppShell>
    </ActiveAssetProvider>
  );
}
