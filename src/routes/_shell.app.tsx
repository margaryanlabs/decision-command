import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, Bookmark, Bot, ChevronRight, Compass, Eye, History, Layers3, RadioTower, Wallet, type LucideIcon } from "lucide-react";
import { CommandCockpit } from "@/components/command/command-cockpit";
import { ResearchFlowBeacon } from "@/components/research/research-flow-beacon";
import "@/components/command/my-veto-command-v3.css";
import { DecisionEntry } from "@/components/command/decision-entry";
import { InstitutionalCommand } from "@/components/command/institutional-command";
import { DecisionWorkspace } from "@/components/command/decision-experience";
import { LiveIntelligenceShow } from "@/components/command/live-intelligence-show";
import { ContextualAiActions } from "@/components/ai/contextual-ai-actions";
import { useI18n } from "@/lib/i18n";
import { UnifiedAssetScope } from "@/components/system/unified-asset-scope";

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
  to: "/gods-eye" | "/portfolio" | "/bots" | "/casebook" | "/behavior-memory" | "/analytics";
  icon: LucideIcon;
  stage: string;
  title: string;
  detail: string;
}) {
  return (
    <Link to={to} className="decision-loop-row group">
      <span className="decision-loop-row__stage">{stage}</span>
      <span className="decision-loop-row__icon">
        <Icon />
      </span>
      <span className="decision-loop-row__copy">
        <strong>{title}</strong>
        <small>{detail}</small>
      </span>
      <span className="decision-loop-row__arrow">↗</span>
    </Link>
  );
}

/**
 * Compact in-page map keeps the deep decision workspace discoverable without
 * creating another global navigation tree or masking primary risk controls.
 */
function DecisionSectionNavigation({ ru }: { ru: boolean }) {
  const steps = [
    { id: "veto-decision-current", number: "01", icon: Compass, ru: "Решение", en: "Decision" },
    { id: "veto-decision-support", number: "02", icon: RadioTower, ru: "AI и Live", en: "AI & Live" },
    { id: "veto-decision-journey", number: "03", icon: Layers3, ru: "Цикл VETO", en: "Decision Loop" },
    { id: "veto-decision-system", number: "04", icon: Activity, ru: "Система", en: "System" },
  ] as const;

  return (
    <nav
      className="veto-ds-journey-nav"
      aria-label={ru ? "Разделы командного центра" : "Decision Command sections"}
    >
      <div className="veto-ds-journey-nav__identity">
        <span className="veto-ds-journey-nav__symbol" aria-hidden="true">V</span>
        <span>
          <small>VETO / COMMAND</small>
          <strong>{ru ? "Навигация по решению" : "Decision workspace map"}</strong>
        </span>
      </div>
      <div className="veto-ds-journey-nav__links">
        {steps.map(({ id, number, icon: Icon, ru: ruLabel, en }) => (
          <a key={id} href={`#${id}`} className="veto-ds-journey-nav__link">
            <span className="veto-ds-journey-nav__number">{number}</span>
            <Icon size={15} aria-hidden="true" />
            <span>{ru ? ruLabel : en}</span>
            <ChevronRight size={12} className="veto-ds-journey-nav__arrow" aria-hidden="true" />
          </a>
        ))}
      </div>
    </nav>
  );
}

function CommandDashboard() {
  const { locale } = useI18n();
  const [contextOpen, setContextOpen] = useState(false);
  return (
    <div className="decision-command-page veto-ds-command-layout my-veto-command-v3 space-y-5">
      <UnifiedAssetScope compact/>
      <DecisionSectionNavigation ru={locale === "ru"} />
      <section id="veto-decision-current" className="veto-ds-command-section" aria-label={locale === "ru" ? "Текущее решение" : "Current decision"}>
        <DecisionWorkspace />
      </section>
      <section id="veto-decision-support" className="decision-support-command veto-ds-command-section">
        <div className="decision-support-command__ai">
          <ContextualAiActions />
        </div>
        <div className="decision-support-command__live">
          <LiveIntelligenceShow />
        </div>
      </section>

      <section id="veto-decision-journey" className="decision-loop-directory decision-loop-directory--command veto-ds-command-section">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <div className="veto-eyebrow">
              {locale === "ru" ? "ПОЛНЫЙ ЦИКЛ VETO" : "VETO DECISION LOOP"}
            </div>
            <h2 className="mt-2 text-lg font-semibold tracking-[-.025em] sm:text-xl">
              {locale === "ru"
                ? "Из решения — сразу в нужный рабочий контур."
                : "Move from the decision into the exact control room you need."}
            </h2>
          </div>
          <p className="max-w-xl text-[11px] leading-5 text-muted-foreground">
            {locale === "ru"
              ? "Evidence, капитал, агент, casebook, память решений и outcomes собраны в одну понятную операционную карту."
              : "Evidence, capital, agent, casebook, decision memory and outcomes form one clear operating map."}
          </p>
        </div>
        <div className="decision-loop-directory__grid">
          <LoopLink
            to="/gods-eye"
            icon={Eye}
            stage="01 / EVIDENCE"
            title={locale === "ru" ? "Глаз Бога" : "God’s Eye"}
            detail={
              locale === "ru"
                ? "Live market, event, model и cross-asset evidence."
                : "Live market, event, model and cross-asset evidence."
            }
          />
          <LoopLink
            to="/portfolio"
            icon={Wallet}
            stage="02 / CAPITAL"
            title={locale === "ru" ? "Портфель" : "Portfolio"}
            detail={
              locale === "ru"
                ? "Read-only capital, exposure, margin и cross-venue risk."
                : "Read-only capital, exposure, margin and cross-venue risk."
            }
          />
          <LoopLink
            to="/bots"
            icon={Bot}
            stage="03 / AGENT"
            title={locale === "ru" ? "VETO Agent" : "VETO Agent"}
            detail={
              locale === "ru"
                ? "Paper authority, execution gates, route и kill switch."
                : "Paper authority, execution gates, route and kill switch."
            }
          />
          <LoopLink
            to="/casebook"
            icon={Bookmark}
            stage="04 / CASEBOOK"
            title={locale === "ru" ? "Casebook" : "Casebook"}
            detail={
              locale === "ru"
                ? "Сохраняй Replay, сравнивай кейсы и ищи повторения."
                : "Save Replays, compare cases and inspect repetition."
            }
          />
          <LoopLink
            to="/behavior-memory"
            icon={History}
            stage="05 / MEMORY"
            title={locale === "ru" ? "Память решений" : "Decision Memory"}
            detail={
              locale === "ru"
                ? "Что система знала до результата и почему решила так."
                : "What the system knew before the outcome and why it decided that way."
            }
          />
          <LoopLink
            to="/analytics"
            icon={Activity}
            stage="06 / OUTCOMES"
            title={locale === "ru" ? "Outcomes" : "Outcomes"}
            detail={
              locale === "ru"
                ? "Calibration, результаты и качество решений во времени."
                : "Calibration, outcomes and decision quality over time."
            }
          />
        </div>
      </section>

      <ResearchFlowBeacon compact />

      <details id="veto-decision-system" className="workspace-disclosure command-system-disclosure veto-ds-command-section">
        <summary>
          {locale === "ru" ? "Системный и capital context" : "System & capital context"}
        </summary>
        <div>
          <CommandCockpit />
        </div>
      </details>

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
