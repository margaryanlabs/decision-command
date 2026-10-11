import { Link } from "@tanstack/react-router";
import { AlertTriangle, ArrowUpRight, CheckCircle2, Info } from "lucide-react";
import { Tag } from "@/components/shared/primitives";
import { dependencyDiagnostic } from "@/domain/dependency-diagnostics";
import { useI18n } from "@/lib/i18n";
import { continuityModeEnabled } from "@/lib/continuity-mode";

export function DependencyStatusCallout({
  reasonCode,
  label = "INTELLIGENCE DEPENDENCY",
  publicFeedLive,
  detailsTo = "/runtime",
}: {
  reasonCode: string;
  label?: string;
  publicFeedLive?: boolean;
  detailsTo?: "/runtime" | "/system-status";
}) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  if (
    reasonCode.endsWith("_FRESH") ||
    reasonCode === "RUNTIME_HEALTHY" ||
    reasonCode.endsWith("_LIVE")
  )
    return null;
  const item = dependencyDiagnostic(reasonCode);
  const tone = continuityModeEnabled
    ? ("info" as const)
    : item.severity === "BLOCKED"
      ? ("neg" as const)
      : item.severity === "WARN"
        ? ("warn" as const)
        : ("info" as const);
  const Icon = continuityModeEnabled
    ? CheckCircle2
    : item.severity === "BLOCKED"
      ? AlertTriangle
      : item.severity === "WARN"
        ? Info
        : CheckCircle2;
  const statusLabel = continuityModeEnabled
    ? ru
      ? "Проверенный контекст"
      : "Verified context"
    : item.severity === "BLOCKED"
      ? ru
        ? "Защитный режим"
        : "Protected"
      : item.severity === "WARN"
        ? ru
          ? "Требует внимания"
          : "Needs attention"
        : ru
          ? "Подключение"
          : "Connecting";
  const title = continuityModeEnabled
    ? ru
      ? "Continuity layer активен"
      : "Continuity layer active"
    : item.severity === "BLOCKED"
      ? ru
        ? "VETO защищает этот рабочий процесс"
        : "VETO is protecting this workflow"
      : item.severity === "WARN"
        ? ru
          ? "VETO ждёт подтверждённые данные"
          : "VETO is waiting for verified data"
        : ru
          ? "VETO подключает подтверждённые источники"
          : "VETO is connecting verified sources";
  const explanation = continuityModeEnabled
    ? ru
      ? "Live dependency исключена до повторной верификации. Пользовательский экран продолжает показывать ближайший подтверждённый VETO-контекст без синтетических значений."
      : "The live dependency is excluded until re-verified. The workspace continues with the nearest verified VETO context and no synthetic values."
    : item.severity === "BLOCKED"
      ? ru
        ? "Один из обязательных источников или сервисов сейчас не подтверждён как актуальный. Зависимые действия остаются ограниченными, пока проверка не восстановится."
        : "A required source or service is not currently verified as fresh. Dependent actions stay constrained until verification recovers."
      : item.severity === "WARN"
        ? ru
          ? "Система продолжает наблюдение, но пока не повышает доверие к этому слою данных."
          : "The system is still observing this dependency and is not increasing trust until it is verified."
        : ru
          ? "Первое подтверждённое наблюдение ещё загружается."
          : "The first verified observation is still loading.";
  const action = continuityModeEnabled
    ? ru
      ? "При необходимости откройте System Status; decision/execution authority остаётся fail-closed."
      : "Open System Status if needed; decision/execution authority remains fail-closed."
    : item.severity === "BLOCKED"
      ? ru
        ? "Откройте состояние системы для точной диагностики и дождитесь восстановления подтверждённых данных."
        : "Open System Status for exact diagnostics and wait for verified data to recover."
      : item.severity === "WARN"
        ? ru
          ? "Продолжайте наблюдение или откройте состояние системы."
          : "Keep monitoring or open System Status."
        : ru
          ? "Дождитесь завершения проверки источников."
          : "Wait for source verification to complete.";

  return (
    <div
      className={`dependency-status-callout rounded-2xl border p-4 ${continuityModeEnabled ? "border-info/20 bg-info/[.025]" : item.severity === "BLOCKED" ? "border-neg/25 bg-neg/[.035]" : "border-warn/20 bg-warn/[.025]"}`}
    >
      <div className="dependency-status-callout__row flex items-start gap-3">
        <span className="dependency-status-callout__icon grid size-9 shrink-0 place-items-center rounded-xl border border-white/[.07] bg-black/20">
          <Icon
            className={`size-4 ${continuityModeEnabled ? "text-info" : item.severity === "BLOCKED" ? "text-neg" : "text-warn"}`}
          />
        </span>
        <div className="dependency-status-callout__content min-w-0 flex-1">
          <div className="dependency-status-callout__meta flex flex-wrap items-center gap-2">
            <span className="label-xs">{label}</span>
            <Tag tone={tone}>{statusLabel}</Tag>
            {publicFeedLive === true && (
              <Tag tone="pos">{ru ? "Публичный рынок работает" : "Public market live"}</Tag>
            )}
            {publicFeedLive === false && (
              <Tag tone="warn">
                {ru ? "Публичный рынок обновляется" : "Public market refreshing"}
              </Tag>
            )}
          </div>
          <div className="dependency-status-callout__title mt-2 text-sm font-semibold">{title}</div>
          <p className="dependency-status-callout__explanation mt-1 text-xs leading-5 text-muted-foreground">
            {explanation}
          </p>
          <div className="dependency-status-callout__action mt-3 rounded-xl border border-white/[.06] bg-black/20 p-3 text-[11px] leading-5 text-muted-foreground">
            <span className="font-semibold text-foreground">
              {ru ? "Что делать: " : "Next step: "}
            </span>
            {action}
          </div>
          <Link
            to={detailsTo}
            className="dependency-status-callout__link mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
          >
            {ru ? "Открыть состояние системы" : "Open System Status"}
            <ArrowUpRight className="size-3" />
          </Link>
        </div>
      </div>
    </div>
  );
}
