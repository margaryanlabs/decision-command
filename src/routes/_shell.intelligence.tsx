import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BrainCircuit,
  Eye,
  FlaskConical,
  Gauge,
  History,
  Network,
} from "lucide-react";
import { AtlasGateway } from "@/components/intelligence/atlas-gateway";
import { ResearchFlowBeacon } from "@/components/research/research-flow-beacon";
import { WorkspaceWayfinder } from "@/components/shared/workspace-wayfinder";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_shell/intelligence")({
  head: () => ({
    meta: [
      { title: "Research — VETO" },
      {
        name: "description",
        content: "VETO research workspace for investigations, model disagreement, validation and decision memory.",
      },
    ],
  }),
  component: IntelligencePage,
});

const WORKSPACES = [
  {
    to: "/fio" as const,
    icon: BrainCircuit,
    en: "FIO investigations",
    ru: "Расследования FIO",
    enText: "Build a question, attack the thesis and collect independent evidence.",
    ruText: "Сформулировать вопрос, атаковать тезис и собрать независимые evidence-линии.",
  },
  {
    to: "/gods-eye" as const,
    icon: Eye,
    en: "God’s Eye",
    ru: "Глаз Бога",
    enText: "See where Core, Kronos and narrative models agree or disagree.",
    ruText: "Увидеть, где Core, Kronos и narrative-модели согласны или расходятся.",
  },
  {
    to: "/models" as const,
    icon: FlaskConical,
    en: "Model governance",
    ru: "Управление моделями",
    enText: "Inspect model health, lineage and governance state.",
    ruText: "Проверить здоровье моделей, lineage и governance-состояние.",
  },
  {
    to: "/edge-lab" as const,
    icon: Gauge,
    en: "Edge Lab",
    ru: "Edge Lab",
    enText: "Validate ideas away from the live decision path before promotion.",
    ruText: "Проверять идеи вне live decision path до их допуска.",
  },
  {
    to: "/behavior-memory" as const,
    icon: History,
    en: "Decision Memory",
    ru: "Память решений",
    enText: "Review resolved decisions, outcomes and behavioral evidence.",
    ruText: "Разбирать завершённые решения, исходы и поведенческий evidence.",
  },
];

function IntelligencePage() {
  const { locale } = useI18n();
  const ru = locale === "ru";

  return (
    <div className="veto-intelligence-workspace space-y-5 rise">
      <WorkspaceWayfinder workspace="research" />
      <section className="veto-ds-workspace-hero relative overflow-hidden rounded-[1.7rem] border border-white/[.08] bg-[#08090b] p-5 sm:p-7">
        <div className="pointer-events-none absolute -right-24 -top-32 size-80 rounded-full border border-primary/10" />
        <div className="relative">
          <div className="veto-kicker">VETO / RESEARCH</div>
          <h1 className="mt-3 max-w-4xl text-3xl font-semibold tracking-[-.045em] sm:text-4xl">
            {ru ? "Исследование, которое может изменить решение." : "Research that can change the decision."}
          </h1>
          <p className="mt-3 max-w-3xl text-sm leading-6 text-muted-foreground">
            {ru
              ? "Отдельное пространство для расследований, несогласия моделей, проверки edge и памяти решений. Никакая исследовательская гипотеза не становится live-решением автоматически."
              : "A separate workspace for investigations, model disagreement, edge validation and decision memory. Research hypotheses never become live decisions automatically."}
          </p>
        </div>
      </section>

      <ResearchFlowBeacon compact />

      <Link to="/frontier" className="group relative flex flex-col gap-4 overflow-hidden rounded-[1.4rem] border border-primary/25 bg-[radial-gradient(circle_at_90%_20%,rgba(245,90,69,.1),transparent_18rem),linear-gradient(120deg,#121115,#090a0d)] p-5 transition hover:border-primary/50 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="pointer-events-none absolute right-20 top-[-100px] size-60 rounded-full border border-primary/10" aria-hidden="true"/>
        <div className="relative min-w-0"><div className="veto-kicker">MARGARYAN LABS / FINANCIAL FRONTIER</div>
          <h2 className="mt-2 text-xl font-semibold tracking-[-.045em] sm:text-2xl">{ru ? "Открытый научный журнал и эксперименты" : "Public science ledger and experiments"}</h2>
          <p className="mt-2 max-w-2xl text-xs leading-6 text-muted-foreground">{ru ? "Исследуем скрытую устойчивость рынка. Публикуем методы, неудачи и границы неопределённости — без фиктивного edge." : "Studying hidden market resilience. Publishing methods, negative results and uncertainty—without fabricated alpha."}</p>
        </div>
        <span className="relative inline-flex min-h-11 shrink-0 items-center gap-3 self-start rounded-xl border border-primary/30 bg-primary/[.095] px-4 text-xs font-semibold text-primary transition group-hover:bg-primary/[.16] sm:self-center">{ru ? "Открыть Financial Frontier" : "Open Financial Frontier"}<ArrowRight className="size-4"/></span>
      </Link>

      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {WORKSPACES.map((workspace) => {
          const Icon = workspace.icon;
          return (
            <Link
              key={workspace.to}
              to={workspace.to}
              className="group min-w-0 rounded-2xl border border-white/[.08] bg-white/[.018] p-4 transition hover:border-white/[.15] hover:bg-white/[.03]"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="grid size-10 place-items-center rounded-xl border border-primary/15 bg-primary/[.045] text-primary">
                  <Icon className="size-4" />
                </span>
                <ArrowRight className="size-4 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-foreground" />
              </div>
              <h2 className="mt-5 text-sm font-semibold">{ru ? workspace.ru : workspace.en}</h2>
              <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
                {ru ? workspace.ruText : workspace.enText}
              </p>
            </Link>
          );
        })}
      </section>

      <details className="workspace-disclosure">
        <summary>
          <span className="inline-flex items-center gap-2">
            <Network className="size-4" />
            {ru ? "Открыть Intelligence Atlas" : "Open Intelligence Atlas"}
          </span>
        </summary>
        <div className="pt-4">
          <AtlasGateway />
        </div>
      </details>
    </div>
  );
}
