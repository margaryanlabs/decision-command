import { createFileRoute, Link, Navigate, Outlet, useRouterState } from "@tanstack/react-router";
import { AppShell } from "@/components/shell/app-shell";
import { AlertTriangle, ArrowRight, RotateCw } from "lucide-react";
import { safePrivateDestination } from "@/domain/private-access-routing";
import { WorkspaceRuntimeBanner } from "@/components/system/workspace-runtime-banner";
import { PrivateAccessGateway } from "@/components/system/private-access-gateway";
import { VetoShellSessionProvider, useVetoShellSession } from "@/components/system/veto-shell-session";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_shell")({
  component: ShellLayout,
});

function isPublicShellRoute(pathname: string) {
  return pathname === "/markets" || pathname === "/world-macro" || pathname === "/treasury-rates" || pathname === "/invest" || pathname === "/scalp" || pathname === "/portfolio-scenarios" || pathname === "/portfolio-performance" || pathname === "/portfolio-ledger" || pathname === "/ipo" || pathname.startsWith("/asset/");
}

function PrivateWorkspaceBoundary() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const auth = useVetoShellSession();
  const { locale } = useI18n();
  const ru = locale === "ru";

  // All existing /gods-eye links lead guests straight to the public VETO Eye.
  // Authenticated VETO users retain access to the original private model room.
  // Do this BEFORE session-loading and auth-issue checks so an overloaded Auth
  // server cannot trap visitors behind the private-workspace spinner.
  if (pathname === "/gods-eye" && !auth.authenticated) {
    return <Navigate to="/eye" replace />;
  }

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
            {ru ? "Восстанавливаем защищённую сессию" : "Restoring secure session"}
          </p>
          <p className="mt-3 text-xs leading-6 text-muted-foreground">
            {ru
              ? "Если проверка затянется, появится повторная попытка. Можно сразу перейти ко входу или публичным рынкам."
              : "If restoration takes too long, retry will be available. You can sign in or open public markets now."}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/auth"
              search={{ mode: "signin", next: safePrivateDestination(pathname) }}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/[.18] px-4 text-xs font-semibold text-foreground"
            >
              {ru ? "Перейти ко входу" : "Go to sign in"} <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <Link to="/markets" className="inline-flex min-h-11 items-center justify-center px-3 text-xs text-muted-foreground hover:text-foreground">
              {ru ? "Публичные рынки" : "Public markets"}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (auth.issue) {
    return (
      <section className="mx-auto mt-8 w-full max-w-2xl rounded-[1.5rem] border border-white/[.11] bg-[#0b0e12] p-5 shadow-[0_18px_70px_rgba(0,0,0,.25)] sm:p-8" role="alert">
        <div className="inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.15em] text-primary">
          <AlertTriangle className="size-4" aria-hidden="true" />
          VETO / ACCOUNT CONNECTION
        </div>
        <h1 className="mt-5 text-2xl font-semibold tracking-[-.035em] sm:text-3xl">
          {ru ? "Не удалось подтвердить вход" : "We couldn't confirm your session"}
        </h1>
        <p className="mt-4 max-w-xl text-sm leading-6 text-muted-foreground">
          {auth.issue === "RESTORE_TIMEOUT"
            ? (ru
              ? "Сервис авторизации отвечает слишком долго. Мы остановили бесконечную загрузку: ваш личный кабинет и торговые действия остаются защищены до проверки сессии."
              : "The account service is taking too long. We stopped the endless loading screen. Your private data and trade actions remain protected until the session is verified.")
            : (ru
              ? "Не удалось восстановить авторизацию. Это может быть временный сбой подключения либо завершённая сессия."
              : "We couldn't restore authentication. This may be a temporary connectivity problem or an expired session.")}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={auth.retry}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-xs font-semibold text-primary-foreground"
          >
            <RotateCw className="size-4" aria-hidden="true" />
            {ru ? "Повторить проверку" : "Retry verification"}
          </button>
          <Link
            to="/auth"
            search={{ mode: "signin", next: safePrivateDestination(pathname) }}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/[.14] px-5 text-xs font-semibold text-foreground"
          >
            {ru ? "Войти заново" : "Sign in again"}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
          <Link to="/markets" className="inline-flex min-h-11 items-center px-2 text-xs font-medium text-muted-foreground hover:text-foreground">
            {ru ? "Публичные рынки" : "Public markets"}
          </Link>
        </div>
      </section>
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
  const pathname=useRouterState({select:state=>state.location.pathname});
  // The public Charts /account route uses separate consumer OTP + RLS; never
  // require an institutional VETO Intelligence session for this route.
  if(import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"]==="true"&&
    (pathname==="/account"||pathname==="/account/"))
    return <Outlet/>;
  return <VetoShellSessionProvider><AppShell><PrivateWorkspaceBoundary /></AppShell></VetoShellSessionProvider>;
}
