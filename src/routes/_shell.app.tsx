import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, Bookmark, Bot, ChevronRight, Compass, Eye, History, Layers3, RadioTower, Wallet, type LucideIcon } from "lucide-react";
import { CommandCockpit } from "@/components/command/command-cockpit";
import { ResearchFlowBeacon } from "@/components/research/research-flow-beacon";
import "@/components/command/my-veto-command-v3.css";
import "@/components/command/command-first-fold-premium.css";
import "@/components/command/command-review-lenses.css";
import "@/components/command/command-workspace-mobile.css";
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
  const ru = locale === "ru";
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const advancedRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    // Deep links must remain usable even though the heavy analyst desks mount
    // lazily behind Advanced. No data calls or trading authority are changed.
    const openLinkedSection = () => {
      if (!["#veto-decision-support", "#veto-decision-journey", "#veto-decision-system"]
        .includes(window.location.hash)) return;
      if (advancedRef.current) advancedRef.current.open = true;
      setAdvancedOpen(true);
    };
    openLinkedSection();
    window.addEventListener("hashchange", openLinkedSection);
    return () => window.removeEventListener("hashchange", openLinkedSection);
  }, []);
  useEffect(() => {
    if (!advancedOpen) return;
    const hash = window.location.hash.slice(1);
    if (!["veto-decision-support", "veto-decision-journey", "veto-decision-system"].includes(hash))
      return;
    document.getElementById(hash)?.scrollIntoView({ block: "start" });
  }, [advancedOpen]);

  return (
    <div className="decision-command-page veto-ds-command-layout my-veto-command-v3 space-y-5">
      <header className="veto-now-masthead">
        <div>
          <span className="veto-now-masthead__label">VETO 3.0 / NOW</span>
          <p className="veto-now-masthead__copy">
            {ru
              ? "Решение → доказательства → ограничения. Нет текущих данных — нет допуска."
              : "Decision → evidence → constraints. No current observations means no market admission."}
          </p>
        </div>
        <Link
          to="/eye"
          aria-label={ru ? "Открыть VETO Eye" : "Open VETO Eye"}
          className="veto-now-masthead__link"
        >
          <Eye size={17} aria-hidden="true" />
          <span>{ru ? "Открыть VETO Eye" : "Open VETO Eye"}</span>
          <ChevronRight size={14} aria-hidden="true" />
        </Link>
      </header>
      {/* One task first. No experimental/research controls compete with the
          selected asset and its evidence-gated decision on initial render. */}
      <UnifiedAssetScope compact/>
      <section id="veto-decision-current" className="veto-ds-command-section"
        aria-label={ru ? "Текущее решение" : "Current decision"}>
        <DecisionWorkspace />
      </section>

      <nav aria-label={ru ? "Основные действия VETO" : "VETO primary actions"}
        className="veto-terminal-quicklinks grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Link to="/markets" className="flex min-h-14 items-center justify-between rounded-2xl border border-white/10 bg-white/[.035] px-4 py-3 text-sm font-semibold hover:border-white/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
          <span className="flex items-center gap-2"><Compass size={17} />{ru ? "Изучить рынки" : "Explore markets"}</span>
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
        <Link to="/portfolio" className="flex min-h-14 items-center justify-between rounded-2xl border border-white/10 bg-white/[.035] px-4 py-3 text-sm font-semibold hover:border-white/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
          <span className="flex items-center gap-2"><Wallet size={17} />{ru ? "Мой портфель" : "My portfolio"}</span>
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
        <Link to="/academy" className="flex min-h-14 items-center justify-between rounded-2xl border border-white/10 bg-white/[.035] px-4 py-3 text-sm font-semibold hover:border-white/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
          <span className="flex items-center gap-2"><Activity size={17} />{ru ? "Академия" : "Academy"}</span>
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
      </nav>

      <details ref={advancedRef} className="workspace-disclosure veto-ds-command-section"
        onToggle={(event) => setAdvancedOpen(event.currentTarget.open)}>
        <summary>
          {ru ? "Дополнительные инструменты и подробный анализ" : "Advanced tools and detailed analysis"}
        </summary>
        {advancedOpen && (
          <div className="space-y-6 pt-3">
            <p className="max-w-3xl text-xs leading-5 text-muted-foreground">
              {ru
                ? "Эти разделы используют те же данные выбранного актива. Исследования, исторические записи и внешние модели не дают разрешения на реальную сделку."
                : "These tools share the selected asset context. Research, historical records and external models do not authorize live trading."}
            </p>
            <DecisionSectionNavigation ru={ru} />
            <section id="veto-decision-support" className="decision-support-command veto-ds-command-section">
              <div className="decision-support-command__ai"><ContextualAiActions /></div>
              <div className="decision-support-command__live"><LiveIntelligenceShow /></div>
            </section>

            <section id="veto-decision-journey" className="decision-loop-directory decision-loop-directory--command veto-ds-command-section">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
                <div>
                  <div className="veto-eyebrow">{ru ? "ПОЛНЫЙ ЦИКЛ VETO" : "VETO DECISION LOOP"}</div>
                  <h2 className="mt-2 text-lg font-semibold tracking-[-.025em] sm:text-xl">
                    {ru ? "Выберите рабочий контур." : "Choose the next workbench."}
                  </h2>
                </div>
                <p className="max-w-xl text-[11px] leading-5 text-muted-foreground">
                  {ru
                    ? "Аналитика, капитал, агент, история и результаты доступны по отдельности."
                    : "Evidence, capital, agent, history and outcomes are available independently."}
                </p>
              </div>
              <div className="decision-loop-directory__grid">
                <LoopLink to="/gods-eye" icon={Eye} stage="01 / EVIDENCE"
                  title={ru ? "Глубокий анализ рынка" : "Deep market evidence"}
                  detail={ru ? "Данные бирж, события, модели и риски." : "Venue data, events, models and risks."} />
                <LoopLink to="/portfolio" icon={Wallet} stage="02 / CAPITAL"
                  title={ru ? "Портфель" : "Portfolio"}
                  detail={ru ? "Капитал, маржа и риск позиции." : "Capital, margin and position risk."} />
                <LoopLink to="/bots" icon={Bot} stage="03 / AGENT"
                  title="VETO Agent"
                  detail={ru ? "Режимы и ограничения автоматизации." : "Automation modes and restrictions."} />
                <LoopLink to="/casebook" icon={Bookmark} stage="04 / CASEBOOK"
                  title={ru ? "Примеры решений" : "Decision cases"}
                  detail={ru ? "Сохранённые примеры и повторение ситуаций." : "Recorded examples and similar situations."} />
                <LoopLink to="/behavior-memory" icon={History} stage="05 / MEMORY"
                  title={ru ? "Память решений" : "Decision Memory"}
                  detail={ru ? "Что VETO знал в момент решения." : "What VETO knew at decision time."} />
                <LoopLink to="/analytics" icon={Activity} stage="06 / OUTCOMES"
                  title={ru ? "Проверка результатов" : "Outcomes"}
                  detail={ru ? "Результаты с ограничениями и временем наблюдений." : "Outcomes with limitations and timestamps."} />
              </div>
            </section>
            <ResearchFlowBeacon compact />

            <details id="veto-decision-system" className="workspace-disclosure command-system-disclosure veto-ds-command-section">
              <summary>{ru ? "Состояние системы и капитала" : "System and capital context"}</summary>
              <div><CommandCockpit /></div>
            </details>
            <details className="workspace-disclosure"
              onToggle={(event) => setContextOpen(event.currentTarget.open)}>
              <summary>{ru ? "Расширенное управление капиталом" : "Advanced capital controls"}</summary>
              {contextOpen && (
                <div><InstitutionalCommand /><DecisionEntry /></div>
              )}
            </details>
          </div>
        )}
      </details>
    </div>
  );
}
