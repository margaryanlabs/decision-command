import { useRouterState } from "@tanstack/react-router";
import { DependencyStatusCallout } from "@/components/system/dependency-status-callout";
import { useRuntimeHealth } from "@/data/intelligence/use-runtime-health";
import { useI18n } from "@/lib/i18n";

function lastMarketUtc(value: string | null | undefined): string | null {
  if (!value) return null;
  const observed = Date.parse(value);
  if (!Number.isFinite(observed)) return null;
  return new Date(observed).toISOString().replace(".000Z", " UTC").replace("Z", " UTC");
}

export function WorkspaceRuntimeBanner() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const runtime = useRuntimeHealth();
  const { locale } = useI18n();
  if (pathname === "/runtime" || runtime.reasonCode === "RUNTIME_HEALTHY") return null;
  const publicRoute = pathname === "/markets" || pathname.startsWith("/asset/");
  const observedUtc = runtime.transport === "LIVE" && runtime.effective === "DEGRADED"
    ? lastMarketUtc(runtime.current?.last_market_event_at)
    : null;

  return (
    <div className="space-y-2">
      <DependencyStatusCallout
        reasonCode={runtime.reasonCode}
        label="VETO RUNTIME"
        detailsTo={publicRoute ? "/system-status" : "/runtime"}
      />
      {observedUtc && (
        <div className="rounded-xl border border-warn/25 bg-warn/[.035] px-4 py-3 text-xs leading-5 text-muted-foreground" role="status">
          <strong className="font-semibold text-foreground">
            {locale === "ru" ? "Последнее подтверждённое событие VETO: " : "Last recorded VETO market event: "}
          </strong>
          <time dateTime={runtime.current?.last_market_event_at ?? undefined}>{observedUtc}</time>
          <span className="mt-1 block">
            {locale === "ru"
              ? "Сервер отвечает, но это не подтверждает свежесть рыночных решений. История доступна только как история; торговые действия остаются ограничены."
              : "The server is responding, but fresh market decisions are not verified. Historical data is historical only; trading actions remain gated."}
          </span>
        </div>
      )}
    </div>
  );
}
