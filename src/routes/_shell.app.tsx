import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, Bot, Eye, History, type LucideIcon } from "lucide-react";
import { DecisionEntry } from "@/components/command/decision-entry";
import { InstitutionalCommand } from "@/components/command/institutional-command";
import { DecisionWorkspace } from "@/components/command/decision-experience";
import { LiveIntelligenceShow } from "@/components/command/live-intelligence-show";
import { ContextualAiActions } from "@/components/ai/contextual-ai-actions";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_shell/app")({
  head: () => ({
    meta: [
      { title: "Decision Intelligence — VETO" },
      {
        name: "description",
        content:
          "VETO Decision Command: live intelligence, capital admission, controlled execution, decision memory and measured outcome learning.",
      },
    ],
  }),
  component: CommandDashboard,
});

function LoopLink({
  to,
  icon: Icon,
  stage,
  title,
  detail,
}: {
  to: "/gods-eye" | "/bots" | "/behavior-memory" | "/analytics";
  icon: LucideIcon;
  stage: string;
  title: string;
  detail: string;
}) {
  return (
    <Link
      to={to}
      className="group rounded-xl border border-white/[.07] bg-black/20 p-3.5 transition hover:-translate-y-px hover:border-white/[.13] hover:bg-white/[.025]"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-[8px] font-bold tracking-[.14em] text-muted-foreground">{stage}</span>
        <span className="grid size-8 place-items-center rounded-lg border border-primary/15 bg-primary/[.05] text-primary">
          <Icon className="size-3.5" />
        </span>
      </div>
      <div className="mt-3 text-sm font-semibold">{title}</div>
      <p className="mt-1.5 text-[10px] leading-5 text-muted-foreground">{detail}</p>
    </Link>
  );
}

function CommandDashboard() {
  const { locale } = useI18n();
  const [contextOpen, setContextOpen] = useState(false);
  return (
    <div className="space-y-5">
      <DecisionWorkspace />
      <LiveIntelligenceShow />
      <ContextualAiActions />

      <section className="rounded-2xl border border-white/[.07] bg-white/[.018] p-4 sm:p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <div className="veto-eyebrow">{locale === "ru" ? "ПОЛНЫЙ ЦИКЛ VETO" : "VETO DECISION LOOP"}</div>
            <h2 className="mt-2 text-lg font-semibold tracking-[-.025em] sm:text-xl">
              {locale === "ru" ? "Решение — только центр системы. Остальной цикл всегда рядом." : "The decision is the center of the system, not the whole system."}
            </h2>
          </div>
          <p className="max-w-xl text-[11px] leading-5 text-muted-foreground">
            {locale === "ru"
              ? "Перейдите от живого контекста к execution, затем к памяти решений и фактическим outcomes."
              : "Move from live context to execution, then into decision memory and measured outcomes."}
          </p>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <LoopLink
            to="/gods-eye"
            icon={Eye}
            stage="01 / SEE"
            title={locale === "ru" ? "Глаз Бога" : "God’s Eye"}
            detail={locale === "ru" ? "Live market, event и cross-asset context." : "Live market, event and cross-asset context."}
          />
          <LoopLink
            to="/bots"
            icon={Bot}
            stage="02 / EXECUTE"
            title={locale === "ru" ? "VETO Agent" : "VETO Agent"}
            detail={locale === "ru" ? "Paper authority, gates, route и kill switch." : "Paper authority, gates, route and kill switch."}
          />
          <LoopLink
            to="/behavior-memory"
            icon={History}
            stage="03 / REMEMBER"
            title={locale === "ru" ? "Память решений" : "Decision Memory"}
            detail={locale === "ru" ? "Что система знала до результата и почему решила так." : "What the system knew before the outcome and why it decided that way."}
          />
          <LoopLink
            to="/analytics"
            icon={Activity}
            stage="04 / LEARN"
            title={locale === "ru" ? "Outcomes" : "Outcomes"}
            detail={locale === "ru" ? "Результаты, calibration и качество решений во времени." : "Outcomes, calibration and decision quality over time."}
          />
        </div>
      </section>

      <details
        className="workspace-disclosure"
        onToggle={(event) => setContextOpen(event.currentTarget.open)}
      >
        <summary>
          {locale === "ru" ? "Расширенные controls капитала" : "Advanced capital controls"}
        </summary>
        {contextOpen ? (
          <div>
            <InstitutionalCommand />
            <DecisionEntry />
          </div>
        ) : null}
      </details>
    </div>
  );
}
